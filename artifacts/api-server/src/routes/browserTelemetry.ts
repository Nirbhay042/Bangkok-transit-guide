import { Router, type IRouter } from "express";
import { browserTelemetrySamplesTable, db, pool } from "@workspace/db";
import {
  GetAdminBrowserPerformanceQueryParams,
  GetAdminBrowserPerformanceResponse,
  SubmitBrowserTelemetryBody,
} from "@workspace/api-zod";
import { requireAdmin, requireAuth } from "../middlewares/auth";
import { pruneExpiredAnalytics } from "../lib/siteAnalyticsRetention";
import { normalizeBrowserReportDays, validBrowserMetricValues } from "../lib/browserTelemetryPolicy";

const router: IRouter = Router();

router.post("/telemetry/browser", async (req, res): Promise<void> => {
  const body = SubmitBrowserTelemetryBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Explicit performance consent and valid anonymous samples are required." });
    return;
  }
  if (!validBrowserMetricValues(body.data.metrics)) {
    res.status(400).json({ error: "Performance samples are outside the supported range." });
    return;
  }
  await pruneExpiredAnalytics();
  await db.insert(browserTelemetrySamplesTable).values(body.data.metrics.map((metric) => ({
    pageKey: body.data.pageKey,
    device: body.data.device,
    metric: metric.name,
    value: metric.value,
  })));
  res.sendStatus(204);
});

router.get("/admin/performance", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const query = GetAdminBrowserPerformanceQueryParams.safeParse({
    days: normalizeBrowserReportDays(req.query.days),
  });
  if (!query.success) {
    res.status(400).json({ error: "Choose a 7, 30 or 90 day report." });
    return;
  }
  const days = query.data.days ?? 30;
  await pruneExpiredAnalytics();
  const [metrics, reliability] = await Promise.all([
    pool.query<{ page_key: string; device: string; metric: string; samples: string; p75: number; maximum: number }>(`
      SELECT page_key, device, metric, count(*)::text AS samples,
        percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75,
        max(value) AS maximum
      FROM browser_telemetry_samples
      WHERE recorded_at >= now() - ($1::int * interval '1 day')
        AND metric IN ('FCP', 'LCP', 'INP', 'CLS', 'TTFB')
      GROUP BY page_key, device, metric
      ORDER BY page_key, device, metric
    `, [days]),
    pool.query<{ page_key: string; metric: string; occurrences: string; last_seen: Date }>(`
      SELECT page_key, metric, count(*)::text AS occurrences, max(recorded_at) AS last_seen
      FROM browser_telemetry_samples
      WHERE recorded_at >= now() - ($1::int * interval '1 day')
        AND metric IN ('JS_ERROR', 'REJECTION', 'IMAGE_ERROR')
      GROUP BY page_key, metric
      ORDER BY count(*) DESC
    `, [days]),
  ]);
  res.json(GetAdminBrowserPerformanceResponse.parse({
    days,
    sampleRate: 0.2,
    metrics: metrics.rows.map((row) => ({
      pageKey: row.page_key,
      device: row.device,
      metric: row.metric,
      samples: Number(row.samples),
      p75: Number(row.p75),
      maximum: Number(row.maximum),
    })),
    reliability: reliability.rows.map((row) => ({
      pageKey: row.page_key,
      metric: row.metric,
      occurrences: Number(row.occurrences),
      lastSeenAt: row.last_seen,
    })),
  }));
});

export default router;
