import { sql } from "drizzle-orm";
import {
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const travelerPhotosTable = pgTable(
  "traveler_photos",
  {
    id: serial("id").primaryKey(),
    placeId: text("place_id"),
    userId: text("user_id").notNull(),
    caption: text("caption").notNull().default(""),
    photoPath: text("photo_path").notNull(),
    mediaType: text("media_type").notNull().default("image"),
    username: text("username"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("traveler_photos_photo_path_unique").on(table.photoPath),
    index("traveler_photos_place_created_idx").on(
      table.placeId,
      table.createdAt,
    ),
    index("traveler_photos_created_idx").on(table.createdAt),
    index("traveler_photos_cursor_idx").on(
      table.createdAt,
      sql`('memory:' || ${table.id}::text) collate "C"`,
    ),
  ],
);

export const travelerPhotoLikesTable = pgTable(
  "traveler_photo_likes",
  {
    id: serial("id").primaryKey(),
    photoKey: text("photo_key").notNull(),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("traveler_photo_likes_photo_user_unique").on(
      table.photoKey,
      table.userId,
    ),
    index("traveler_photo_likes_photo_idx").on(table.photoKey),
  ],
);

export const insertTravelerPhotoSchema = createInsertSchema(
  travelerPhotosTable,
).omit({ id: true, createdAt: true });

export type InsertTravelerPhoto = z.infer<typeof insertTravelerPhotoSchema>;
export type TravelerPhoto = typeof travelerPhotosTable.$inferSelect;
export type TravelerPhotoLike = typeof travelerPhotoLikesTable.$inferSelect;
