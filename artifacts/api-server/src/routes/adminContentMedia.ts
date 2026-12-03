import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { and, eq, isNull, or } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  CompleteAdminContentMediaUploadParams,
  CompleteAdminContentMediaUploadResponse,
  GetAdminContentMediaParams,
  GetPublishedContentMediaParams,
  RequestAdminContentMediaUploadBody,
  RequestAdminContentMediaUploadResponse,
} from "@workspace/api-zod";
import { db, siteContentItemsTable, siteMediaAssetsTable } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";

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

  try {
    const userId = requireUserId(req);
    const uploadUrl = await storage.getObjectEntityUploadURL(contentType);
    const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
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
    await writeAdminAuditEvent(userId, "content.media.upload.requested", assetId);
    res.json(RequestAdminContentMediaUploadResponse.parse({ assetId, uploadUrl, objectPath, mediaUrl }));
  } catch (error) {
    req.log.error({ err: error }, "CMS media upload URL request failed");
    res.status(503).json({ error: "Could not prepare the media upload." });
  }
});

router.post("/admin/content/media/uploads/:assetId/complete", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const params = CompleteAdminContentMediaUploadParams.safeParse(req.params);
  if (!params.success || !UUID_PATTERN.test(params.success ? params.data.assetId : "")) {
    res.status(400).json({ error: "Invalid media upload reference." });
    return;
  }
  try {
    const [asset] = await db.select().from(siteMediaAssetsTable)
      .where(and(eq(siteMediaAssetsTable.assetId, params.data.assetId), eq(siteMediaAssetsTable.status, "pending"))).limit(1);
    if (!asset) {
      res.status(404).json({ error: "Upload not found or already completed." });
      return;
    }
    const file = await storage.getObjectEntityFile(asset.objectPath);
    const [metadata] = await file.getMetadata();
    const actualSize = Number(metadata.size);
    const actualType = metadata.contentType ?? "";
    const allowed = imageTypes.has(actualType) ? actualSize <= MAX_IMAGE_BYTES : videoTypes.has(actualType) && actualSize <= MAX_VIDEO_BYTES;
    if (!allowed || actualType !== asset.contentType || !Number.isSafeInteger(actualSize) || actualSize < 1) {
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
    await writeAdminAuditEvent(requireUserId(req), "content.media.upload.completed", asset.assetId);
    res.json(CompleteAdminContentMediaUploadResponse.parse({
      assetId: ready.assetId,
      mediaUrl: ready.mediaUrl,
      contentType: ready.contentType,
      size: ready.size,
    }));
  } catch (error) {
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
      res.status(404).json({ error: "Media not found." });
      return;
    }
    const file = await storage.getObjectEntityFile(asset.objectPath);
    streamMedia(req, res, file, asset.contentType, asset.size, true);
  } catch (error) {
    req.log.error({ err: error }, "Published CMS media request failed");
    res.status(404).json({ error: "Media not found." });
  }
});

export default router;
