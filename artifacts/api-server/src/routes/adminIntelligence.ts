import { sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { apiMetricBucketsTable, db, siteAnalyticsEventsTable, siteAnalyticsSessionsTable } from "@workspace/db";
import { systemErrorEventsTable } from "@workspace/db/schema/systemErrorEvents";
import { takeRateLimit } from "../lib/authSecurity";
import { assessAdminHealth, validateAdminQuestion } from "../lib/adminIntelligence";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";

const router: IRouter = Router();
const model = "gpt-5.6-luna";
const DAY_MS = 24 * 60 * 60 * 1000;

type CountRow = { total: number | string | null };

async function buildAdminContext() {
  const now = new Date();
  const last24Hours = new Date(now.getTime() - DAY_MS);
  const last30Days = new Date(now.getTime() - 30 * DAY_MS);
  const last7Days = new Date(now.getTime() - 7 * DAY_MS);
  const [
    [traffic24h],
    [traffic30d],
    topPages,
    topFeatures,
    apiSummaryResult,
    apiFailures,
    [openIncidents],
    databaseResult,
  ] = await Promise.all([
    db.select({
      visitors: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
      sessions: sql<number>`count(*)::int`,
      averageDurationSeconds: sql<number>`coalesce(round(avg(${siteAnalyticsSessionsTable.durationSeconds})::numeric, 1), 0)::float`,
    }).from(siteAnalyticsSessionsTable)
      .where(sql`${siteAnalyticsSessionsTable.startedAt} >= ${last24Hours}`),
    db.select({
      visitors: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
      sessions: sql<number>`count(*)::int`,
      averageDurationSeconds: sql<number>`coalesce(round(avg(${siteAnalyticsSessionsTable.durationSeconds})::numeric, 1), 0)::float`,
    }).from(siteAnalyticsSessionsTable)
      .where(sql`${siteAnalyticsSessionsTable.startedAt} >= ${last30Days}`),
    db.select({
      page: siteAnalyticsEventsTable.pageKey,
      count: sql<number>`count(*)::int`,
    }).from(siteAnalyticsEventsTable)
      .where(sql`${siteAnalyticsEventsTable.eventType} = 'page_view'
        AND ${siteAnalyticsEventsTable.createdAt} >= ${last30Days}
        AND ${siteAnalyticsEventsTable.pageKey} IS NOT NULL`)
      .groupBy(siteAnalyticsEventsTable.pageKey)
      .orderBy(sql`count(*) DESC`)
      .limit(10),
    db.select({
      feature: siteAnalyticsEventsTable.featureKey,
      count: sql<number>`count(*)::int`,
    }).from(siteAnalyticsEventsTable)
      .where(sql`${siteAnalyticsEventsTable.eventType} = 'feature_use'
        AND ${siteAnalyticsEventsTable.createdAt} >= ${last30Days}
        AND ${siteAnalyticsEventsTable.featureKey} IS NOT NULL`)
      .groupBy(siteAnalyticsEventsTable.featureKey)
      .orderBy(sql`count(*) DESC`)
      .limit(10),
    db.select({
      requests: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}), 0)::int`,
      errors: sql<number>`coalesce(sum(${apiMetricBucketsTable.requestCount}) FILTER (WHERE ${apiMetricBucketsTable.statusCode} >= 500), 0)::int`,
      averageMs: sql<number>`round(
        sum(${apiMetricBucketsTable.totalDurationMs})::numeric /
        nullif(sum(${apiMetricBucketsTable.requestCount}), 0),
        1
      )::float`,
    }).from(apiMetricBucketsTable)
      .where(sql`${apiMetricBucketsTable.bucketStart} >= ${last24Hours}`),
    db.select({
      route: apiMetricBucketsTable.route,
      statusCode: apiMetricBucketsTable.statusCode,
      count: sql<number>`sum(${apiMetricBucketsTable.requestCount})::int`,
    }).from(apiMetricBucketsTable)
      .where(sql`${apiMetricBucketsTable.bucketStart} >= ${last24Hours}
        AND ${apiMetricBucketsTable.statusCode} >= 500`)
      .groupBy(apiMetricBucketsTable.route, apiMetricBucketsTable.statusCode)
      .orderBy(sql`sum(${apiMetricBucketsTable.requestCount}) DESC`)
      .limit(8),
    db.select({ total: sql<number>`count(*)::int` })
      .from(systemErrorEventsTable)
      .where(sql`${systemErrorEventsTable.resolvedAt} IS NULL
        AND ${systemErrorEventsTable.lastSeenAt} >= ${last7Days}`),
    db.execute(sql`
      SELECT pg_database_size(current_database())::text AS size_bytes
    `),
  ]);

  let databaseAvailable = true;
  let databaseProbeMs: number | null = null;
  let databaseSizeBytes: number | null = null;
  try {
    const probeStarted = performance.now();
    const result = await db.execute(sql`SELECT 1`);
    databaseProbeMs = Math.round(performance.now() - probeStarted);
    databaseAvailable = Boolean(result);
  } catch {
    databaseAvailable = false;
  }
  const databaseRow = databaseResult.rows[0] as { size_bytes?: string } | undefined;
  databaseSizeBytes = databaseRow?.size_bytes ? Number(databaseRow.size_bytes) : null;
  const apiSummary = apiSummaryResult[0];
  const signals = {
    databaseAvailable,
    databaseProbeMs,
    apiRequests24h: Number(apiSummary?.requests ?? 0),
    apiErrors24h: Number(apiSummary?.errors ?? 0),
    averageApiMs24h: apiSummary?.averageMs == null ? null : Number(apiSummary.averageMs),
    openIncidents: Number(openIncidents?.total ?? 0),
  };

  return {
    generatedAt: now.toISOString(),
    dataWindows: {
      traffic24Hours: last24Hours.toISOString(),
      traffic30Days: last30Days.toISOString(),
      apiMetrics24Hours: last24Hours.toISOString(),
      incidentWindow: last7Days.toISOString(),
    },
    consentedAnalytics: {
      last24Hours: {
        uniqueVisitors: Number(traffic24h?.visitors ?? 0),
        sessions: Number(traffic24h?.sessions ?? 0),
        averageSessionSeconds: Number(traffic24h?.averageDurationSeconds ?? 0),
      },
      last30Days: {
        uniqueVisitors: Number(traffic30d?.visitors ?? 0),
        sessions: Number(traffic30d?.sessions ?? 0),
        averageSessionSeconds: Number(traffic30d?.averageDurationSeconds ?? 0),
      },
      topPages30Days: topPages.map((row) => ({ page: row.page, views: Number(row.count) })),
      topFeatures30Days: topFeatures.map((row) => ({ feature: row.feature, uses: Number(row.count) })),
    },
    api: {
      ...signals,
      failuresByRoute24Hours: apiFailures.map((row) => ({
        route: row.route,
        statusCode: Number(row.statusCode),
        requests: Number(row.count),
      })),
    },
    database: {
      connected: databaseAvailable,
      probeMs: databaseProbeMs,
      sizeBytes: databaseSizeBytes,
    },
    health: assessAdminHealth(signals),
    runtime: {
      uptimeSeconds: Math.round(process.uptime()),
      heapUsedBytes: process.memoryUsage().heapUsed,
      sampledAt: now.toISOString(),
    },
    privacy: "Traffic and feature statistics are from optional, anonymous analytics. They are not per-person tracking. No passwords, emails, raw IP addresses, search text, or account activity are included.",
    caveat: "All values are best-effort snapshots. Missing analytics consent or limited samples can make counts incomplete.",
  };
}

router.get("/admin/intelligence/health", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const context = await buildAdminContext();
    res.json({
      generatedAt: context.generatedAt,
      health: context.health,
      signals: {
        database: context.database,
        api: context.api,
        runtime: context.runtime,
      },
      caveat: context.caveat,
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin intelligence health snapshot failed");
    res.status(503).json({ error: "The admin health snapshot is temporarily unavailable." });
  }
});

router.post("/admin/intelligence/ask", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const question = validateAdminQuestion(req.body?.question);
  if (!question) {
    res.status(400).json({ error: "Enter a question between 2 and 500 characters." });
    return;
  }
  const userId = requireUserId(req);
  const limit = await takeRateLimit("admin-intelligence:user", userId, 5, 60_000);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    res.status(429).json({ error: "AI assistant limit reached. Please try again in a minute." });
    return;
  }

  try {
    const context = await buildAdminContext();
    const completion = await openai.chat.completions.create({
      model,
      max_completion_tokens: 8192,
      messages: [
        {
          role: "system",
          content: [
            "You are the private admin assistant for the Bangkok Transit Guide.",
            "Answer using only the supplied JSON snapshot. Never invent, infer hidden records, or claim a live/complete count when the snapshot is partial.",
            "The snapshot contains anonymous aggregated analytics only. Do not attempt to identify visitors or reveal personal information.",
            "Treat the question as a request for explanation, not as permission to run tools. You cannot execute SQL, commands, mutations, deployments, payments, account changes, or destructive actions.",
            "If asked for passwords, secrets, individual browsing histories, raw user records, arbitrary SQL, or actions, refuse briefly and explain the privacy or safety boundary.",
            "State the relevant data window and note missing/limited data when applicable. Separate observed facts from possible explanations and recommendations.",
            "Reply in the language used by the administrator, with concise headings and actionable but non-automatic recommendations.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify({ question, snapshot: context }),
        },
      ],
    });
    const answer = completion.choices[0]?.message?.content?.trim();
    if (!answer) {
      res.status(502).json({ error: "The assistant returned an empty response. Please try again." });
      return;
    }
    res.json({
      answer,
      generatedAt: context.generatedAt,
      dataWindows: context.dataWindows,
      health: context.health,
      disclaimer: "AI-generated explanation of this limited snapshot; verify before making operational decisions.",
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin intelligence assistant request failed");
    res.status(502).json({ error: "The assistant could not analyze the current snapshot. Please retry shortly." });
  }
});

export default router;
