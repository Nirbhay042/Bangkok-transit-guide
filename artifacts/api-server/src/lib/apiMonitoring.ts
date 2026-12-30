import type { NextFunction, Request, Response } from "express";
import { sql } from "drizzle-orm";
import { apiMetricBucketsTable, db, systemRuntimeEventsTable } from "@workspace/db";
import { logger } from "./logger";
import { apiRouteLabel, contentLengthBytes } from "./apiMetricPolicy";

type PendingMetric = {
  bucketStart: Date;
  method: string;
  route: string;
  statusCode: number;
  requestCount: number;
  totalDurationMs: number;
  maxDurationMs: number;
  requestBytes: number;
  responseBytes: number;
};

const pending = new Map<string, PendingMetric>();
let flushInProgress = false;
let lastFlushErrorAt = 0;
let lastRetentionCleanupAt = 0;
let monitoringStarted = false;
let lastBufferWarningAt = 0;
const MAX_PENDING_BUCKETS = 5_000;
const API_METRIC_FLUSH_INTERVAL_MS = 60_000;

export function apiMetricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const shouldCapture = req.path.startsWith("/api/")
    && req.method !== "OPTIONS";
  const startedAt = process.hrtime.bigint();
  res.once("finish", () => {
    if (!shouldCapture) return;
    const elapsedMs = Math.max(0, Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000));
    const bucketMillis = 60_000;
    const bucketStart = new Date(Math.floor(Date.now() / bucketMillis) * bucketMillis);
    const method = req.method.slice(0, 12).toUpperCase();
    const route = apiRouteLabel(req.route?.path);
    const statusCode = res.statusCode;
    const key = `${bucketStart.toISOString()}|${method}|${route}|${statusCode}`;
    const current = pending.get(key);
    const requestBytes = contentLengthBytes(req.get("content-length"));
    const responseBytes = contentLengthBytes(res.getHeader("content-length"));

    if (current) {
      current.requestCount += 1;
      current.totalDurationMs += elapsedMs;
      current.maxDurationMs = Math.max(current.maxDurationMs, elapsedMs);
      current.requestBytes += requestBytes;
      current.responseBytes += responseBytes;
    } else {
      if (pending.size >= MAX_PENDING_BUCKETS) {
        if (Date.now() - lastBufferWarningAt > 60_000) {
          lastBufferWarningAt = Date.now();
          logger.warn("API metrics buffer is full; some aggregates are being dropped until persistence recovers");
        }
        return;
      }
      pending.set(key, {
        bucketStart,
        method,
        route,
        statusCode,
        requestCount: 1,
        totalDurationMs: elapsedMs,
        maxDurationMs: elapsedMs,
        requestBytes,
        responseBytes,
      });
    }
  });
  next();
}

export async function flushApiMetrics(): Promise<void> {
  if (flushInProgress || pending.size === 0) return;
  flushInProgress = true;
  const batch = [...pending.values()];
  pending.clear();
  try {
    await db.insert(apiMetricBucketsTable)
      .values(batch)
      .onConflictDoUpdate({
        target: [
          apiMetricBucketsTable.bucketStart,
          apiMetricBucketsTable.method,
          apiMetricBucketsTable.route,
          apiMetricBucketsTable.statusCode,
        ],
        set: {
          requestCount: sql`${apiMetricBucketsTable.requestCount} + excluded.request_count`,
          totalDurationMs: sql`${apiMetricBucketsTable.totalDurationMs} + excluded.total_duration_ms`,
          maxDurationMs: sql`greatest(${apiMetricBucketsTable.maxDurationMs}, excluded.max_duration_ms)`,
          requestBytes: sql`${apiMetricBucketsTable.requestBytes} + excluded.request_bytes`,
          responseBytes: sql`${apiMetricBucketsTable.responseBytes} + excluded.response_bytes`,
        },
      });

  } catch (error) {
    for (const metric of batch) {
      const key = `${metric.bucketStart.toISOString()}|${metric.method}|${metric.route}|${metric.statusCode}`;
      const current = pending.get(key);
      if (current) {
        current.requestCount += metric.requestCount;
        current.totalDurationMs += metric.totalDurationMs;
        current.maxDurationMs = Math.max(current.maxDurationMs, metric.maxDurationMs);
        current.requestBytes += metric.requestBytes;
        current.responseBytes += metric.responseBytes;
      } else {
        if (pending.size < MAX_PENDING_BUCKETS) pending.set(key, metric);
      }
    }
    if (Date.now() - lastFlushErrorAt >= 60_000) {
      lastFlushErrorAt = Date.now();
      logger.error({ err: error }, "Aggregated API metrics could not be saved");
    }
  } finally {
    flushInProgress = false;
  }
  const now = Date.now();
  if (now - lastRetentionCleanupAt >= 24 * 60 * 60 * 1000) {
    lastRetentionCleanupAt = now;
    await db.delete(apiMetricBucketsTable)
      .where(sql`${apiMetricBucketsTable.bucketStart} < now() - interval '90 days'`)
      .catch((error: unknown) => logger.error({ err: error }, "API metric retention cleanup failed"));
    await db.delete(systemRuntimeEventsTable)
      .where(sql`${systemRuntimeEventsTable.startedAt} < now() - interval '90 days'`)
      .catch((error: unknown) => logger.error({ err: error }, "Runtime history retention cleanup failed"));
  }
}

export function recordApiRuntimeStart(): void {
  void db.insert(systemRuntimeEventsTable).values({
    nodeVersion: process.version,
    environment: process.env.NODE_ENV ?? "unknown",
  }).catch((error: unknown) => {
    logger.error({ err: error }, "Runtime start event could not be saved");
  });
}

export function startApiMonitoring(): void {
  if (monitoringStarted) return;
  monitoringStarted = true;
  recordApiRuntimeStart();
  const timer = setInterval(() => void flushApiMetrics(), API_METRIC_FLUSH_INTERVAL_MS);
  timer.unref();
}
