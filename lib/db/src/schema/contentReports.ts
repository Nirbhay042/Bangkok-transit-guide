import { sql } from "drizzle-orm";
import {
  check,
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

export const contentReportsTable = pgTable(
  "content_reports",
  {
    id: serial("id").primaryKey(),
    reporterUserId: text("reporter_user_id").notNull(),
    targetType: text("target_type").notNull(),
    targetId: integer("target_id").notNull(),
    reason: text("reason").notNull(),
    note: text("note"),
    status: text("status").notNull().default("pending"),
    resolvedByUserId: text("resolved_by_user_id"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "content_reports_target_type_check",
      sql`${table.targetType} in ('review', 'forum_post', 'forum_comment')`,
    ),
    check(
      "content_reports_reason_check",
      sql`${table.reason} in ('misleading', 'abusive', 'spam', 'outdated', 'other')`,
    ),
    check(
      "content_reports_status_check",
      sql`${table.status} in ('pending', 'dismissed', 'removed')`,
    ),
    uniqueIndex("content_reports_reporter_target_unique").on(
      table.reporterUserId,
      table.targetType,
      table.targetId,
    ),
    index("content_reports_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
);

export const insertContentReportSchema = createInsertSchema(
  contentReportsTable,
).omit({
  id: true,
  status: true,
  resolvedByUserId: true,
  resolvedAt: true,
  createdAt: true,
});

export type InsertContentReport = z.infer<typeof insertContentReportSchema>;
export type ContentReport = typeof contentReportsTable.$inferSelect;
