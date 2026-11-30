import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const reviewsTable = pgTable(
  "travel_reviews",
  {
    id: serial("id").primaryKey(),
    placeId: text("place_id").notNull(),
    userId: text("user_id").notNull(),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    photoPath: text("photo_path"),
    isHidden: boolean("is_hidden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("travel_reviews_user_place_unique").on(
      table.userId,
      table.placeId,
    ),
    index("travel_reviews_place_created_idx").on(
      table.placeId,
      sql`${table.createdAt} desc`,
    ),
    index("travel_reviews_photo_cursor_idx").on(
      table.createdAt,
      sql`('review:' || ${table.id}::text) collate "C"`,
    ).where(sql`${table.isHidden} = false and ${table.photoPath} is not null`),
  ],
);

export const insertReviewSchema = createInsertSchema(reviewsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertReview = z.infer<typeof insertReviewSchema>;
export type Review = typeof reviewsTable.$inferSelect;
