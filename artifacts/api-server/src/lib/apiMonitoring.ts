import type { NextFunction, Request, Response } from "express";
import { sql } from "drizzle-orm";
import { apiMetricBucketsTable, db, systemRuntimeEventsTable } from "@workspace/db";
import { logger } from "./logger";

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

function clampBytes(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), 1_000_000_000) : 0;
}

function safeRouteKey(req: Request): string {
  const routePath = typeof req.route?.path === "string" ? req.route.path : null;
  if (routePath) return `${req.baseUrl}${routePath}`.replace(/\/+/g, "/").slice(0, 240) || "/api";

  const segments = req.path.split("/").filter(Boolean);
  if (segments[0] !== "api") return "/api/:unmatched";
  return `/${segments.slice(0, 2).join("/")}${segments.length > 2 ? "/:unmatched" : ""}`.slice(0, 240);
}

export function apiMetricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint();
  res.once("finish", () => {
    if (!req.path.startsWith("/api/") || req.path.startsWith("/api/__clerk/") || req.method === "OPTIONS") return;
    const elapsedMs = Math.max(0, Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000));
    const bucketMillis = 60_000;
    const bucketStart = new Date(Math.floor(Date.now() / bucketMillis) * bucketMillis);
    const method = req.method.slice(0, 12).toUpperCase();
    const route = safeRouteKey(req);
    const statusCode = res.statusCode;
    const key = `${bucketStart.toISOString()}|${method}|${route}|${statusCode}`;
    const current = pending.get(key);
    const requestBytes = clampBytes(req.get("content-length"));
    const responseBytes = clampBytes(res.getHeader("content-length"));

    if (current) {
      current.requestCount += 1;
      current.totalDurationMs += elapsedMs;
      current.maxDurationMs = Math.max(current.maxDurationMs, elapsedMs);
      current.requestBytes += requestBytes;
      current.responseBytes += responseBytes;
    } else {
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

async function flushApiMetrics(): Promise<void> {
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

    const now = Date.now();
    if (now - lastRetentionCleanupAt >= 24 * 60 * 60 * 1000) {
      lastRetentionCleanupAt = now;
      await db.delete(apiMetricBucketsTable)
        .where(sql`${apiMetricBucketsTable.bucketStart} < now() - interval '90 days'`);
    }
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
        pending.set(key, metric);
      }
    }
    if (Date.now() - lastFlushErrorAt >= 60_000) {
      lastFlushErrorAt = Date.now();
      logger.error({ err: error }, "Aggregated API metrics could not be saved");
    }
  } finally {
    flushInProgress = false;
  }
}

export function startApiMonitoring(): void {
  void db.insert(systemRuntimeEventsTable).values({
    nodeVersion: process.version,
    environment: process.env.NODE_ENV ?? "unknown",
  }).catch((error: unknown) => {
    logger.error({ err: error }, "Runtime start event could not be saved");
  });
  const timer = setInterval(() => void flushApiMetrics(), 15_000);
  timer.unref();
}
