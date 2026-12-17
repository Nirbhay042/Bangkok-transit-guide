import { and, avg, count, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { Router, type IRouter, type Request } from "express";
import {
  CreateTravelerPhotoBody,
  CreateTravelerPhotoResponse,
  CreateReviewBody,
  CreateReviewResponse,
  DeleteTravelerPhotoParams,
  DeleteTravelerPhotoResponse,
  DeleteReviewParams,
  DeleteReviewResponse,
  ListTravelerPhotosQueryParams,
  ListTravelerPhotosResponse,
  ListReviewPhotosQueryParams,
  ListReviewPhotosResponse,
  ListReviewSummariesResponse,
  ListReviewsQueryParams,
  ListReviewsResponse,
  ToggleTravelerPhotoLikeParams,
  ToggleTravelerPhotoLikeResponse,
  UpdateTravelerPhotoBody,
  UpdateTravelerPhotoParams,
  UpdateTravelerPhotoResponse,
} from "@workspace/api-zod";
import {
  db,
  photoUploadsTable,
  pointEventsTable,
  reviewsTable,
  travelerPhotoLikesTable,
  travelerPhotosTable,
  travelerProfilesTable,
} from "@workspace/db";
import { hasAdminAccess, optionalAuth, requireAuth, requireUserId } from "../middlewares/auth";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { getUploadProtection } from "../lib/r2StorageMonitoring";
import { decodePageCursor, pageResult } from "../lib/pageCursor";
import { travelerPhotoPageQuery, type PhotoPageRow } from "../lib/travelerPhotoPage";
import { getPublicPhotoUsername } from "../lib/publicPhotoNames";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedVideoTypes = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_IMAGE_UPLOAD_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_SIZE = 100 * 1024 * 1024;

async function checkAdminAccess(req: Request, userId: string): Promise<boolean | null> {
  try {
    return await hasAdminAccess(userId);
  } catch (error) {
    req.log.warn({ err: error }, "Traveler photo admin access check failed");
    return null;
  }
}

router.get("/reviews/photos", async (req, res): Promise<void> => {
  const parsed = ListReviewPhotosQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [
    isNotNull(reviewsTable.photoPath),
    eq(reviewsTable.isHidden, false),
  ];
  if (parsed.data.placeId) {
    filters.push(eq(reviewsTable.placeId, parsed.data.placeId));
  }
  const where = and(...filters);
  const [photos, [countRow]] = await Promise.all([
    db
      .select({
        id: reviewsTable.id,
        placeId: reviewsTable.placeId,
        userId: reviewsTable.userId,
        rating: reviewsTable.rating,
        body: reviewsTable.body,
        photoPath: reviewsTable.photoPath,
        createdAt: reviewsTable.createdAt,
      })
      .from(reviewsTable)
      .where(where)
      .orderBy(desc(reviewsTable.createdAt), desc(reviewsTable.id))
      .limit(parsed.data.limit)
      .offset(parsed.data.offset),
    db.select({ total: count() }).from(reviewsTable).where(where),
  ]);

  const userIds = [...new Set(photos.map((photo) => photo.userId))];
  const profiles = userIds.length
    ? await db
        .select({
          userId: travelerProfilesTable.userId,
          displayName: travelerProfilesTable.displayName,
        })
        .from(travelerProfilesTable)
        .where(inArray(travelerProfilesTable.userId, userIds))
    : [];
  const profileByUser = new Map(
    profiles.map((profile) => [profile.userId, profile.displayName]),
  );

  res.json(
    ListReviewPhotosResponse.parse({
      photos: photos.flatMap((photo) =>
        photo.photoPath
          ? [
              {
                ...photo,
                authorName:
                  profileByUser.get(photo.userId) ?? "Bangkok traveler",
                photoPath: photo.photoPath,
              },
            ]
          : [],
      ),
      total: Number(countRow?.total ?? 0),
    }),
  );
});

router.get("/traveler-photos", optionalAuth, async (req, res): Promise<void> => {
  const parsed = ListTravelerPhotosQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const viewerUserId = req.userId;
  const viewerIsAdmin = viewerUserId
    ? (await checkAdminAccess(req, viewerUserId)) === true
    : false;
  const cursorKind = `photos:${parsed.data.placeId ?? ""}`;
  let cursor;
  try {
    cursor = decodePageCursor(parsed.data.cursor, cursorKind, true);
  } catch {
    res.status(400).json({ error: "Invalid pagination cursor" });
    return;
  }

  const placeFilter = parsed.data.placeId
    ? eq(reviewsTable.placeId, parsed.data.placeId)
    : undefined;
  const memoryPlaceFilter = parsed.data.placeId
    ? eq(travelerPhotosTable.placeId, parsed.data.placeId)
    : undefined;
  const [photoRows, [reviewCount], [memoryCount]] =
    await Promise.all([
      db.execute<PhotoPageRow>(travelerPhotoPageQuery(parsed.data.limit, parsed.data.placeId, cursor)),
      db
        .select({ total: count() })
        .from(reviewsTable)
        .where(
          and(
            eq(reviewsTable.isHidden, false),
            isNotNull(reviewsTable.photoPath),
            placeFilter,
          ),
        ),
      db
        .select({ total: count() })
        .from(travelerPhotosTable)
        .where(memoryPlaceFilter),
    ]);

  const { page, nextCursor } = pageResult(photoRows.rows, parsed.data.limit, cursorKind);
  const userIds = [...new Set(page.map((photo) => photo.userId))];
  const photoKeys = page.map((photo) => photo.id);
  const [profiles, likeCounts, viewerLikes] = await Promise.all([
    userIds.length
      ? db
          .select({
            userId: travelerProfilesTable.userId,
            displayName: travelerProfilesTable.displayName,
          })
          .from(travelerProfilesTable)
          .where(inArray(travelerProfilesTable.userId, userIds))
      : Promise.resolve([]),
    photoKeys.length
      ? db
          .select({
            photoKey: travelerPhotoLikesTable.photoKey,
            total: count(),
          })
          .from(travelerPhotoLikesTable)
          .where(inArray(travelerPhotoLikesTable.photoKey, photoKeys))
          .groupBy(travelerPhotoLikesTable.photoKey)
      : Promise.resolve([]),
    viewerUserId && photoKeys.length
      ? db
          .select({ photoKey: travelerPhotoLikesTable.photoKey })
          .from(travelerPhotoLikesTable)
          .where(
            and(
              eq(travelerPhotoLikesTable.userId, viewerUserId),
              inArray(travelerPhotoLikesTable.photoKey, photoKeys),
            ),
          )
      : Promise.resolve([]),
  ]);
  const profileByUser = new Map(
    profiles.map((profile) => [profile.userId, profile.displayName]),
  );
  const likesByPhoto = new Map(
    likeCounts.map((item) => [item.photoKey, Number(item.total)]),
  );
  const likedPhotoKeys = new Set(viewerLikes.map((item) => item.photoKey));

  res.json(
    ListTravelerPhotosResponse.parse({
      nextCursor,
      photos: page.map((photo) => ({
        id: photo.id,
        source: photo.source,
        placeId: photo.placeId,
        authorName: getPublicPhotoUsername(
          photo.userId,
          photo.username ?? profileByUser.get(photo.userId),
        ),
        mediaType: photo.mediaType === "video" ? "video" : "image",
        rating: photo.rating,
        body: photo.body,
        photoPath: photo.photoPath,
        createdAt: photo.createdAt,
        likesCount: likesByPhoto.get(photo.id) ?? 0,
        likedByMe: likedPhotoKeys.has(photo.id),
        isMine: photo.userId === viewerUserId,
        canDelete: viewerIsAdmin || (photo.source === "memory" && photo.userId === viewerUserId),
        canEdit: photo.source === "memory" && photo.userId === viewerUserId,
      })),
      total: Number(reviewCount?.total ?? 0) + Number(memoryCount?.total ?? 0),
    }),
  );
});

router.post("/traveler-photos", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const protection = await getUploadProtection();
  if (protection.uploadsBlocked) {
    res.status(503).json({
      error: protection.reason ?? "Uploads are temporarily unavailable due to storage capacity limits. Please try again later.",
    });
    return;
  }
  const parsed = CreateTravelerPhotoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!/^\/objects\/uploads\/[a-z0-9-]+$/i.test(parsed.data.photoPath)) {
    res.status(400).json({ error: "This upload is not available to your account." });
    return;
  }

  const [upload] = await db
    .select()
    .from(photoUploadsTable)
    .where(
      and(
        eq(photoUploadsTable.objectPath, parsed.data.photoPath),
        eq(photoUploadsTable.ownerId, userId),
        isNull(photoUploadsTable.claimedAt),
      ),
    )
    .limit(1);
  if (!upload) {
    res.status(400).json({ error: "This upload is not available to your account." });
    return;
  }

  try {
    const file = await objectStorage.getObjectEntityFile(parsed.data.photoPath);
    const [metadata] = await file.getMetadata();
    const actualSize = Number(metadata.size ?? 0);
    const actualType = String(metadata.contentType ?? "");
    const allowedTypes = parsed.data.mediaType === "video"
      ? allowedVideoTypes
      : allowedImageTypes;
    const maxSize = parsed.data.mediaType === "video"
      ? MAX_VIDEO_UPLOAD_SIZE
      : MAX_IMAGE_UPLOAD_SIZE;
    if (
      actualSize < 1 ||
      actualSize > maxSize ||
      actualSize !== upload.size ||
      actualType !== upload.contentType ||
      !allowedTypes.has(actualType)
    ) {
      res.status(400).json({
        error: parsed.data.mediaType === "video"
          ? "Choose an MP4, WebM or MOV video under 100 MB."
          : "Choose a JPEG, PNG or WebP image under 10 MB.",
      });
      return;
    }
  } catch (error) {
    req.log.warn({ err: error }, "Traveler photo upload could not be verified");
    res.status(400).json({ error: "The photo upload is not ready yet. Try again." });
    return;
  }

  let photo: typeof travelerPhotosTable.$inferSelect | undefined;
  try {
    await objectStorage.trySetObjectEntityAclPolicy(parsed.data.photoPath, {
      owner: userId,
      visibility: "public",
    });
    photo = await db.transaction(async (tx) => {
      const [claimedUpload] = await tx
        .update(photoUploadsTable)
        .set({ claimedAt: new Date() })
        .where(
          and(
            eq(photoUploadsTable.objectPath, parsed.data.photoPath),
            eq(photoUploadsTable.ownerId, userId),
            isNull(photoUploadsTable.claimedAt),
          ),
        )
        .returning({ id: photoUploadsTable.id });
      if (!claimedUpload) return undefined;
      const [created] = await tx
        .insert(travelerPhotosTable)
        .values({
          userId,
          placeId: parsed.data.placeId ?? null,
          caption: parsed.data.caption?.trim() ?? "",
          photoPath: parsed.data.photoPath,
          mediaType: parsed.data.mediaType,
          username: req.firebaseUser?.email?.split("@", 1)[0]?.trim().slice(0, 64) || "traveler",
        })
        .returning();
      return created;
    });
  } catch (error) {
    try {
      await objectStorage.trySetObjectEntityAclPolicy(parsed.data.photoPath, {
        owner: userId,
        visibility: "private",
      });
    } catch (aclError) {
      req.log.warn({ err: aclError }, "Unpublished traveler photo could not be made private");
    }
    req.log.error({ err: error }, "Could not publish traveler photo");
    res.status(500).json({ error: "The photo could not be published. Try again." });
    return;
  }

  if (!photo) {
    await objectStorage.trySetObjectEntityAclPolicy(parsed.data.photoPath, {
      owner: userId,
      visibility: "private",
    });
    res.status(409).json({ error: "This photo upload has already been used." });
    return;
  }

  const [profile] = await db
    .select({ displayName: travelerProfilesTable.displayName })
    .from(travelerProfilesTable)
    .where(eq(travelerProfilesTable.userId, userId))
    .limit(1);
  res.status(201).json(
    CreateTravelerPhotoResponse.parse({
      id: `memory:${photo.id}`,
      source: "memory",
      placeId: photo.placeId,
      authorName: req.firebaseUser?.email?.split("@", 1)[0]?.trim().slice(0, 64) || getPublicPhotoUsername(userId, profile?.displayName),
      mediaType: photo.mediaType === "video" ? "video" : "image",
      rating: null,
      body: photo.caption,
      photoPath: photo.photoPath,
      createdAt: photo.createdAt,
      likesCount: 0,
      likedByMe: false,
      isMine: true,
      canDelete: true,
      canEdit: true,
    }),
  );
});

router.patch(
  "/traveler-photos/:photoKey",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = UpdateTravelerPhotoParams.safeParse(req.params);
    const parsed = UpdateTravelerPhotoBody.safeParse(req.body);
    if (!params.success || !parsed.success) {
      res.status(400).json({
        error: params.error?.message ?? parsed.error?.message ?? "Invalid traveler post edit.",
      });
      return;
    }
    if (Object.keys(parsed.data).length === 0) {
      res.status(400).json({ error: "Add a caption or change the pinned place." });
      return;
    }

    const photoId = Number(params.data.photoKey.split(":")[1]);
    if (!Number.isSafeInteger(photoId) || photoId < 1) {
      res.status(400).json({ error: "Invalid traveler post id." });
      return;
    }
    const updates: { placeId?: string | null; caption?: string } = {};
    if ("placeId" in parsed.data) updates.placeId = parsed.data.placeId ?? null;
    if (parsed.data.caption !== undefined) updates.caption = parsed.data.caption.trim();

    const [updated] = await db
      .update(travelerPhotosTable)
      .set(updates)
      .where(and(
        eq(travelerPhotosTable.id, photoId),
        eq(travelerPhotosTable.userId, userId),
      ))
      .returning({ id: travelerPhotosTable.id });
    if (!updated) {
      res.status(404).json({ error: "Traveler post not found." });
      return;
    }
    res.json(UpdateTravelerPhotoResponse.parse({ updated: true }));
  },
);

router.delete(
  "/traveler-photos/:photoKey",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = DeleteTravelerPhotoParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [source, rawId] = parsed.data.photoKey.split(":");
    const photoId = Number(rawId);
    let photo: { id: number; userId: string; photoPath: string } | undefined;
    if (source === "memory") {
      const [memoryPhoto] = await db
        .select({
          id: travelerPhotosTable.id,
          userId: travelerPhotosTable.userId,
          photoPath: travelerPhotosTable.photoPath,
        })
        .from(travelerPhotosTable)
        .where(eq(travelerPhotosTable.id, photoId))
        .limit(1);
      photo = memoryPhoto;
    } else {
      const [reviewPhoto] = await db
        .select({
          id: reviewsTable.id,
          userId: reviewsTable.userId,
          photoPath: reviewsTable.photoPath,
        })
        .from(reviewsTable)
        .where(
          and(
            eq(reviewsTable.id, photoId),
            isNotNull(reviewsTable.photoPath),
          ),
        )
        .limit(1);
      photo = reviewPhoto as { id: number; userId: string; photoPath: string } | undefined;
    }

    if (!photo) {
      res.status(404).json({ error: "Traveler photo not found." });
      return;
    }
    if (source !== "memory" || photo.userId !== userId) {
      const isAdmin = await checkAdminAccess(req, userId);
      if (isAdmin === null) {
        res.status(503).json({ error: "Admin access could not be checked right now." });
        return;
      }
      if (!isAdmin) {
        res.status(404).json({ error: "Traveler photo not found." });
        return;
      }
    }

    // Remove the stored image first; keep the public listing intact if storage
    // rejects deletion so the owner can retry without losing the record.
    try {
      await objectStorage.deleteObjectEntity(photo.photoPath);
    } catch (error) {
      if (!(error instanceof ObjectNotFoundError)) {
        req.log.error({ err: error }, "Traveler photo storage deletion failed");
        res.status(503).json({ error: "The stored photo could not be deleted. Please try again." });
        return;
      }
    }

    try {
      const deleted = await db.transaction(async (tx) => {
        let removed = false;
        if (source === "memory") {
          const [removedPhoto] = await tx
            .delete(travelerPhotosTable)
            .where(
              and(
                eq(travelerPhotosTable.id, photo.id),
                eq(travelerPhotosTable.userId, photo.userId),
                eq(travelerPhotosTable.photoPath, photo.photoPath),
              ),
            )
            .returning({ id: travelerPhotosTable.id });
          removed = Boolean(removedPhoto);
        } else {
          const [removedPhoto] = await tx
            .update(reviewsTable)
            .set({ photoPath: null })
            .where(
              and(
                eq(reviewsTable.id, photo.id),
                eq(reviewsTable.userId, photo.userId),
                eq(reviewsTable.photoPath, photo.photoPath),
              ),
            )
            .returning({ id: reviewsTable.id });
          removed = Boolean(removedPhoto);
        }
        if (!removed) return false;

        await tx
          .delete(travelerPhotoLikesTable)
          .where(eq(travelerPhotoLikesTable.photoKey, parsed.data.photoKey));
        await tx
          .delete(photoUploadsTable)
          .where(
            and(
              eq(photoUploadsTable.objectPath, photo.photoPath),
              eq(photoUploadsTable.ownerId, photo.userId),
            ),
          );
        return true;
      });

      if (!deleted) {
        res.status(404).json({ error: "Traveler photo not found." });
        return;
      }
    } catch (error) {
      req.log.error({ err: error }, "Traveler photo records could not be deleted");
      res.status(500).json({ error: "The photo could not be deleted. Please try again." });
      return;
    }

    res.json(DeleteTravelerPhotoResponse.parse({ deleted: true }));
  },
);

router.post(
  "/traveler-photos/:photoKey/like",
  requireAuth,
  async (req, res): Promise<void> => {
    const parsed = ToggleTravelerPhotoLikeParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const userId = requireUserId(req);
    const [source, rawId] = parsed.data.photoKey.split(":");
    const photoId = Number(rawId);
    if (!Number.isSafeInteger(photoId) || photoId < 1) {
      res.status(400).json({ error: "Invalid traveler photo." });
      return;
    }
    let photoExists = false;
    if (source === "review") {
      const [photo] = await db
        .select({ id: reviewsTable.id })
        .from(reviewsTable)
        .where(
          and(
            eq(reviewsTable.id, photoId),
            isNotNull(reviewsTable.photoPath),
            eq(reviewsTable.isHidden, false),
          ),
        )
        .limit(1);
      photoExists = Boolean(photo);
    } else if (source === "memory") {
      const [photo] = await db
        .select({ id: travelerPhotosTable.id })
        .from(travelerPhotosTable)
        .where(eq(travelerPhotosTable.id, photoId))
        .limit(1);
      photoExists = Boolean(photo);
    }
    if (!photoExists) {
      res.status(404).json({ error: "Traveler photo not found." });
      return;
    }

    const photoKey = parsed.data.photoKey;
    const [existingLike] = await db
      .select({ id: travelerPhotoLikesTable.id })
      .from(travelerPhotoLikesTable)
      .where(
        and(
          eq(travelerPhotoLikesTable.photoKey, photoKey),
          eq(travelerPhotoLikesTable.userId, userId),
        ),
      )
      .limit(1);
    let liked = false;
    if (existingLike) {
      await db
        .delete(travelerPhotoLikesTable)
        .where(eq(travelerPhotoLikesTable.id, existingLike.id));
    } else {
      const [newLike] = await db
        .insert(travelerPhotoLikesTable)
        .values({ photoKey, userId })
        .onConflictDoNothing()
        .returning({ id: travelerPhotoLikesTable.id });
      liked = Boolean(newLike);
    }
    const [likeCount] = await db
      .select({ total: count() })
      .from(travelerPhotoLikesTable)
      .where(eq(travelerPhotoLikesTable.photoKey, photoKey));
    res.json(
      ToggleTravelerPhotoLikeResponse.parse({
        liked,
        likesCount: Number(likeCount?.total ?? 0),
      }),
    );
  },
);

router.get("/reviews/summary", async (_req, res): Promise<void> => {
  const summaries = await db
    .select({
      placeId: reviewsTable.placeId,
      total: count(),
      averageRating: avg(reviewsTable.rating),
    })
    .from(reviewsTable)
    .where(eq(reviewsTable.isHidden, false))
    .groupBy(reviewsTable.placeId)
    .orderBy(reviewsTable.placeId);

  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  res.json(
    ListReviewSummariesResponse.parse({
      summaries: summaries.map((summary) => ({
        placeId: summary.placeId,
        total: Number(summary.total),
        averageRating:
          summary.averageRating == null
            ? null
            : Math.round(Number(summary.averageRating) * 10) / 10,
      })),
    }),
  );
});

router.get("/reviews", async (req, res): Promise<void> => {
  const parsed = ListReviewsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [eq(reviewsTable.isHidden, false)];
  if (parsed.data.placeId) filters.push(eq(reviewsTable.placeId, parsed.data.placeId));
  const where = and(...filters);
  const limit = parsed.data.limit ?? 40;
  const offset = parsed.data.offset ?? 0;
  const notesWhere = and(...filters, ne(reviewsTable.body, ""));
  const [reviews, [noteCount], [ratingSummary]] = await Promise.all([
    db
      .select()
      .from(reviewsTable)
      .where(notesWhere)
      .orderBy(desc(reviewsTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        total: count(),
      })
      .from(reviewsTable)
      .where(notesWhere),
    db
      .select({
        averageRating: avg(reviewsTable.rating),
      })
      .from(reviewsTable)
      .where(where),
  ]);

  const userIds = [...new Set(reviews.map((review) => review.userId))];
  const profiles = userIds.length
    ? await db
        .select({
          userId: travelerProfilesTable.userId,
          displayName: travelerProfilesTable.displayName,
          avatarUrl: travelerProfilesTable.avatarUrl,
        })
        .from(travelerProfilesTable)
        .where(inArray(travelerProfilesTable.userId, userIds))
    : [];
  const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));

  res.json(
    ListReviewsResponse.parse({
      reviews: reviews.map((review) => ({
        ...review,
        authorName:
          profileByUser.get(review.userId)?.displayName ?? "Bangkok traveler",
        avatarUrl: profileByUser.get(review.userId)?.avatarUrl ?? null,
      })),
      total: Number(noteCount?.total ?? 0),
      averageRating:
        ratingSummary?.averageRating == null
          ? null
          : Math.round(Number(ratingSummary.averageRating) * 10) / 10,
    }),
  );
});

router.post("/reviews", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = CreateReviewBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const normalizedBody = parsed.data.body.trim();
  if (normalizedBody.length > 0 && normalizedBody.length < 10) {
    res.status(400).json({ error: "Traveler notes must contain at least 10 characters." });
    return;
  }
  const isRatingOnly = normalizedBody.length === 0;
  if (isRatingOnly && parsed.data.photoPath) {
    res.status(400).json({ error: "A photo can only be submitted with a traveler note." });
    return;
  }

  const existingRows = await db
    .select()
    .from(reviewsTable)
    .where(
      and(
        eq(reviewsTable.userId, userId),
        eq(reviewsTable.placeId, parsed.data.placeId),
      ),
    )
    .limit(1);
  const existing = existingRows[0];
  const nextPhotoPath = isRatingOnly
    ? existing?.photoPath ?? null
    : parsed.data.photoPath ?? null;
  const isSamePhoto = nextPhotoPath != null && nextPhotoPath === existing?.photoPath;

  if (nextPhotoPath && !isSamePhoto) {
    const uploadRows = await db
      .select()
      .from(photoUploadsTable)
      .where(
        and(
          eq(photoUploadsTable.objectPath, nextPhotoPath),
          eq(photoUploadsTable.ownerId, userId),
          isNull(photoUploadsTable.claimedAt),
        ),
      )
      .limit(1);
    const upload = uploadRows[0];
    if (!upload || !/^\/objects\/uploads\/[a-z0-9-]+$/i.test(nextPhotoPath)) {
      res.status(400).json({ error: "This photo upload is not available to your account." });
      return;
    }

    try {
      const file = await objectStorage.getObjectEntityFile(nextPhotoPath);
      const [metadata] = await file.getMetadata();
      const actualSize = Number(metadata.size ?? 0);
      const actualType = String(metadata.contentType ?? "");
      if (
        actualSize < 1 ||
        actualSize > 10 * 1024 * 1024 ||
        actualType !== upload.contentType ||
        !allowedImageTypes.has(actualType)
      ) {
        res.status(400).json({ error: "The uploaded photo does not match the allowed image format or size." });
        return;
      }

      await objectStorage.trySetObjectEntityAclPolicy(nextPhotoPath, {
        owner: userId,
        visibility: "public",
      });
    } catch (error) {
      req.log.warn({ err: error }, "Review photo could not be verified");
      res.status(400).json({ error: "The uploaded photo is not ready yet. Try again after the upload finishes." });
      return;
    }
  }

  const profileRows = await db
    .select({
      displayName: travelerProfilesTable.displayName,
      avatarUrl: travelerProfilesTable.avatarUrl,
    })
    .from(travelerProfilesTable)
    .where(eq(travelerProfilesTable.userId, userId))
    .limit(1);
  const [review] = await db
    .insert(reviewsTable)
    .values({
      placeId: parsed.data.placeId,
      userId,
      rating: parsed.data.rating,
      body: isRatingOnly ? existing?.body ?? "" : normalizedBody,
      photoPath: nextPhotoPath,
    })
    .onConflictDoUpdate({
      target: [reviewsTable.userId, reviewsTable.placeId],
      set: {
        rating: parsed.data.rating,
        body: isRatingOnly ? existing?.body ?? "" : normalizedBody,
        photoPath: nextPhotoPath,
        isHidden: isRatingOnly ? existing?.isHidden ?? false : false,
        createdAt: new Date(),
      },
    })
    .returning();

  if (nextPhotoPath && !isSamePhoto) {
    await db
      .update(photoUploadsTable)
      .set({ claimedAt: new Date() })
      .where(
        and(
          eq(photoUploadsTable.objectPath, nextPhotoPath),
          eq(photoUploadsTable.ownerId, userId),
          isNull(photoUploadsTable.claimedAt),
        ),
      );
  }

  if (!isRatingOnly) {
    await db
      .insert(pointEventsTable)
      .values({
        userId,
        points: 10,
        reason: "review",
        description: "Shared a Bangkok place review",
        referenceType: "review",
        referenceId: String(review.id),
      })
      .onConflictDoNothing();
  }

  if (existing?.photoPath && existing.photoPath !== nextPhotoPath) {
    try {
      await objectStorage.deleteObjectEntity(existing.photoPath);
    } catch (error) {
      req.log.warn({ err: error }, "Old review photo cleanup failed");
    }
    await db
      .delete(photoUploadsTable)
      .where(eq(photoUploadsTable.objectPath, existing.photoPath));
  }

  res.status(201).json(
    CreateReviewResponse.parse({
      ...review,
      authorName: profileRows[0]?.displayName ?? "Bangkok traveler",
      avatarUrl: profileRows[0]?.avatarUrl ?? null,
    }),
  );
});

router.delete(
  "/reviews/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = DeleteReviewParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [review] = await db
      .delete(reviewsTable)
      .where(
        and(
          eq(reviewsTable.id, params.data.id),
          eq(reviewsTable.userId, userId),
        ),
      )
      .returning();
    if (!review) {
      res.status(404).json({ error: "Review not found" });
      return;
    }

    if (review.photoPath) {
      try {
        await objectStorage.deleteObjectEntity(review.photoPath);
      } catch (error) {
        req.log.warn({ err: error }, "Deleted review photo cleanup failed");
      }
      await db
        .delete(photoUploadsTable)
        .where(eq(photoUploadsTable.objectPath, review.photoPath));
    }

    res.json(DeleteReviewResponse.parse({ deleted: true }));
  },
);

export default router;
