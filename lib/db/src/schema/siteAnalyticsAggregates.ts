import { createInsertSchema } from "drizzle-zod";
import { date, index, integer, pgTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const siteAnalyticsDailyAggregatesTable = pgTable(
  "site_analytics_daily_aggregates",
  {
    day: date("day", { mode: "string" }).notNull(),
    countryCode: varchar("country_code", { length: 2 }).notNull().default("ZZ"),
    pageKey: varchar("page_key", { length: 32 }).notNull(),
    metricType: varchar("metric_type", { length: 16 }).notNull(),
    featureKey: varchar("feature_key", { length: 40 }).notNull().default(""),
    eventCount: integer("event_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("site_analytics_daily_aggregates_key_idx")
      .on(table.day, table.countryCode, table.pageKey, table.metricType, table.featureKey),
    index("site_analytics_daily_aggregates_day_idx").on(table.day),
  ],
);

export const insertSiteAnalyticsDailyAggregateSchema = createInsertSchema(siteAnalyticsDailyAggregatesTable);
export type InsertSiteAnalyticsDailyAggregate = z.infer<typeof insertSiteAnalyticsDailyAggregateSchema>;
export type SiteAnalyticsDailyAggregate = typeof siteAnalyticsDailyAggregatesTable.$inferSelect;
