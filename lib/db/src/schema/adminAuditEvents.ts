import { index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const adminAuditEventsTable = pgTable(
  "admin_audit_events",
  {
    id: serial("id").primaryKey(),
    actorUserId: text("actor_user_id").notNull(),
    action: text("action").notNull(),
    subjectUserId: text("subject_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admin_audit_events_created_at_idx").on(table.createdAt),
    index("admin_audit_events_subject_created_idx").on(
      table.subjectUserId,
      table.createdAt,
    ),
  ],
);

export type AdminAuditEvent = typeof adminAuditEventsTable.$inferSelect;
