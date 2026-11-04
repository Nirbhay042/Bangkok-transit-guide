import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const siteFeedbackTable = pgTable(
  "site_feedback",
  {
    id: serial("id").primaryKey(),
    rating: integer("rating"),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "site_feedback_rating_check",
      sql`${table.rating} is null or ${table.rating} between 1 and 5`,
    ),
    check(
      "site_feedback_content_check",
      sql`${table.rating} is not null or length(trim(coalesce(${table.comment}, ''))) > 0`,
    ),
    index("site_feedback_created_idx").on(table.createdAt),
  ],
);
