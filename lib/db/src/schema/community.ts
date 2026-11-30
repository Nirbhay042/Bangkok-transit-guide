import {
  index,
  integer,
  boolean,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const forumPostsTable = pgTable(
  "forum_posts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    topic: text("topic").notNull(),
    isHidden: boolean("is_hidden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("forum_posts_created_idx").on(table.createdAt)],
);

export const forumCommentsTable = pgTable(
  "forum_comments",
  {
    id: serial("id").primaryKey(),
    postId: integer("post_id")
      .notNull()
      .references(() => forumPostsTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    body: text("body").notNull(),
    isHidden: boolean("is_hidden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("forum_comments_post_created_idx").on(table.postId, table.createdAt),
    index("forum_comments_post_visible_created_id_idx").on(table.postId, table.isHidden, table.createdAt, table.id),
  ],
);

export const insertForumPostSchema = createInsertSchema(forumPostsTable).omit({
  id: true,
  createdAt: true,
});
export const insertForumCommentSchema = createInsertSchema(
  forumCommentsTable,
).omit({ id: true, createdAt: true });

export type InsertForumPost = z.infer<typeof insertForumPostSchema>;
export type InsertForumComment = z.infer<typeof insertForumCommentSchema>;
export type ForumPost = typeof forumPostsTable.$inferSelect;
export type ForumComment = typeof forumCommentsTable.$inferSelect;
