import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const siteFeedbackTable = pgTable(
  "site_feedback",
  {
    id: serial("id").primaryKey(),
    rating: integer("rating"),
    comment: text("comment"),
    status: text("status").notNull().default("new"),
    priority: text("priority").notNull().default("normal"),
    internalNote: text("internal_note"),
    assignedToUserId: text("assigned_to_user_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("site_feedback_status_check", sql`${table.status} in ('new', 'in_progress', 'resolved', 'closed')`),
    check("site_feedback_priority_check", sql`${table.priority} in ('low', 'normal', 'high', 'urgent')`),
    check("site_feedback_note_length_check", sql`${table.internalNote} is null or length(${table.internalNote}) <= 2000`),
    check(
      "site_feedback_rating_check",
      sql`${table.rating} is null or ${table.rating} between 1 and 5`,
    ),
    check(
      "site_feedback_content_check",
      sql`${table.rating} is not null or length(trim(coalesce(${table.comment}, ''))) > 0`,
    ),
    index("site_feedback_created_idx").on(table.createdAt),
    index("site_feedback_status_created_idx").on(table.status, table.createdAt),
  ],
);
