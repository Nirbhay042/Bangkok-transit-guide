import { integer } from "drizzle-orm/pg-core";
import {
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const photoUploadsTable = pgTable(
  "review_photo_uploads",
  {
    id: serial("id").primaryKey(),
    objectPath: text("object_path").notNull(),
    ownerId: text("owner_id").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("review_photo_uploads_object_path_unique").on(
      table.objectPath,
    ),
  ],
);

export const insertPhotoUploadSchema = createInsertSchema(
  photoUploadsTable,
).omit({ id: true, claimedAt: true, createdAt: true });

export type InsertPhotoUpload = z.infer<typeof insertPhotoUploadSchema>;
export type PhotoUpload = typeof photoUploadsTable.$inferSelect;
