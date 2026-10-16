import { and, avg, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateReviewBody,
  CreateReviewResponse,
  DeleteReviewParams,
  DeleteReviewResponse,
  ListReviewPhotosQueryParams,
  ListReviewPhotosResponse,
  ListReviewSummariesResponse,
  ListReviewsQueryParams,
  ListReviewsResponse,
} from "@workspace/api-zod";
import {
  db,
  photoUploadsTable,
  pointEventsTable,
  reviewsTable,
  travelerProfilesTable,
} from "@workspace/db";
import { requireAuth, requireUserId } from "../middlewares/auth";
import { ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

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
  const [reviews, [summary]] = await Promise.all([
    db
      .select()
      .from(reviewsTable)
      .where(where)
      .orderBy(desc(reviewsTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        total: count(),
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
      total: Number(summary?.total ?? 0),
      averageRating:
        summary?.averageRating == null
          ? null
          : Math.round(Number(summary.averageRating) * 10) / 10,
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
  const nextPhotoPath = parsed.data.photoPath ?? null;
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
      body: parsed.data.body.trim(),
      photoPath: nextPhotoPath,
    })
    .onConflictDoUpdate({
      target: [reviewsTable.userId, reviewsTable.placeId],
      set: {
        rating: parsed.data.rating,
        body: parsed.data.body.trim(),
        photoPath: nextPhotoPath,
        isHidden: false,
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
