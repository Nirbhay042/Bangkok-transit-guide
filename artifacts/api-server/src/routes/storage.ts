import { Readable } from "node:stream";
import { Router, type IRouter } from "express";
import {
  GetReviewPhotoQueryParams,
  GetReviewPhotoResponse,
  RequestReviewPhotoUploadBody,
  RequestReviewPhotoUploadResponse,
} from "@workspace/api-zod";
import { db, photoUploadsTable } from "@workspace/db";
import { optionalAuth, requireAuth, requireUserId } from "../middlewares/auth";
import { ObjectPermission } from "../lib/objectAcl";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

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
    if (!allowedImageTypes.has(parsed.data.contentType)) {
      res.status(400).json({ error: "Choose a JPEG, PNG or WebP image." });
      return;
    }

    try {
      const uploadUrl = await objectStorage.getObjectEntityUploadURL(parsed.data.contentType);
      const objectPath = objectStorage.normalizeObjectEntityPath(uploadUrl);
      await db.insert(photoUploadsTable).values({
        objectPath,
        ownerId: userId,
        contentType: parsed.data.contentType,
        size: parsed.data.size,
      });

      res.json(
        RequestReviewPhotoUploadResponse.parse({ uploadUrl, objectPath }),
      );
    } catch (error) {
      req.log.error({ err: error }, "Could not create review photo upload URL");
      res.status(500).json({ error: "Unable to prepare photo upload." });
    }
  },
);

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

    const response = await objectStorage.downloadObject(file, 3600, metadata);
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
