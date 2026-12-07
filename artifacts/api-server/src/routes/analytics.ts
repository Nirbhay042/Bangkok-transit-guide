import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  siteAnalyticsDailyAggregatesTable,
  siteAnalyticsSessionsTable,
} from "@workspace/db";
import {
  ForgetSiteAnalyticsBody,
  ForgetSiteAnalyticsResponse,
  RecordSiteAnalyticsEventBody,
  RecordSiteAnalyticsEventResponse,
} from "@workspace/api-zod";
import { hashAnalyticsId, normalizeAnalyticsCountryCode } from "../lib/siteAnalytics";
import {
  hasOnlyAggregateAnalyticsFields,
  isConsistentAggregateAnalyticsEvent,
} from "../lib/aggregateAnalyticsPolicy";

const router: IRouter = Router();
const REQUEST_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 120;
const MAX_BUCKET_COUNT = 1_000_000;
const transientRequestBuckets = new Map<string, { count: number; expiresAt: number }>();

function bangkokDayKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function takeTransientRequestLimit(address: string, now = Date.now()): boolean {
  // The keyed request bucket exists only in memory; it is never written to the analytics database.
  const key = createHash("sha256").update(address).digest("hex");
  const current = transientRequestBuckets.get(key);
  if (!current || current.expiresAt <= now) {
    if (transientRequestBuckets.size >= 4096) {
      for (const [bucketKey, bucket] of transientRequestBuckets) {
        if (bucket.expiresAt <= now) transientRequestBuckets.delete(bucketKey);
      }
      if (transientRequestBuckets.size >= 4096) {
        const oldestKey = transientRequestBuckets.keys().next().value;
        if (oldestKey) transientRequestBuckets.delete(oldestKey);
      }
    }
    transientRequestBuckets.set(key, { count: 1, expiresAt: now + REQUEST_WINDOW_MS });
    return true;
  }
  current.count += 1;
  return current.count <= MAX_REQUESTS_PER_WINDOW;
}

router.post("/analytics/events", async (req, res): Promise<void> => {
  if (!hasOnlyAggregateAnalyticsFields(req.body)) {
    res.status(400).json({ error: "Only approved aggregate analytics fields are accepted." });
    return;
  }
  const parsed = RecordSiteAnalyticsEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Send only an approved page-view or feature-use category." });
    return;
  }
  const event = parsed.data;
  if (!isConsistentAggregateAnalyticsEvent(event)) {
    res.status(400).json({ error: "Feature-use events require exactly one approved feature category." });
    return;
  }

  if (!takeTransientRequestLimit(req.ip || req.socket.remoteAddress || "unknown")) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ error: "Please wait before sending more aggregate analytics events." });
    return;
  }

  const metricType = event.eventType;
  const featureKey = event.featureKey ?? "";
  const countryCode = normalizeAnalyticsCountryCode(req.get("X-Country-Code")) ?? "ZZ";
  const day = bangkokDayKey();
  const aggregates = siteAnalyticsDailyAggregatesTable;

  try {
    await db.insert(aggregates)
      .values({
        day,
        countryCode,
        pageKey: event.pageKey,
        metricType,
        featureKey,
        eventCount: 1,
      })
      .onConflictDoUpdate({
        target: [
          aggregates.day,
          aggregates.countryCode,
          aggregates.pageKey,
          aggregates.metricType,
          aggregates.featureKey,
        ],
        set: {
          eventCount: sql`LEAST(${aggregates.eventCount} + 1, ${MAX_BUCKET_COUNT})`,
          updatedAt: new Date(),
        },
      });
    res.status(202).json(RecordSiteAnalyticsEventResponse.parse({ accepted: true }));
  } catch (error) {
    req.log.error({ err: error }, "Aggregate site analytics could not be recorded");
    res.status(503).json({ error: "Aggregate analytics are temporarily unavailable." });
  }
});

router.post("/analytics/forget", async (req, res): Promise<void> => {
  const parsed = ForgetSiteAnalyticsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid legacy analytics identifier." });
    return;
  }
  try {
    await db.delete(siteAnalyticsSessionsTable)
      .where(
        // Legacy consented records remain deletable while their normal retention window expires.
        eq(siteAnalyticsSessionsTable.visitorHash, hashAnalyticsId(parsed.data.visitorId)),
      );
    res.json(ForgetSiteAnalyticsResponse.parse({ deleted: true }));
  } catch (error) {
    req.log.error({ err: error }, "Legacy analytics deletion failed");
    res.status(503).json({ error: "Legacy analytics could not be deleted right now." });
  }
});

export default router;
