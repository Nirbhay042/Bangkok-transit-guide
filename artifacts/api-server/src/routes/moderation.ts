import { and, desc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CheckModerationAccessResponse,
  CreateContentReportBody,
  CreateContentReportResponse,
  ListModerationReportsResponse,
  ResolveContentReportBody,
  ResolveContentReportParams,
  ResolveContentReportResponse,
} from "@workspace/api-zod";
import {
  contentReportsTable,
  db,
  forumCommentsTable,
  forumPostsTable,
  photoUploadsTable,
  reviewsTable,
  travelerProfilesTable,
} from "@workspace/db";
import { hasModeratorAccess, requireAuth, requireModerator, requireUserId } from "../middlewares/auth";
import { ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();

router.post("/reports", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = CreateContentReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { targetType, targetId, reason } = parsed.data;
  let exists = false;
  if (targetType === "review") {
    const [target] = await db
      .select({ id: reviewsTable.id })
      .from(reviewsTable)
      .where(eq(reviewsTable.id, targetId))
      .limit(1);
    exists = Boolean(target);
  } else if (targetType === "forum_post") {
    const [target] = await db
      .select({ id: forumPostsTable.id })
      .from(forumPostsTable)
      .where(eq(forumPostsTable.id, targetId))
      .limit(1);
    exists = Boolean(target);
  } else {
    const [target] = await db
      .select({ id: forumCommentsTable.id })
      .from(forumCommentsTable)
      .where(eq(forumCommentsTable.id, targetId))
      .limit(1);
    exists = Boolean(target);
  }
  if (!exists) {
    res.status(404).json({ error: "Reported content was not found" });
    return;
  }

  const [report] = await db
    .insert(contentReportsTable)
    .values({
      reporterUserId: userId,
      targetType,
      targetId,
      reason,
      note: parsed.data.note?.trim() || null,
    })
    .onConflictDoNothing({
      target: [
        contentReportsTable.reporterUserId,
        contentReportsTable.targetType,
        contentReportsTable.targetId,
      ],
    })
    .returning();

  if (!report) {
    res.status(409).json({ error: "You have already reported this content." });
    return;
  }

  res.status(201).json(CreateContentReportResponse.parse(report));
});

router.get("/moderation/access", requireAuth, async (req, res): Promise<void> => {
  try {
    res.json(
      CheckModerationAccessResponse.parse({
        canModerate: await hasModeratorAccess(requireUserId(req)),
      }),
    );
  } catch (error) {
    req.log.warn({ err: error }, "Moderator access check failed");
    res.status(503).json({ error: "Moderator access could not be checked right now." });
  }
});

router.get(
  "/moderation/reports",
  requireAuth,
  requireModerator,
  async (_req, res): Promise<void> => {
    const reports = await db
      .select()
      .from(contentReportsTable)
      .where(eq(contentReportsTable.status, "pending"))
      .orderBy(desc(contentReportsTable.createdAt))
      .limit(100);

    const idsByType = {
      review: reports
        .filter((report) => report.targetType === "review")
        .map((report) => report.targetId),
      forum_post: reports
        .filter((report) => report.targetType === "forum_post")
        .map((report) => report.targetId),
      forum_comment: reports
        .filter((report) => report.targetType === "forum_comment")
        .map((report) => report.targetId),
    };
    const [reviews, posts, comments] = await Promise.all([
      idsByType.review.length
        ? db
            .select({
              id: reviewsTable.id,
              userId: reviewsTable.userId,
              placeId: reviewsTable.placeId,
              rating: reviewsTable.rating,
              body: reviewsTable.body,
            })
            .from(reviewsTable)
            .where(inArray(reviewsTable.id, idsByType.review))
        : [],
      idsByType.forum_post.length
        ? db
            .select({
              id: forumPostsTable.id,
              userId: forumPostsTable.userId,
              title: forumPostsTable.title,
              body: forumPostsTable.body,
              topic: forumPostsTable.topic,
            })
            .from(forumPostsTable)
            .where(inArray(forumPostsTable.id, idsByType.forum_post))
        : [],
      idsByType.forum_comment.length
        ? db
            .select({
              id: forumCommentsTable.id,
              userId: forumCommentsTable.userId,
              body: forumCommentsTable.body,
              postTitle: forumPostsTable.title,
            })
            .from(forumCommentsTable)
            .leftJoin(
              forumPostsTable,
              eq(forumCommentsTable.postId, forumPostsTable.id),
            )
            .where(inArray(forumCommentsTable.id, idsByType.forum_comment))
        : [],
    ]);
    const userIds = [
      ...new Set([
        ...reviews.map((item) => item.userId),
        ...posts.map((item) => item.userId),
        ...comments.map((item) => item.userId),
      ]),
    ];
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
    const reviewById = new Map(reviews.map((item) => [item.id, item]));
    const postById = new Map(posts.map((item) => [item.id, item]));
    const commentById = new Map(comments.map((item) => [item.id, item]));

    res.json(
      ListModerationReportsResponse.parse({
        reports: reports.map((report) => {
          const unavailableText = "Reported content is no longer available.";
          if (report.targetType === "review") {
            const item = reviewById.get(report.targetId);
            return {
              ...report,
              contentTitle: item ? `Traveler review · ${item.placeId}` : "Traveler review",
              contentText: item?.body ?? unavailableText,
              authorName: item
                ? profileByUser.get(item.userId) ?? "Bangkok traveler"
                : "Unavailable",
              placeId: item?.placeId ?? null,
              rating: item?.rating ?? null,
              topic: null,
            };
          }
          if (report.targetType === "forum_post") {
            const item = postById.get(report.targetId);
            return {
              ...report,
              contentTitle: item?.title ?? "Traveler discussion",
              contentText: item?.body ?? unavailableText,
              authorName: item
                ? profileByUser.get(item.userId) ?? "Bangkok traveler"
                : "Unavailable",
              placeId: null,
              rating: null,
              topic: item?.topic ?? null,
            };
          }
          const item = commentById.get(report.targetId);
          return {
            ...report,
            contentTitle: item?.postTitle
              ? `Reply to: ${item.postTitle}`
              : "Traveler reply",
            contentText: item?.body ?? unavailableText,
            authorName: item
              ? profileByUser.get(item.userId) ?? "Bangkok traveler"
              : "Unavailable",
            placeId: null,
            rating: null,
            topic: null,
          };
        }),
      }),
    );
  },
);

router.patch(
  "/moderation/reports/:id",
  requireAuth,
  requireModerator,
  async (req, res): Promise<void> => {
    const params = ResolveContentReportParams.safeParse(req.params);
    const parsed = ResolveContentReportBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const userId = requireUserId(req);
    const outcome = await db.transaction(async (tx) => {
      const [report] = await tx
        .select()
        .from(contentReportsTable)
        .where(
          and(
            eq(contentReportsTable.id, params.data.id),
            eq(contentReportsTable.status, "pending"),
          ),
        )
        .limit(1);
      if (!report) return null;

      let contentDeleted = false;
      let photoPath: string | null = null;
      if (parsed.data.action === "remove") {
        if (report.targetType === "review") {
          const [review] = await tx
            .select({ photoPath: reviewsTable.photoPath })
            .from(reviewsTable)
            .where(eq(reviewsTable.id, report.targetId))
            .limit(1);
          if (review) {
            await tx
              .delete(reviewsTable)
              .where(eq(reviewsTable.id, report.targetId));
            photoPath = review.photoPath;
            contentDeleted = true;
          }
        } else if (report.targetType === "forum_post") {
          const childComments = await tx
            .select({ id: forumCommentsTable.id })
            .from(forumCommentsTable)
            .where(eq(forumCommentsTable.postId, report.targetId));
          const childIds = childComments.map((comment) => comment.id);
          if (childIds.length) {
            await tx
              .update(contentReportsTable)
              .set({
                status: "removed",
                resolvedByUserId: userId,
                resolvedAt: new Date(),
              })
              .where(
                and(
                  eq(contentReportsTable.status, "pending"),
                  eq(contentReportsTable.targetType, "forum_comment"),
                  inArray(contentReportsTable.targetId, childIds),
                ),
              );
          }
          const [post] = await tx
            .delete(forumPostsTable)
            .where(eq(forumPostsTable.id, report.targetId))
            .returning({ id: forumPostsTable.id });
          contentDeleted = Boolean(post);
        } else {
          const [comment] = await tx
            .delete(forumCommentsTable)
            .where(eq(forumCommentsTable.id, report.targetId))
            .returning({ id: forumCommentsTable.id });
          contentDeleted = Boolean(comment);
        }

        if (photoPath) {
          await tx
            .delete(photoUploadsTable)
            .where(eq(photoUploadsTable.objectPath, photoPath));
        }
      }

      const status = parsed.data.action === "remove" ? "removed" : "dismissed";
      await tx
        .update(contentReportsTable)
        .set({
          status,
          resolvedByUserId: userId,
          resolvedAt: new Date(),
        })
        .where(
          and(
            eq(contentReportsTable.id, report.id),
            eq(contentReportsTable.status, "pending"),
          ),
        );
      return { status, contentDeleted, photoPath };
    });

    if (!outcome) {
      res.status(404).json({ error: "Pending report not found" });
      return;
    }

    if (outcome.photoPath) {
      try {
        await objectStorage.deleteObjectEntity(outcome.photoPath);
      } catch (error) {
        req.log.warn({ err: error }, "Moderated review photo cleanup failed");
      }
    }

    res.json(
      ResolveContentReportResponse.parse({
        resolved: true,
        status: outcome.status,
        contentDeleted: outcome.contentDeleted,
      }),
    );
  },
);

export default router;
