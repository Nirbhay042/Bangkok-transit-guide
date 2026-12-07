import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, siteAnalyticsDailyAggregatesTable } from "@workspace/db";

export const ANALYTICS_MINIMUM_REPORT_COUNT = 5;

function bangkokDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDateKey(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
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
      .filter((item) => Number(item.pageViews) >= ANALYTICS_MINIMUM_REPORT_COUNT)
      .map((item) => ({ countryCode: item.countryCode, pageViews: Number(item.pageViews) })),
    pages: pages
      .filter((item) => Number(item.views) >= ANALYTICS_MINIMUM_REPORT_COUNT)
      .map((item) => ({ pageKey: item.pageKey, views: Number(item.views) })),
    features: features
      .filter((item) => Number(item.uses) >= ANALYTICS_MINIMUM_REPORT_COUNT)
      .map((item) => ({
        pageKey: item.pageKey,
        featureKey: item.featureKey,
        uses: Number(item.uses),
      })),
  };
}
