import {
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

export const pointEventsTable = pgTable(
  "traveler_point_events",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    points: integer("points").notNull(),
    reason: text("reason").notNull(),
    description: text("description").notNull(),
    referenceType: text("reference_type").notNull(),
    referenceId: text("reference_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("traveler_point_events_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
    uniqueIndex("traveler_point_events_reference_unique").on(
      table.userId,
      table.referenceType,
      table.referenceId,
    ),
  ],
);

export const insertPointEventSchema = createInsertSchema(
  pointEventsTable,
).omit({ id: true, createdAt: true });

export type InsertPointEvent = z.infer<typeof insertPointEventSchema>;
export type PointEvent = typeof pointEventsTable.$inferSelect;
