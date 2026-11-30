import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const firebaseIdentityLinksTable = pgTable(
  "firebase_identity_links",
  {
    firebaseUid: text("firebase_uid").primaryKey(),
    appUserId: text("app_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("firebase_identity_links_app_user_idx").on(table.appUserId),
  ],
);

export const insertFirebaseIdentityLinkSchema = createInsertSchema(
  firebaseIdentityLinksTable,
).omit({ createdAt: true });

export type FirebaseIdentityLink = typeof firebaseIdentityLinksTable.$inferSelect;
export type InsertFirebaseIdentityLink = z.infer<
  typeof insertFirebaseIdentityLinkSchema
>;
