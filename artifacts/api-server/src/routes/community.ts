import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { Router, type IRouter, type Request } from "express";
import {
  CreateForumCommentBody,
  CreateForumCommentParams,
  CreateForumCommentResponse,
  CreateForumPostBody,
  CreateForumPostResponse,
  DeleteForumPostParams,
  DeleteForumCommentParams,
  UpdateForumPostBody,
  UpdateForumPostParams,
  UpdateForumPostResponse,
  UpdateForumCommentBody,
  UpdateForumCommentParams,
  UpdateForumCommentResponse,
  ListForumCommentsParams,
  ListForumCommentsQueryParams,
  ListForumCommentsResponse,
  ListForumPostsQueryParams,
  ListForumPostsResponse,
} from "@workspace/api-zod";
import {
  db,
  contentReportsTable,
  firebaseIdentityLinksTable,
  forumCommentsTable,
  forumPostsTable,
  pointEventsTable,
  travelerProfilesTable,
} from "@workspace/db";
import { hasAdminAccess, optionalAuth, requireAuth, requireUserId } from "../middlewares/auth";
import { getFirebaseAdminAuth } from "../lib/firebaseAdmin";
import { decodePageCursor, pageResult } from "../lib/pageCursor";
import { forumCommentPageQuery, type CommentPageRow } from "../lib/forumCommentPage";

const router: IRouter = Router();

async function checkAdminAccess(req: Request, userId: string): Promise<boolean | null> {
  try {
    return await hasAdminAccess(userId);
  } catch (error) {
    req.log.warn({ err: error }, "Community admin access check failed");
    return null;
  }
}

async function awardPoints(
  userId: string,
  reason: string,
  referenceType: string,
  referenceId: number,
  points: number,
  description: string,
): Promise<void> {
  await db
    .insert(pointEventsTable)
    .values({
      userId,
      reason,
      referenceType,
      referenceId: String(referenceId),
      points,
      description,
    })
    .onConflictDoNothing();
}

async function getProfiles(
  userIds: string[],
  onLookupError?: (error: unknown) => void,
): Promise<Map<string, { displayName: string; avatarUrl: string | null }>> {
  if (!userIds.length) return new Map();
  const profiles = await db
    .select({
      userId: travelerProfilesTable.userId,
      displayName: travelerProfilesTable.displayName,
      avatarUrl: travelerProfilesTable.avatarUrl,
      createdAt: travelerProfilesTable.createdAt,
      updatedAt: travelerProfilesTable.updatedAt,
    })
    .from(travelerProfilesTable)
    .where(inArray(travelerProfilesTable.userId, userIds));
  const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const fallbackUserIds = userIds.filter((userId) => {
    const profile = profileByUser.get(userId);
    if (!profile) return true;
    const isUntouchedFallback = profile.displayName.trim() === "Bangkok traveler"
      && profile.updatedAt.getTime() <= profile.createdAt.getTime();
    return isUntouchedFallback;
  });
  const emailNameByUser = new Map<string, string>();

  if (fallbackUserIds.length) {
    try {
      const links = await db
        .select({
          userId: firebaseIdentityLinksTable.appUserId,
          firebaseUid: firebaseIdentityLinksTable.firebaseUid,
        })
        .from(firebaseIdentityLinksTable)
        .where(inArray(firebaseIdentityLinksTable.appUserId, fallbackUserIds));
      const uidByUser = new Map(links.map((link) => [link.userId, link.firebaseUid]));
      const uidByFallbackUser = new Map(
        fallbackUserIds.map((userId) => [userId, uidByUser.get(userId) ?? userId]),
      );
      const firebaseUsers = await getFirebaseAdminAuth().getUsers(
        [...new Set(uidByFallbackUser.values())].map((uid) => ({ uid })),
      );
      const emailNameByUid = new Map(
        firebaseUsers.users.flatMap((user) => {
          const at = user.email?.lastIndexOf("@") ?? -1;
          const localPart = at > 0 ? user.email?.slice(0, at).trim() : "";
          return localPart ? [[user.uid, localPart] as const] : [];
        }),
      );
      for (const userId of fallbackUserIds) {
        const localPart = emailNameByUid.get(uidByFallbackUser.get(userId) ?? userId);
        if (localPart) emailNameByUser.set(userId, localPart);
      }
    } catch (error) {
      onLookupError?.(error);
    }
  }

  return new Map(userIds.map((userId) => {
    const profile = profileByUser.get(userId);
    const isUntouchedFallback = !profile
      || (profile.displayName.trim() === "Bangkok traveler"
        && profile.updatedAt.getTime() <= profile.createdAt.getTime());
    return [userId, {
      displayName: isUntouchedFallback
        ? emailNameByUser.get(userId) ?? profile?.displayName ?? "Bangkok traveler"
        : profile.displayName,
      avatarUrl: profile?.avatarUrl ?? null,
    }];
  }));
}

router.get("/forum/posts", optionalAuth, async (req, res): Promise<void> => {
  const parsed = ListForumPostsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const filters = [eq(forumPostsTable.isHidden, false)];
  if (parsed.data.topic) filters.push(eq(forumPostsTable.topic, parsed.data.topic));
  const where = and(...filters);
  const [posts, [totalRow]] = await Promise.all([
    db
      .select()
      .from(forumPostsTable)
      .where(where)
      .orderBy(desc(forumPostsTable.createdAt))
      .limit(parsed.data.limit ?? 40),
    db.select({ total: count() }).from(forumPostsTable).where(where),
  ]);

  const postIds = posts.map((post) => post.id);
  const commentCounts = postIds.length
    ? await db
        .select({ postId: forumCommentsTable.postId, total: count() })
        .from(forumCommentsTable)
        .where(
          and(
            inArray(forumCommentsTable.postId, postIds),
            eq(forumCommentsTable.isHidden, false),
          ),
        )
        .groupBy(forumCommentsTable.postId)
    : [];
  const commentCountByPost = new Map(
    commentCounts.map((row) => [row.postId, Number(row.total)]),
  );
  const profiles = await getProfiles(
    [...new Set(posts.map((post) => post.userId))],
    (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
  );
  const viewerIsAdmin = req.userId
    ? (await checkAdminAccess(req, req.userId)) === true
    : false;

  res.json(
    ListForumPostsResponse.parse({
      total: Number(totalRow?.total ?? 0),
      posts: posts.map((post) => ({
        ...post,
        authorName: profiles.get(post.userId)?.displayName ?? "Bangkok traveler",
        avatarUrl: profiles.get(post.userId)?.avatarUrl ?? null,
        replyCount: commentCountByPost.get(post.id) ?? 0,
        canDelete: post.userId === req.userId || viewerIsAdmin,
      })),
    }),
  );
});

router.post(
  "/forum/posts",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = CreateForumPostBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [post] = await db
      .insert(forumPostsTable)
      .values({
        userId,
        title: parsed.data.title.trim(),
        body: parsed.data.body.trim(),
        topic: parsed.data.topic.trim(),
      })
      .returning();
    const profile = (await getProfiles(
      [userId],
      (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
    )).get(userId);

    await awardPoints(
      userId,
      "discussion",
      "forum-post",
      post.id,
      3,
      "Started a traveler discussion",
    );

    res.status(201).json(
      CreateForumPostResponse.parse({
        ...post,
        authorName: profile?.displayName ?? "Bangkok traveler",
        avatarUrl: profile?.avatarUrl ?? null,
        replyCount: 0,
        canDelete: true,
      }),
    );
  },
);

router.patch(
  "/forum/posts/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = UpdateForumPostParams.safeParse(req.params);
    const parsed = UpdateForumPostBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const body = parsed.data.body.trim();
    if (body.length < 10) {
      res.status(400).json({ error: "Post messages must contain at least ten characters." });
      return;
    }

    const editCutoff = new Date(Date.now() - 10 * 60 * 1000);
    const [post] = await db
      .update(forumPostsTable)
      .set({
        body,
        title: body.slice(0, 160).trim(),
        topic: parsed.data.topic.trim(),
      })
      .where(
        and(
          eq(forumPostsTable.id, params.data.id),
          eq(forumPostsTable.userId, userId),
          eq(forumPostsTable.isHidden, false),
          gte(forumPostsTable.createdAt, editCutoff),
        ),
      )
      .returning();

    if (!post) {
      const [ownedPost] = await db
        .select({
          id: forumPostsTable.id,
          isHidden: forumPostsTable.isHidden,
        })
        .from(forumPostsTable)
        .where(
          and(
            eq(forumPostsTable.id, params.data.id),
            eq(forumPostsTable.userId, userId),
          ),
        )
        .limit(1);
      if (!ownedPost || ownedPost.isHidden) {
        res.status(404).json({ error: "Discussion not found" });
        return;
      }
      res.status(403).json({ error: "Posts can only be edited for ten minutes after posting." });
      return;
    }

    const [profile, [replyCountRow]] = await Promise.all([
      getProfiles(
        [userId],
        (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
      ).then((profiles) => profiles.get(userId)),
      db
        .select({ total: count() })
        .from(forumCommentsTable)
        .where(
          and(
            eq(forumCommentsTable.postId, post.id),
            eq(forumCommentsTable.isHidden, false),
          ),
        ),
    ]);

    res.json(
      UpdateForumPostResponse.parse({
        ...post,
        authorName: profile?.displayName ?? "Bangkok traveler",
        avatarUrl: profile?.avatarUrl ?? null,
        replyCount: Number(replyCountRow?.total ?? 0),
        canDelete: true,
      }),
    );
  },
);

router.delete(
  "/forum/posts/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = DeleteForumPostParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [post] = await db
      .select({ id: forumPostsTable.id, userId: forumPostsTable.userId })
      .from(forumPostsTable)
      .where(
        and(
          eq(forumPostsTable.id, params.data.id),
          eq(forumPostsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!post) {
      res.status(404).json({ error: "Discussion not found" });
      return;
    }
    if (post.userId !== userId) {
      const isAdmin = await checkAdminAccess(req, userId);
      if (isAdmin === null) {
        res.status(503).json({ error: "Admin access could not be checked right now." });
        return;
      }
      if (!isAdmin) {
        res.status(404).json({ error: "Discussion not found" });
        return;
      }
    }

    await db.transaction(async (tx) => {
      const comments = await tx
        .select({ id: forumCommentsTable.id })
        .from(forumCommentsTable)
        .where(eq(forumCommentsTable.postId, post.id));
      const commentIds = comments.map((comment) => comment.id);
      if (commentIds.length) {
        await tx
          .delete(contentReportsTable)
          .where(
            and(
              eq(contentReportsTable.targetType, "forum_comment"),
              inArray(contentReportsTable.targetId, commentIds),
            ),
          );
        await tx
          .delete(forumCommentsTable)
          .where(inArray(forumCommentsTable.id, commentIds));
        await tx
          .delete(pointEventsTable)
          .where(
            and(
              eq(pointEventsTable.referenceType, "forum-comment"),
              inArray(pointEventsTable.referenceId, commentIds.map(String)),
            ),
          );
      }
      await tx
        .delete(contentReportsTable)
        .where(
          and(
            eq(contentReportsTable.targetType, "forum_post"),
            eq(contentReportsTable.targetId, post.id),
          ),
        );
      await tx
        .delete(pointEventsTable)
        .where(
          and(
            eq(pointEventsTable.userId, post.userId),
            eq(pointEventsTable.referenceType, "forum-post"),
            eq(pointEventsTable.referenceId, String(post.id)),
          ),
        );
      await tx
        .delete(forumPostsTable)
        .where(
          and(
            eq(forumPostsTable.id, post.id),
            eq(forumPostsTable.userId, post.userId),
          ),
        );
    });

    res.status(204).end();
  },
);

router.patch(
  "/forum/comments/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = UpdateForumCommentParams.safeParse(req.params);
    const parsed = UpdateForumCommentBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const body = parsed.data.body.trim();
    if (body.length < 2) {
      res.status(400).json({ error: "Replies must contain at least two characters." });
      return;
    }

    const editCutoff = new Date(Date.now() - 10 * 60 * 1000);
    const [comment] = await db
      .update(forumCommentsTable)
      .set({ body })
      .where(
        and(
          eq(forumCommentsTable.id, params.data.id),
          eq(forumCommentsTable.userId, userId),
          eq(forumCommentsTable.isHidden, false),
          gte(forumCommentsTable.createdAt, editCutoff),
        ),
      )
      .returning();

    if (!comment) {
      const [ownedComment] = await db
        .select({
          id: forumCommentsTable.id,
          isHidden: forumCommentsTable.isHidden,
        })
        .from(forumCommentsTable)
        .where(
          and(
            eq(forumCommentsTable.id, params.data.id),
            eq(forumCommentsTable.userId, userId),
          ),
        )
        .limit(1);
      if (!ownedComment || ownedComment.isHidden) {
        res.status(404).json({ error: "Reply not found" });
        return;
      }
      res.status(403).json({ error: "Replies can only be edited for ten minutes after posting." });
      return;
    }

    const profile = (await getProfiles(
      [userId],
      (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
    )).get(userId);
    res.json(
      UpdateForumCommentResponse.parse({
        ...comment,
        authorName: profile?.displayName ?? "Bangkok traveler",
        canDelete: true,
      }),
    );
  },
);

router.delete(
  "/forum/comments/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = DeleteForumCommentParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [comment] = await db
      .select({ id: forumCommentsTable.id, userId: forumCommentsTable.userId })
      .from(forumCommentsTable)
      .where(
        and(
          eq(forumCommentsTable.id, params.data.id),
          eq(forumCommentsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!comment) {
      res.status(404).json({ error: "Reply not found" });
      return;
    }
    if (comment.userId !== userId) {
      const isAdmin = await checkAdminAccess(req, userId);
      if (isAdmin === null) {
        res.status(503).json({ error: "Admin access could not be checked right now." });
        return;
      }
      if (!isAdmin) {
        res.status(404).json({ error: "Reply not found" });
        return;
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(contentReportsTable)
        .where(
          and(
            eq(contentReportsTable.targetType, "forum_comment"),
            eq(contentReportsTable.targetId, comment.id),
          ),
        );
      await tx
        .delete(pointEventsTable)
        .where(
          and(
            eq(pointEventsTable.userId, comment.userId),
            eq(pointEventsTable.referenceType, "forum-comment"),
            eq(pointEventsTable.referenceId, String(comment.id)),
          ),
        );
      await tx
        .delete(forumCommentsTable)
        .where(
          and(
            eq(forumCommentsTable.id, comment.id),
            eq(forumCommentsTable.userId, comment.userId),
          ),
        );
    });

    res.status(204).end();
  },
);

router.get(
  "/forum/posts/:id/comments",
  optionalAuth,
  async (req, res): Promise<void> => {
    const params = ListForumCommentsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const query = ListForumCommentsQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: query.error.message });
      return;
    }
    let cursor;
    try {
      cursor = decodePageCursor(query.data.cursor, `comments:${params.data.id}`);
    } catch {
      res.status(400).json({ error: "Invalid pagination cursor" });
      return;
    }
    const limit = query.data.limit;
    const [post] = await db
      .select({ id: forumPostsTable.id })
      .from(forumPostsTable)
      .where(
        and(
          eq(forumPostsTable.id, params.data.id),
          eq(forumPostsTable.isHidden, false),
        ),
      )
      .limit(1);
    if (!post) {
      res.status(404).json({ error: "Discussion not found" });
      return;
    }
    const rows = await db.execute<CommentPageRow>(
      forumCommentPageQuery(params.data.id, limit, cursor),
    );
    const { page: comments, nextCursor } = pageResult(rows.rows, limit, `comments:${params.data.id}`);
    const profiles = await getProfiles(
      [...new Set(comments.map((comment) => comment.userId))],
      (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
    );
    const viewerIsAdmin = req.userId
      ? (await checkAdminAccess(req, req.userId)) === true
      : false;
    res.json(
      ListForumCommentsResponse.parse({
        nextCursor,
        comments: comments.map((comment) => ({
          ...comment,
          authorName: profiles.get(comment.userId)?.displayName ?? "Bangkok traveler",
          canDelete: comment.userId === req.userId || viewerIsAdmin,
        })),
      }),
    );
  },
);

router.post(
  "/forum/posts/:id/comments",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = CreateForumCommentParams.safeParse(req.params);
    const parsed = CreateForumCommentBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [post] = await db
      .select({ id: forumPostsTable.id })
      .from(forumPostsTable)
      .where(
        and(
          eq(forumPostsTable.id, params.data.id),
          eq(forumPostsTable.isHidden, false),
        ),
      )
      .limit(1);
    if (!post) {
      res.status(404).json({ error: "Discussion not found" });
      return;
    }

    const [comment] = await db
      .insert(forumCommentsTable)
      .values({
        postId: params.data.id,
        userId,
        body: parsed.data.body.trim(),
      })
      .returning();
    const profile = (await getProfiles(
      [userId],
      (error) => req.log.warn({ err: error }, "Community email username lookup failed"),
    )).get(userId);

    await awardPoints(
      userId,
      "reply",
      "forum-comment",
      comment.id,
      2,
      "Replied to a traveler discussion",
    );

    res.status(201).json(
      CreateForumCommentResponse.parse({
        ...comment,
        authorName: profile?.displayName ?? "Bangkok traveler",
        canDelete: true,
      }),
    );
  },
);

export default router;
