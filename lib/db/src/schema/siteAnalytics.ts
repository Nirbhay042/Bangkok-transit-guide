import { createInsertSchema } from "drizzle-zod";
import { index, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const siteAnalyticsSessionsTable = pgTable(
  "site_analytics_sessions",
  {
    sessionHash: text("session_hash").primaryKey(),
    visitorHash: text("visitor_hash").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    landingPage: varchar("landing_page", { length: 32 }).notNull(),
    currentPage: varchar("current_page", { length: 32 }).notNull(),
    countryCode: varchar("country_code", { length: 2 }),
    deviceCategory: varchar("device_category", { length: 16 }).notNull(),
    browserCategory: varchar("browser_category", { length: 16 }).notNull(),
    sourceCategory: varchar("source_category", { length: 16 }).notNull(),
  },
  (table) => [
    index("site_analytics_sessions_visitor_started_idx").on(table.visitorHash, table.startedAt),
    index("site_analytics_sessions_started_idx").on(table.startedAt),
    index("site_analytics_sessions_seen_idx").on(table.lastSeenAt),
  ],
);

export const siteAnalyticsEventsTable = pgTable(
  "site_analytics_events",
  {
    id: serial("id").primaryKey(),
    sessionHash: text("session_hash")
      .notNull()
      .references(() => siteAnalyticsSessionsTable.sessionHash, { onDelete: "cascade" }),
    eventType: varchar("event_type", { length: 24 }).notNull(),
    pageKey: varchar("page_key", { length: 32 }),
    featureKey: varchar("feature_key", { length: 40 }),
    linkKey: varchar("link_key", { length: 32 }),
    durationSeconds: integer("duration_seconds"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("site_analytics_events_created_idx").on(table.createdAt),
    index("site_analytics_events_type_created_idx").on(table.eventType, table.createdAt),
    index("site_analytics_events_session_type_idx").on(table.sessionHash, table.eventType),
  ],
);

export const insertSiteAnalyticsSessionSchema = createInsertSchema(siteAnalyticsSessionsTable)
  .omit({ startedAt: true, lastSeenAt: true, endedAt: true });
export const insertSiteAnalyticsEventSchema = createInsertSchema(siteAnalyticsEventsTable)
  .omit({ id: true, createdAt: true });

export type InsertSiteAnalyticsSession = z.infer<typeof insertSiteAnalyticsSessionSchema>;
export type SiteAnalyticsSession = typeof siteAnalyticsSessionsTable.$inferSelect;
export type InsertSiteAnalyticsEvent = z.infer<typeof insertSiteAnalyticsEventSchema>;
export type SiteAnalyticsEvent = typeof siteAnalyticsEventsTable.$inferSelect;
