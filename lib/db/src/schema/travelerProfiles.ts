import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const travelerProfilesTable = pgTable("traveler_profiles", {
  userId: text("user_id").primaryKey(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertTravelerProfileSchema = createInsertSchema(
  travelerProfilesTable,
).omit({ createdAt: true, updatedAt: true });

export type InsertTravelerProfile = z.infer<
  typeof insertTravelerProfileSchema
>;
export type TravelerProfile = typeof travelerProfilesTable.$inferSelect;
