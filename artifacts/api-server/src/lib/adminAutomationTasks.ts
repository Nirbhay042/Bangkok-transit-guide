import { and, eq, isNull, sql } from "drizzle-orm";
import type { AdminAutomation } from "@workspace/api-zod";
import {
  apiMetricBucketsTable,
  db,
  siteContentItemsTable,
} from "@workspace/db";
import { readAggregateAnalytics } from "./aggregateAnalytics";
import { analyticsReportPeriodDays } from "./adminAutomationPolicy";
import { sendAdminReportEmail } from "./adminReportEmail";
import { captureSecuritySnapshot } from "../routes/adminPhase3";

export async function executeAdminAutomationTask(
  automation: AdminAutomation,
  actorId: string,
): Promise<string> {
  if (automation.taskType === "health_snapshot") {
    const [traffic, [publishedCount]] = await Promise.all([
      readAggregateAnalytics(1),
      db.select({ published: sql<number>`count(*)::int` })
        .from(siteContentItemsTable)
        .where(and(
          eq(siteContentItemsTable.status, "published"),
          isNull(siteContentItemsTable.deletedAt),
        )),
    ]);
    const security = await captureSecuritySnapshot(actorId);
    const activeAlerts = security.alerts.filter((alert) => alert.state === "active").length;
    return `Scheduled health snapshot completed: database queries succeeded; ${traffic.pageViews} aggregate page views today (Bangkok time); ${publishedCount?.published ?? 0} published content pages; ${activeAlerts} active aggregate alerts were checked.`;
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
  const traffic = await readAggregateAnalytics(days);
  const [api] = await db.select({
    requests: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}), 0)::int`,
    serverErrors: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}) FILTER (WHERE ${apiMetricBucketsTable.statusCode} >= 500), 0)::int`,
    averageMs: sql<number | null>`round(sum(${apiMetricBucketsTable.totalDurationMs})::numeric / nullif(sum(${apiMetricBucketsTable.requestCount}), 0), 1)::float`,
  }).from(apiMetricBucketsTable)
    .where(sql`${apiMetricBucketsTable.bucketStart} >= now() - (${days} * interval '1 day')`);
  const formatTop = (items: { key: string; count: number }[]) => items
    .map((item) => `${item.key} (${item.count})`)
    .join(", ") || "no reportable groups (counts below five are hidden)";
  const topPages = traffic.pages.slice(0, 3).map((item) => ({
    key: item.pageKey,
    count: item.views,
  }));
  const topFeatures = traffic.features.slice(0, 3).map((item) => ({
    key: `${item.pageKey}/${item.featureKey}`,
    count: item.uses,
  }));
  const topCountries = traffic.countries.slice(0, 5).map((item) => ({
    key: item.countryCode,
    count: item.pageViews,
  }));
  const label = automation.frequency === "monthly" ? "30-day monthly" : `${days}-day`;
  const summary = `Scheduled ${label} aggregate analytics report: ${traffic.pageViews} page views, ${traffic.featureUses} feature uses; top pages: ${formatTop(topPages)}; top features: ${formatTop(topFeatures)}; countries by page views: ${formatTop(topCountries)}; API ${api?.requests ?? 0} requests, ${api?.serverErrors ?? 0} server errors, ${api?.averageMs ?? "no"}ms average latency. No visitor or session counts are collected.`;
  await sendAdminReportEmail({
    automationId: automation.id,
    dedupeAnchor: automation.lastRunAt?.toISOString() ?? automation.createdAt.toISOString(),
    frequency: automation.frequency,
    summary,
  });
  return `${summary} A privacy-limited summary was accepted for delivery to configured admins.`;
}
