import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const systemErrorEventsTable = pgTable(
  "system_error_events",
  {
    id: serial("id").primaryKey(),
    fingerprint: text("fingerprint").notNull(),
    method: text("method").notNull(),
    route: text("route").notNull(),
    statusCode: integer("status_code").notNull(),
    requestId: text("request_id"),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastAlertAt: timestamp("last_alert_at", { withTimezone: true }),
    alertStatus: text("alert_status").notNull().default("off"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedByUserId: text("resolved_by_user_id"),
  },
  (table) => [
    uniqueIndex("system_error_events_fingerprint_unique").on(table.fingerprint),
    index("system_error_events_open_seen_idx").on(
      table.resolvedAt,
      table.lastSeenAt,
    ),
  ],
);

export type SystemErrorEvent = typeof systemErrorEventsTable.$inferSelect;
