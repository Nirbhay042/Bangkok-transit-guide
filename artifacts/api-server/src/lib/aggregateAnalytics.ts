import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, siteAnalyticsDailyAggregatesTable } from "@workspace/db";
import {
  bangkokDateKey,
  isReportableAggregateCount,
  shiftDateKey,
} from "./aggregateAnalyticsPolicy";

export {
  ANALYTICS_MINIMUM_REPORT_COUNT,
  bangkokDateKey,
  shiftDateKey,
} from "./aggregateAnalyticsPolicy";

export async function countAggregatePageViewsForDay(day: string): Promise<number> {
  const [row] = await db.select({
    count: sql<number>`coalesce(sum(${siteAnalyticsDailyAggregatesTable.eventCount}), 0)::int`,
  }).from(siteAnalyticsDailyAggregatesTable)
    .where(and(
      eq(siteAnalyticsDailyAggregatesTable.day, day),
      eq(siteAnalyticsDailyAggregatesTable.metricType, "page_view"),
    ));
  return Number(row?.count ?? 0);
}

export type AggregateAnalyticsReport = {
  days: number;
  fromDay: string;
  throughDay: string;
  pageViews: number;
  featureUses: number;
  countries: Array<{ countryCode: string; pageViews: number }>;
  pages: Array<{ pageKey: string; views: number }>;
  features: Array<{ pageKey: string; featureKey: string; uses: number }>;
};

export async function readAggregateAnalytics(
  days: number,
  now = new Date(),
): Promise<AggregateAnalyticsReport> {
  const throughDay = bangkokDateKey(now);
  const fromDay = shiftDateKey(throughDay, 1 - days);
  const withinRange = and(
    gte(siteAnalyticsDailyAggregatesTable.day, fromDay),
    lte(siteAnalyticsDailyAggregatesTable.day, throughDay),
  );
  const eventCount = sql<number>`sum(${siteAnalyticsDailyAggregatesTable.eventCount})::int`;
  const [totals, pages, countries, features] = await Promise.all([
    db.select({
      metricType: siteAnalyticsDailyAggregatesTable.metricType,
      count: eventCount,
    }).from(siteAnalyticsDailyAggregatesTable)
      .where(withinRange)
      .groupBy(siteAnalyticsDailyAggregatesTable.metricType),
    db.select({
      pageKey: siteAnalyticsDailyAggregatesTable.pageKey,
      views: eventCount,
    }).from(siteAnalyticsDailyAggregatesTable)
      .where(and(withinRange, eq(siteAnalyticsDailyAggregatesTable.metricType, "page_view")))
      .groupBy(siteAnalyticsDailyAggregatesTable.pageKey)
      .orderBy(desc(eventCount))
      .limit(20),
    db.select({
      countryCode: siteAnalyticsDailyAggregatesTable.countryCode,
      pageViews: eventCount,
    }).from(siteAnalyticsDailyAggregatesTable)
      .where(and(withinRange, eq(siteAnalyticsDailyAggregatesTable.metricType, "page_view")))
      .groupBy(siteAnalyticsDailyAggregatesTable.countryCode)
      .orderBy(desc(eventCount))
      .limit(100),
    db.select({
      pageKey: siteAnalyticsDailyAggregatesTable.pageKey,
      featureKey: siteAnalyticsDailyAggregatesTable.featureKey,
      uses: eventCount,
    }).from(siteAnalyticsDailyAggregatesTable)
      .where(and(
        withinRange,
        eq(siteAnalyticsDailyAggregatesTable.metricType, "feature_use"),
      ))
      .groupBy(
        siteAnalyticsDailyAggregatesTable.pageKey,
        siteAnalyticsDailyAggregatesTable.featureKey,
      )
      .orderBy(desc(eventCount))
      .limit(40),
  ]);

  const totalsByType = new Map(totals.map((item) => [item.metricType, Number(item.count ?? 0)]));
  return {
    days,
    fromDay,
    throughDay,
    pageViews: totalsByType.get("page_view") ?? 0,
    featureUses: totalsByType.get("feature_use") ?? 0,
    countries: countries
      .filter((item) => isReportableAggregateCount(Number(item.pageViews)))
      .map((item) => ({ countryCode: item.countryCode, pageViews: Number(item.pageViews) })),
    pages: pages
      .filter((item) => isReportableAggregateCount(Number(item.views)))
      .map((item) => ({ pageKey: item.pageKey, views: Number(item.views) })),
    features: features
      .filter((item) => isReportableAggregateCount(Number(item.uses)))
      .map((item) => ({
        pageKey: item.pageKey,
        featureKey: item.featureKey,
        uses: Number(item.uses),
      })),
  };
}
