import { sql } from "drizzle-orm";
import type { PageCursor } from "./pageCursor";

export interface CommentPageRow extends Record<string, unknown> {
  id: number;
  postId: number;
  userId: string;
  body: string;
  createdAt: Date;
  cursorTime: string;
}

export function forumCommentPageQuery(postId: number, limit: number, cursor?: PageCursor) {
  return sql`
    select id, post_id as "postId", user_id as "userId", body,
      created_at as "createdAt", created_at::text as "cursorTime"
    from forum_comments
    where post_id = ${postId} and is_hidden = false
      ${cursor ? sql`and (created_at, id) < (${cursor.time}::timestamptz, ${Number(cursor.id)})` : sql``}
    order by created_at desc, id desc limit ${limit + 1}`;
}
