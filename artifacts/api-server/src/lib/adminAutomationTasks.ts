import { and, eq, isNull, sql } from "drizzle-orm";
import type { AdminAutomation } from "@workspace/api-zod";
import {
  apiMetricBucketsTable,
  db,
  siteAnalyticsEventsTable,
  siteAnalyticsSessionsTable,
  siteContentItemsTable,
} from "@workspace/db";
import { analyticsReportPeriodDays } from "./adminAutomationPolicy";
import { sendAdminReportEmail } from "./adminReportEmail";
import { captureSecuritySnapshot } from "../routes/adminPhase3";

export async function executeAdminAutomationTask(
  automation: AdminAutomation,
  actorId: string,
): Promise<string> {
  if (automation.taskType === "health_snapshot") {
    const [[sessionSummary], [publishedCount]] = await Promise.all([
      db.select({ sessions24h: sql<number>`count(*)::int` })
        .from(siteAnalyticsSessionsTable)
        .where(sql`${siteAnalyticsSessionsTable.startedAt} >= now() - interval '24 hours'`),
      db.select({ published: sql<number>`count(*)::int` })
        .from(siteContentItemsTable)
        .where(and(
          eq(siteContentItemsTable.status, "published"),
          isNull(siteContentItemsTable.deletedAt),
        )),
    ]);
    const security = await captureSecuritySnapshot(actorId);
    const activeAlerts = security.alerts.filter((alert) => alert.state === "active").length;
    return `Scheduled health snapshot completed: database queries succeeded; ${sessionSummary?.sessions24h ?? 0} opted-in sessions in the last 24 hours; ${publishedCount?.published ?? 0} published content pages; ${activeAlerts} active aggregate alerts were checked.`;
  }

  if (automation.taskType === "seo_metadata_audit") {
    const items = await db.select({
      seoTitle: siteContentItemsTable.seoTitle,
      metaDescription: siteContentItemsTable.metaDescription,
      imageUrl: siteContentItemsTable.imageUrl,
      imageAlt: siteContentItemsTable.imageAlt,
      canonicalUrl: siteContentItemsTable.canonicalUrl,
    }).from(siteContentItemsTable)
      .where(and(
        eq(siteContentItemsTable.status, "published"),
        isNull(siteContentItemsTable.deletedAt),
      ))
      .limit(500);
    const missingTitle = items.filter((item) => !item.seoTitle?.trim()).length;
    const missingDescription = items.filter((item) => !item.metaDescription?.trim()).length;
    const imagesMissingAlt = items.filter((item) => Boolean(item.imageUrl) && !item.imageAlt?.trim()).length;
    const missingCanonical = items.filter((item) => !item.canonicalUrl?.trim()).length;
    return `Scheduled SEO audit checked ${items.length} published CMS pages (maximum 500): ${missingTitle} missing SEO title, ${missingDescription} missing meta description, ${imagesMissingAlt} images missing alt text, ${missingCanonical} missing canonical URL. No content was changed.`;
  }

  const days = analyticsReportPeriodDays(automation.frequency);
  const [traffic] = await db.select({
    visitors: sql<number>`count(DISTINCT ${siteAnalyticsSessionsTable.visitorHash})::int`,
    sessions: sql<number>`count(*)::int`,
    averageSessionSeconds: sql<number>`coalesce(round(avg(${siteAnalyticsSessionsTable.durationSeconds})::numeric, 1), 0)::float`,
  }).from(siteAnalyticsSessionsTable)
    .where(sql`${siteAnalyticsSessionsTable.startedAt} >= now() - (${days} * interval '1 day')`);
  const [api] = await db.select({
    requests: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}), 0)::int`,
    serverErrors: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}) FILTER (WHERE ${apiMetricBucketsTable.statusCode} >= 500), 0)::int`,
    averageMs: sql<number | null>`round(sum(${apiMetricBucketsTable.totalDurationMs})::numeric / nullif(sum(${apiMetricBucketsTable.requestCount}), 0), 1)::float`,
  }).from(apiMetricBucketsTable)
    .where(sql`${apiMetricBucketsTable.bucketStart} >= now() - (${days} * interval '1 day')`);
  const topPages = await db.select({
    key: siteAnalyticsEventsTable.pageKey,
    count: sql<number>`count(*)::int`,
  }).from(siteAnalyticsEventsTable)
    .where(sql`${siteAnalyticsEventsTable.eventType} = 'page_view' AND ${siteAnalyticsEventsTable.createdAt} >= now() - (${days} * interval '1 day') AND ${siteAnalyticsEventsTable.pageKey} IS NOT NULL`)
    .groupBy(siteAnalyticsEventsTable.pageKey)
    .orderBy(sql`count(*) DESC`)
    .limit(3);
  const topFeatures = await db.select({
    key: siteAnalyticsEventsTable.featureKey,
    count: sql<number>`count(*)::int`,
  }).from(siteAnalyticsEventsTable)
    .where(sql`${siteAnalyticsEventsTable.eventType} = 'feature_use' AND ${siteAnalyticsEventsTable.createdAt} >= now() - (${days} * interval '1 day') AND ${siteAnalyticsEventsTable.featureKey} IS NOT NULL`)
    .groupBy(siteAnalyticsEventsTable.featureKey)
    .orderBy(sql`count(*) DESC`)
    .limit(3);

  const formatTop = (items: { key: string | null; count: number }[]) => items
    .filter((item): item is { key: string; count: number } => Boolean(item.key))
    .map((item) => `${item.key} (${item.count})`)
    .join(", ") || "no consented data";
  const label = automation.frequency === "monthly" ? "30-day monthly" : `${days}-day`;
  const summary = `Scheduled ${label} analytics report: ${traffic?.visitors ?? 0} anonymous opt-in visitors, ${traffic?.sessions ?? 0} sessions, ${traffic?.averageSessionSeconds ?? 0}s average session; top pages: ${formatTop(topPages)}; top features: ${formatTop(topFeatures)}; API ${api?.requests ?? 0} requests, ${api?.serverErrors ?? 0} server errors, ${api?.averageMs ?? "no"}ms average latency. Counts exclude visitors who declined analytics consent.`;
  await sendAdminReportEmail({
    automationId: automation.id,
    dedupeAnchor: automation.lastRunAt?.toISOString() ?? automation.createdAt.toISOString(),
    frequency: automation.frequency,
    summary,
  });
  return `${summary} A privacy-limited summary was accepted for delivery to configured admins.`;
}
