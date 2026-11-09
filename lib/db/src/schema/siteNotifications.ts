import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const siteNotificationsTable = pgTable(
  "site_notifications",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("site_notifications_status_published_idx").on(table.status, table.publishedAt),
    index("site_notifications_expiry_idx").on(table.expiresAt),
    index("site_notifications_archive_idx").on(table.archivedAt),
  ],
);

export const siteNotificationReadsTable = pgTable(
  "site_notification_reads",
  {
    id: serial("id").primaryKey(),
    notificationId: integer("notification_id").notNull().references(() => siteNotificationsTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("site_notification_reads_notification_user_unique").on(table.notificationId, table.userId),
    index("site_notification_reads_user_read_idx").on(table.userId, table.readAt),
  ],
);
