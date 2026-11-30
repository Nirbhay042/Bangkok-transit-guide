import { and, count, desc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateForumCommentBody,
  CreateForumCommentParams,
  CreateForumCommentResponse,
  CreateForumPostBody,
  CreateForumPostResponse,
  ListForumCommentsParams,
  ListForumCommentsQueryParams,
  ListForumCommentsResponse,
  ListForumPostsQueryParams,
  ListForumPostsResponse,
} from "@workspace/api-zod";
import {
  db,
  forumCommentsTable,
  forumPostsTable,
  pointEventsTable,
  travelerProfilesTable,
} from "@workspace/db";
import { requireAuth, requireUserId } from "../middlewares/auth";
import { decodePageCursor, pageResult } from "../lib/pageCursor";
import { forumCommentPageQuery, type CommentPageRow } from "../lib/forumCommentPage";

const router: IRouter = Router();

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
): Promise<Map<string, { displayName: string; avatarUrl: string | null }>> {
  if (!userIds.length) return new Map();
  const profiles = await db
    .select({
      userId: travelerProfilesTable.userId,
      displayName: travelerProfilesTable.displayName,
      avatarUrl: travelerProfilesTable.avatarUrl,
    })
    .from(travelerProfilesTable)
    .where(inArray(travelerProfilesTable.userId, userIds));
  return new Map(profiles.map((profile) => [profile.userId, profile]));
}

router.get("/forum/posts", async (req, res): Promise<void> => {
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
  const profiles = await getProfiles([...new Set(posts.map((post) => post.userId))]);

  res.json(
    ListForumPostsResponse.parse({
      total: Number(totalRow?.total ?? 0),
      posts: posts.map((post) => ({
        ...post,
        authorName: profiles.get(post.userId)?.displayName ?? "Bangkok traveler",
        avatarUrl: profiles.get(post.userId)?.avatarUrl ?? null,
        replyCount: commentCountByPost.get(post.id) ?? 0,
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
    const [profile] = await db
      .select({
        displayName: travelerProfilesTable.displayName,
        avatarUrl: travelerProfilesTable.avatarUrl,
      })
      .from(travelerProfilesTable)
      .where(eq(travelerProfilesTable.userId, userId))
      .limit(1);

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
      }),
    );
  },
);

router.get(
  "/forum/posts/:id/comments",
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
    const profiles = await getProfiles([
      ...new Set(comments.map((comment) => comment.userId)),
    ]);
    res.json(
      ListForumCommentsResponse.parse({
        nextCursor,
        comments: comments.map((comment) => ({
          ...comment,
          authorName: profiles.get(comment.userId)?.displayName ?? "Bangkok traveler",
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
    const [profile] = await db
      .select({ displayName: travelerProfilesTable.displayName })
      .from(travelerProfilesTable)
      .where(eq(travelerProfilesTable.userId, userId))
      .limit(1);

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
      }),
    );
  },
);

export default router;
