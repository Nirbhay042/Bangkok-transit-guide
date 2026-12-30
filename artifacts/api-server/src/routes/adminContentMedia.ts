import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  CompleteAdminContentMediaUploadParams,
  CompleteAdminContentMediaUploadResponse,
  GetAdminContentMediaParams,
  GetPublishedContentMediaParams,
  RequestAdminContentMediaUploadBody,
  RequestAdminContentMediaUploadResponse,
} from "@workspace/api-zod";
import {
  db,
  hotelCardOverridesTable,
  r2StorageUploadReservationsTable,
  siteContentItemsTable,
  siteMediaAssetsTable,
} from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";
import { getUploadProtection, releaseR2UploadReservation, reserveR2Upload } from "../lib/r2StorageMonitoring";
import { R2UploadSizeError, streamRequestToR2Chunk } from "../lib/r2UploadStream";
import {
  UPLOAD_CHUNK_SIZE_BYTES,
  UPLOAD_RESERVATION_TTL_MS,
} from "../lib/uploadChunks";
import { R2UploadChunkError } from "../lib/uploadChunks";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const videoTypes = new Set(["video/mp4", "video/webm"]);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin))) || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function streamMedia(req: Request, res: Response, objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>, contentType: string, size: number, isPublic: boolean): void {
  const rangeHeader = req.get("range");
  let start: number | undefined;
  let end: number | undefined;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (!match || (!match[1] && !match[2]) || size <= 0) {
      res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
      return;
    }
    if (!match[1]) {
      const suffixLength = Number(match[2]);
      start = Math.max(0, size - suffixLength);
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] ? Number(match[2]) : size - 1;
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) {
      res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
      return;
    }
    end = Math.min(end, size - 1);
    res.status(206).setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    res.setHeader("Content-Length", end - start + 1);
  } else {
    res.status(200).setHeader("Content-Length", size);
  }

  res.setHeader("Content-Type", contentType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", isPublic ? "public, max-age=86400, stale-while-revalidate=604800" : "private, no-store");
  const stream = objectFile.createReadStream(start === undefined ? undefined : { start, end });
  stream.on("error", (error) => {
    req.log.error({ err: error }, "CMS media stream failed");
    if (res.headersSent) res.destroy(error);
    else res.status(500).end();
  });
  Readable.from(stream).pipe(res);
}

router.post("/admin/content/media/uploads/request-url", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = RequestAdminContentMediaUploadBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { contentType, size } = parsed.data;
  const limit = imageTypes.has(contentType) ? MAX_IMAGE_BYTES : videoTypes.has(contentType) ? MAX_VIDEO_BYTES : 0;
  if (!limit || size > limit) {
    res.status(400).json({ error: "Use JPEG, PNG or WebP images up to 15 MB, or MP4/WebM videos up to 100 MB." });
    return;
  }

  let reservedPath: string | undefined;
  try {
    const userId = requireUserId(req);
    const objectPath = storage.createObjectEntityUploadPath();
    const reservation = await reserveR2Upload({
      objectPath,
      ownerUserId: requireUserId(req),
      size,
      reservationBytes: size * 2,
    });
    if (!reservation.allowed) {
      res.status(503).json({ error: reservation.message });
      return;
    }
    reservedPath = objectPath;
    const assetId = randomUUID();
    const mediaUrl = `/api/content-media/${assetId}`;
    await db.insert(siteMediaAssetsTable).values({
      assetId,
      objectPath,
      mediaUrl,
      contentType,
      size,
      status: "pending",
      createdBy: userId,
    });
    reservedPath = undefined;
    await writeAdminAuditEvent(userId, "content.media.upload.requested", assetId);
    res.json(RequestAdminContentMediaUploadResponse.parse({
      assetId,
      uploadUrl: `/api/admin/content/media/uploads/content?assetId=${encodeURIComponent(assetId)}`,
      objectPath,
      mediaUrl,
      chunkSizeBytes: UPLOAD_CHUNK_SIZE_BYTES,
    }));
  } catch (error) {
    if (reservedPath) await releaseR2UploadReservation(reservedPath).catch(() => undefined);
    req.log.error({ err: error }, "CMS media upload URL request failed");
    res.status(503).json({ error: "Could not prepare the media upload." });
  }
});

router.put("/admin/content/media/uploads/content", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const params = CompleteAdminContentMediaUploadParams.safeParse({ assetId: req.query.assetId });
  const partNumber = typeof req.query.partNumber === "string"
    ? Number(req.query.partNumber)
    : Number.NaN;
  if (!params.success || !UUID_PATTERN.test(params.success ? params.data.assetId : "")) {
    res.status(400).json({ error: "Invalid media upload reference." });
    return;
  }
  if (!Number.isSafeInteger(partNumber) || partNumber < 1) {
    res.status(400).json({ error: "Invalid upload part number." });
    return;
  }
  const userId = requireUserId(req);
  try {
    const [asset] = await db.select().from(siteMediaAssetsTable)
      .where(and(
        eq(siteMediaAssetsTable.assetId, params.data.assetId),
        eq(siteMediaAssetsTable.status, "pending"),
        eq(siteMediaAssetsTable.createdBy, userId),
      ))
      .limit(1);
    if (!asset) {
      res.status(404).json({ error: "Upload not found or no longer available." });
      return;
    }
    const [reservation] = await db.select().from(r2StorageUploadReservationsTable)
      .where(and(
        eq(r2StorageUploadReservationsTable.objectPath, asset.objectPath),
        eq(r2StorageUploadReservationsTable.ownerUserId, userId),
        isNull(r2StorageUploadReservationsTable.uploadStartedAt),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gt(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ))
      .limit(1);
    if (!reservation) {
      res.status(409).json({ error: "This upload has already started or expired." });
      return;
    }
    if (req.get("content-type")?.split(";", 1)[0].trim() !== asset.contentType) {
      res.status(400).json({ error: "Uploaded file type does not match the reserved type." });
      return;
    }
    const protection = await getUploadProtection();
    if (protection.uploadsBlocked) {
      res.status(503).json({ error: protection.reason ?? "Uploads are temporarily unavailable due to storage capacity limits. Please try again later." });
      return;
    }
    const [renewedReservation] = await db.update(r2StorageUploadReservationsTable)
      .set({ expiresAt: new Date(Date.now() + UPLOAD_RESERVATION_TTL_MS) })
      .where(and(
        eq(r2StorageUploadReservationsTable.id, reservation.id),
        isNull(r2StorageUploadReservationsTable.uploadStartedAt),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gt(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ))
      .returning({ id: r2StorageUploadReservationsTable.id });
    if (!renewedReservation) {
      res.status(409).json({ error: "This upload has already started or expired." });
      return;
    }
    await streamRequestToR2Chunk(req, storage, asset.objectPath, partNumber, asset.size);
    res.status(201).json({ partNumber, received: true });
  } catch (error) {
    if (error instanceof R2UploadSizeError || error instanceof R2UploadChunkError) {
      res.status(400).json({ error: "The uploaded part does not match its expected size." });
      return;
    }
    req.log.error({ err: error, assetId: params.data.assetId }, "CMS media upload chunk failed");
    res.status(503).json({ error: "The media file could not be uploaded. Please retry this part." });
  }
});

router.post("/admin/content/media/uploads/:assetId/complete", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const params = CompleteAdminContentMediaUploadParams.safeParse(req.params);
  if (!params.success || !UUID_PATTERN.test(params.success ? params.data.assetId : "")) {
    res.status(400).json({ error: "Invalid media upload reference." });
    return;
  }
  let objectPath: string | null = null;
  let claimed = false;
  let finalized = false;
  try {
    const protection = await getUploadProtection();
    if (protection.uploadsBlocked) {
      res.status(503).json({
        error: protection.reason ?? "Uploads are temporarily unavailable due to storage capacity limits. Please try again later.",
      });
      return;
    }
    const [asset] = await db.select().from(siteMediaAssetsTable)
      .where(and(eq(siteMediaAssetsTable.assetId, params.data.assetId), eq(siteMediaAssetsTable.status, "pending"))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Upload not found or already completed." });
      return;
    }
    objectPath = asset.objectPath;
    const [reservation] = await db.select().from(r2StorageUploadReservationsTable)
      .where(and(
        eq(r2StorageUploadReservationsTable.objectPath, asset.objectPath),
        eq(r2StorageUploadReservationsTable.ownerUserId, requireUserId(req)),
        isNull(r2StorageUploadReservationsTable.uploadStartedAt),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gt(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ))
      .limit(1);
    if (!reservation) {
      res.status(409).json({ error: "This upload has already started or expired." });
      return;
    }
    const [claim] = await db.update(r2StorageUploadReservationsTable)
      .set({ uploadStartedAt: new Date() })
      .where(and(
        eq(r2StorageUploadReservationsTable.id, reservation.id),
        isNull(r2StorageUploadReservationsTable.uploadStartedAt),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gt(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ))
      .returning({ id: r2StorageUploadReservationsTable.id });
    if (!claim) {
      res.status(409).json({ error: "This upload has already started or expired." });
      return;
    }
    claimed = true;
    await storage.assembleObjectEntityUpload(asset.objectPath, asset.contentType, asset.size);
    const [uploaded] = await db.update(r2StorageUploadReservationsTable)
      .set({ uploadedAt: new Date() })
      .where(and(
        eq(r2StorageUploadReservationsTable.id, reservation.id),
        isNull(r2StorageUploadReservationsTable.uploadedAt),
        isNull(r2StorageUploadReservationsTable.releasedAt),
      ))
      .returning({ id: r2StorageUploadReservationsTable.id });
    if (!uploaded) throw new Error("Upload reservation could not be completed.");
    const file = await storage.getObjectEntityFile(asset.objectPath);
    const [metadata] = await file.getMetadata();
    const actualSize = Number(metadata.size);
    const actualType = metadata.contentType ?? "";
    const allowed = imageTypes.has(actualType) ? actualSize <= MAX_IMAGE_BYTES : videoTypes.has(actualType) && actualSize <= MAX_VIDEO_BYTES;
    if (!allowed || actualType !== asset.contentType || !Number.isSafeInteger(actualSize) || actualSize < 1) {
      await storage.deleteObjectEntity(asset.objectPath).catch(() => undefined);
      await releaseR2UploadReservation(asset.objectPath).catch(() => undefined);
      res.status(415).json({ error: "The uploaded file type or size does not match the allowed media limits." });
      return;
    }
    const [ready] = await db.update(siteMediaAssetsTable)
      .set({ status: "ready", size: actualSize })
      .where(and(eq(siteMediaAssetsTable.assetId, asset.assetId), eq(siteMediaAssetsTable.status, "pending")))
      .returning();
    if (!ready) {
      res.status(404).json({ error: "Upload could not be finalized." });
      return;
    }
    finalized = true;
    await writeAdminAuditEvent(requireUserId(req), "content.media.upload.completed", asset.assetId);
    res.json(CompleteAdminContentMediaUploadResponse.parse({
      assetId: ready.assetId,
      mediaUrl: ready.mediaUrl,
      contentType: ready.contentType,
      size: ready.size,
    }));
  } catch (error) {
    if (claimed && !finalized && objectPath) {
      const [asset] = await db.select({ size: siteMediaAssetsTable.size })
        .from(siteMediaAssetsTable)
        .where(eq(siteMediaAssetsTable.objectPath, objectPath))
        .limit(1);
      if (asset) {
        await storage.deleteObjectEntity(objectPath).catch(() => undefined);
        await storage.deleteTemporaryUploadChunks(objectPath, asset.size).catch(() => undefined);
      }
      await releaseR2UploadReservation(objectPath).catch(() => undefined);
    }
    if (error instanceof R2UploadSizeError || error instanceof R2UploadChunkError) {
      res.status(400).json({ error: "The uploaded file is incomplete or does not match its reservation." });
      return;
    }
    req.log.error({ err: error }, "CMS media upload verification failed");
    res.status(503).json({ error: "Could not verify the uploaded media." });
  }
});

router.get("/admin/content/media/:assetId", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const params = GetAdminContentMediaParams.safeParse(req.params);
  if (!params.success || !UUID_PATTERN.test(params.success ? params.data.assetId : "")) {
    res.status(400).json({ error: "Invalid media reference." });
    return;
  }
  try {
    const [asset] = await db.select().from(siteMediaAssetsTable)
      .where(and(eq(siteMediaAssetsTable.assetId, params.data.assetId), eq(siteMediaAssetsTable.status, "ready"))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Media not found." });
      return;
    }
    const file = await storage.getObjectEntityFile(asset.objectPath);
    streamMedia(req, res, file, asset.contentType, asset.size, false);
  } catch (error) {
    req.log.error({ err: error }, "CMS media admin preview failed");
    res.status(404).json({ error: "Media not found." });
  }
});

router.get("/content-media/:assetId", async (req, res): Promise<void> => {
  const params = GetPublishedContentMediaParams.safeParse(req.params);
  if (!params.success || !UUID_PATTERN.test(params.success ? params.data.assetId : "")) {
    res.status(404).json({ error: "Media not found." });
    return;
  }
  try {
    const [asset] = await db.select().from(siteMediaAssetsTable)
      .where(and(eq(siteMediaAssetsTable.assetId, params.data.assetId), eq(siteMediaAssetsTable.status, "ready"))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Media not found." });
      return;
    }
    const [publishedReference] = await db.select({ id: siteContentItemsTable.id })
      .from(siteContentItemsTable)
      .where(and(
        eq(siteContentItemsTable.status, "published"),
        isNull(siteContentItemsTable.deletedAt),
        or(
          eq(siteContentItemsTable.imageUrl, asset.mediaUrl),
          eq(siteContentItemsTable.videoUrl, asset.mediaUrl),
          eq(siteContentItemsTable.ogImageUrl, asset.mediaUrl),
        ),
      )).limit(1);
    if (!publishedReference) {
      const [publishedHotelReference] = await db.select({ hotelId: hotelCardOverridesTable.hotelId })
        .from(hotelCardOverridesTable)
        .where(and(
          isNull(hotelCardOverridesTable.deletedAt),
          sql`${hotelCardOverridesTable.overrides}->>'imageUrl' = ${asset.mediaUrl}`,
        )).limit(1);
      if (!publishedHotelReference) {
        res.status(404).json({ error: "Media not found." });
        return;
      }
    }
    const file = await storage.getObjectEntityFile(asset.objectPath);
    streamMedia(req, res, file, asset.contentType, asset.size, true);
  } catch (error) {
    req.log.error({ err: error }, "Published CMS media request failed");
    res.status(404).json({ error: "Media not found." });
  }
});

export default router;
