import { Readable } from "node:stream";
import { and, eq, gt, isNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetReviewPhotoQueryParams,
  GetReviewPhotoResponse,
  RequestReviewPhotoUploadBody,
  RequestReviewPhotoUploadResponse,
} from "@workspace/api-zod";
import { db, photoUploadsTable, r2StorageUploadReservationsTable } from "@workspace/db";
import { optionalAuth, requireAuth, requireUserId } from "../middlewares/auth";
import { ObjectPermission } from "../lib/objectAcl";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { getUploadProtection, releaseR2UploadReservation, reserveR2Upload } from "../lib/r2StorageMonitoring";
import { R2UploadSizeError, streamRequestToR2 } from "../lib/r2UploadStream";
import { parseSingleByteRange } from "../lib/byteRange";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedVideoTypes = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_IMAGE_UPLOAD_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_SIZE = 100 * 1024 * 1024;

router.post(
  "/storage/uploads/request-url",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = RequestReviewPhotoUploadBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const isImage = allowedImageTypes.has(parsed.data.contentType);
    const isVideo = allowedVideoTypes.has(parsed.data.contentType);
    if (!isImage && !isVideo) {
      res.status(400).json({ error: "Choose a JPEG, PNG, WebP, MP4, WebM or MOV file." });
      return;
    }
    if (parsed.data.size > (isVideo ? MAX_VIDEO_UPLOAD_SIZE : MAX_IMAGE_UPLOAD_SIZE)) {
      res.status(400).json({
        error: isVideo
          ? "Videos must be 100 MB or smaller."
          : "Photos must be 10 MB or smaller.",
      });
      return;
    }

    let reservedPath: string | undefined;
    try {
      const objectPath = objectStorage.createObjectEntityUploadPath();
      const reservation = await reserveR2Upload({
        objectPath,
        ownerUserId: userId,
        size: parsed.data.size,
      });
      if (!reservation.allowed) {
        res.status(503).json({ error: reservation.message });
        return;
      }
      reservedPath = objectPath;
      await db.insert(photoUploadsTable).values({
        objectPath,
        ownerId: userId,
        contentType: parsed.data.contentType,
        size: parsed.data.size,
      });
      reservedPath = undefined;

      res.json(
        RequestReviewPhotoUploadResponse.parse({
          uploadUrl: `/api/storage/uploads/content?objectPath=${encodeURIComponent(objectPath)}`,
          objectPath,
        }),
      );
    } catch (error) {
      if (reservedPath) await releaseR2UploadReservation(reservedPath).catch(() => undefined);
      req.log.error({ err: error }, "Could not create review photo upload URL");
      res.status(500).json({ error: "Unable to prepare photo upload." });
    }
  },
);

router.put("/storage/uploads/content", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const objectPath = typeof req.query.objectPath === "string" ? req.query.objectPath : "";
  if (!/^\/objects\/uploads\/[a-z0-9-]+$/i.test(objectPath)) {
    res.status(400).json({ error: "Invalid upload reference." });
    return;
  }

  let claimedReservationId: number | null = null;
  try {
    const [upload] = await db.select().from(photoUploadsTable)
      .where(and(
        eq(photoUploadsTable.objectPath, objectPath),
        eq(photoUploadsTable.ownerId, userId),
        isNull(photoUploadsTable.claimedAt),
      ))
      .limit(1);
    const [reservation] = await db.select().from(r2StorageUploadReservationsTable)
      .where(and(
        eq(r2StorageUploadReservationsTable.objectPath, objectPath),
        eq(r2StorageUploadReservationsTable.ownerUserId, userId),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gt(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ))
      .limit(1);
    if (!upload || !reservation) {
      res.status(404).json({ error: "Upload reference expired or unavailable." });
      return;
    }
    if (req.get("content-type")?.split(";", 1)[0].trim() !== upload.contentType) {
      res.status(400).json({ error: "Uploaded file type does not match the reserved type." });
      return;
    }
    const protection = await getUploadProtection();
    if (protection.uploadsBlocked) {
      res.status(503).json({ error: protection.reason ?? "Uploads are temporarily unavailable due to storage capacity limits. Please try again later." });
      return;
    }

    const [claimed] = await db.update(r2StorageUploadReservationsTable)
      .set({ uploadStartedAt: new Date() })
      .where(and(
        eq(r2StorageUploadReservationsTable.id, reservation.id),
        isNull(r2StorageUploadReservationsTable.uploadStartedAt),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
      ))
      .returning({ id: r2StorageUploadReservationsTable.id });
    if (!claimed) {
      res.status(409).json({ error: "This upload has already started or expired." });
      return;
    }
    claimedReservationId = claimed.id;
    await streamRequestToR2(req, objectStorage, objectPath, upload.contentType, upload.size);
    const [marked] = await db.update(r2StorageUploadReservationsTable)
      .set({ uploadedAt: new Date() })
      .where(and(
        eq(r2StorageUploadReservationsTable.id, reservation.id),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
      ))
      .returning({ id: r2StorageUploadReservationsTable.id });
    if (!marked) throw new Error("Upload reservation could not be completed.");
    res.status(201).json({ uploaded: true });
  } catch (error) {
    if (claimedReservationId !== null) {
      await objectStorage.deleteObjectEntity(objectPath).catch(() => undefined);
      await releaseR2UploadReservation(objectPath).catch(() => undefined);
    }
    if (error instanceof R2UploadSizeError) {
      res.status(400).json({ error: "The uploaded file does not match the reserved size." });
      return;
    }
    req.log.error({ err: error }, "Review photo upload stream failed");
    res.status(503).json({ error: "The photo could not be uploaded. Please try again." });
  }
});

router.get("/storage/objects", optionalAuth, async (req, res): Promise<void> => {
  const parsed = GetReviewPhotoQueryParams.safeParse(req.query);
  if (
    !parsed.success ||
    !/^\/objects\/uploads\/[a-z0-9-]+$/i.test(
      parsed.success ? parsed.data.objectPath : "",
    )
  ) {
    res.status(400).json({ error: "Invalid photo path." });
    return;
  }

  try {
    const { file, metadata } = await objectStorage.getObjectEntityWithMetadata(parsed.data.objectPath);
    const userId = req.userId;
    const canRead = await objectStorage.canAccessObjectEntity({
      userId,
      objectFile: file,
      metadata,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canRead) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }

    res.json(
      GetReviewPhotoResponse.parse({
        photoUrl: `/api/storage/objects/content?objectPath=${encodeURIComponent(parsed.data.objectPath)}`,
      }),
    );
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }
    req.log.error({ err: error }, "Could not serve review photo");
    res.status(500).json({ error: "Unable to load photo." });
  }
});

router.get("/storage/objects/content", optionalAuth, async (req, res): Promise<void> => {
  const parsed = GetReviewPhotoQueryParams.safeParse(req.query);
  if (
    !parsed.success ||
    !/^\/objects\/uploads\/[a-z0-9-]+$/i.test(
      parsed.success ? parsed.data.objectPath : "",
    )
  ) {
    res.status(400).json({ error: "Invalid photo path." });
    return;
  }

  try {
    const { file, metadata } = await objectStorage.getObjectEntityWithMetadata(parsed.data.objectPath);
    const userId = req.userId;
    const canRead = await objectStorage.canAccessObjectEntity({
      userId,
      objectFile: file,
      metadata,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canRead) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }

    const rangeHeader = req.get("range");
    const totalSize = Number(metadata.size ?? 0);
    if (rangeHeader && totalSize > 0) {
      const range = parseSingleByteRange(rangeHeader, totalSize);
      if (!range) {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        res.status(416).end();
        return;
      }

      res.status(206);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${totalSize}`);
      res.setHeader("Content-Length", String(range.end - range.start + 1));
      res.setHeader("Content-Type", String(metadata.contentType ?? "application/octet-stream"));
      res.setHeader("Cache-Control", "private, max-age=3600");
      file.createReadStream(range).pipe(res);
      return;
    }

    const response = await objectStorage.downloadObject(file, 3600, metadata);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.setHeader("Accept-Ranges", "bytes");
    res.status(response.status);
    if (response.body) {
      Readable.fromWeb(
        response.body as ReadableStream<Uint8Array>,
      ).pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }
    req.log.error({ err: error }, "Could not stream review photo");
    res.status(500).json({ error: "Unable to load photo." });
  }
});

router.get(
  "/storage/public-objects/*filePath",
  async (req, res): Promise<void> => {
    try {
      const raw = req.params.filePath;
      const filePath = Array.isArray(raw) ? raw.join("/") : raw;
      const file = await objectStorage.searchPublicObject(filePath);
      if (!file) {
        res.status(404).json({ error: "File not found." });
        return;
      }

      const imageContentTypeByExtension: Record<string, string> = {
        ".avif": "image/avif",
        ".gif": "image/gif",
        ".jpeg": "image/jpeg",
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
      };
      const imageExtension = filePath.slice(filePath.lastIndexOf(".")).toLowerCase();
      const imageContentType = imageContentTypeByExtension[imageExtension];

      if (imageContentType) {
        res.setHeader("Content-Type", imageContentType);
        res.setHeader("Cache-Control", "public, max-age=86400");
        const stream = file.createReadStream();
        stream.on("error", (error) => {
          req.log.error({ err: error }, "Could not stream public image");
          if (res.headersSent) {
            res.destroy(error);
            return;
          }
          res.status(500).json({ error: "Unable to load public image." });
        });
        stream.pipe(res);
        return;
      }

      const response = await objectStorage.downloadObject(file, 86_400);
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.status(response.status);
      if (response.body) {
        Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        ).pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      req.log.error({ err: error }, "Could not serve public object");
      res.status(500).json({ error: "Unable to load public file." });
    }
  },
);

export default router;
