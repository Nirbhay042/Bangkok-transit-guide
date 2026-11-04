import { and, count, desc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CheckModerationAccessResponse,
  CreateContentReportBody,
  CreateContentReportResponse,
  ListModerationReportsQueryParams,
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
  reviewsTable,
  tripsTable,
  travelerProfilesTable,
  travelerPhotosTable,
} from "@workspace/db";
import { hasModeratorAccess, requireAuth, requireModerator, requireUserId } from "../middlewares/auth";

const router: IRouter = Router();

router.get(
  "/moderation/overview",
  requireAuth,
  requireModerator,
  async (req, res): Promise<void> => {
    try {
      const [
        [profiles],
        [trips],
        [reviews],
        [discussions],
        [photos],
        [pendingReports],
      ] = await Promise.all([
        db.select({ total: count() }).from(travelerProfilesTable),
        db.select({ total: count() }).from(tripsTable),
        db
          .select({ total: count() })
          .from(reviewsTable)
          .where(eq(reviewsTable.isHidden, false)),
        db
          .select({ total: count() })
          .from(forumPostsTable)
          .where(eq(forumPostsTable.isHidden, false)),
        db.select({ total: count() }).from(travelerPhotosTable),
        db
          .select({ total: count() })
          .from(contentReportsTable)
          .where(eq(contentReportsTable.status, "pending")),
      ]);
      res.json({
        travelerProfiles: Number(profiles?.total ?? 0),
        tripPlans: Number(trips?.total ?? 0),
        publishedReviews: Number(reviews?.total ?? 0),
        discussions: Number(discussions?.total ?? 0),
        travelerPhotos: Number(photos?.total ?? 0),
        pendingReports: Number(pendingReports?.total ?? 0),
      });
    } catch (error) {
      req.log.error({ err: error }, "Could not load moderator overview");
      res.status(500).json({ error: "The moderator overview is temporarily unavailable." });
    }
  },
);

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
      .where(and(eq(reviewsTable.id, targetId), eq(reviewsTable.isHidden, false)))
      .limit(1);
    exists = Boolean(target);
  } else if (targetType === "forum_post") {
    const [target] = await db
      .select({ id: forumPostsTable.id })
      .from(forumPostsTable)
      .where(and(eq(forumPostsTable.id, targetId), eq(forumPostsTable.isHidden, false)))
      .limit(1);
    exists = Boolean(target);
  } else {
    const [target] = await db
      .select({ id: forumCommentsTable.id })
      .from(forumCommentsTable)
      .where(and(eq(forumCommentsTable.id, targetId), eq(forumCommentsTable.isHidden, false)))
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
  async (req, res): Promise<void> => {
    const parsed = ListModerationReportsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const statusFilter =
      parsed.data.status === "resolved"
        ? inArray(contentReportsTable.status, ["dismissed", "removed"])
        : eq(contentReportsTable.status, "pending");
    const reports = await db
      .select()
      .from(contentReportsTable)
      .where(statusFilter)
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

      let contentHidden = false;
      if (parsed.data.action === "hide") {
        if (report.targetType === "review") {
          const [review] = await tx
            .update(reviewsTable)
            .set({ isHidden: true })
            .where(
              and(
                eq(reviewsTable.id, report.targetId),
                eq(reviewsTable.isHidden, false),
              ),
            )
            .returning({ id: reviewsTable.id });
          if (review) {
            contentHidden = true;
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
            .update(forumPostsTable)
            .set({ isHidden: true })
            .where(
              and(
                eq(forumPostsTable.id, report.targetId),
                eq(forumPostsTable.isHidden, false),
              ),
            )
            .returning({ id: forumPostsTable.id });
          contentHidden = Boolean(post);
        } else {
          const [comment] = await tx
            .update(forumCommentsTable)
            .set({ isHidden: true })
            .where(
              and(
                eq(forumCommentsTable.id, report.targetId),
                eq(forumCommentsTable.isHidden, false),
              ),
            )
            .returning({ id: forumCommentsTable.id });
          contentHidden = Boolean(comment);
        }
      }

      const status = parsed.data.action === "hide" ? "removed" : "dismissed";
      const resolvedAt = new Date();
      await tx
        .update(contentReportsTable)
        .set({
          status,
          resolvedByUserId: userId,
          resolvedAt,
        })
        .where(
          and(
            eq(contentReportsTable.id, report.id),
            eq(contentReportsTable.status, "pending"),
          ),
        );
      return { status, contentHidden };
    });

    if (!outcome) {
      res.status(404).json({ error: "Pending report not found" });
      return;
    }

    res.json(
      ResolveContentReportResponse.parse({
        resolved: true,
        status: outcome.status,
        contentHidden: outcome.contentHidden,
      }),
    );
  },
);

export default router;
