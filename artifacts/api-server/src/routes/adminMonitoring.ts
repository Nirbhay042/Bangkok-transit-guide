import { Router, type IRouter } from "express";
import os from "node:os";
import { readFile, statfs } from "node:fs/promises";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { databaseEnvironment, pool } from "@workspace/db";
import { GetAdminMonitoringSnapshotResponse } from "@workspace/api-zod";
import { requireAdmin, requireAuth } from "../middlewares/auth";
import { usesFirebaseAuth } from "../lib/firebaseAdminUsers";
import { getConfiguredAdminCount } from "../middlewares/auth";
import { isResendConfigured } from "../lib/resend";

const router: IRouter = Router();
const loopDelay = monitorEventLoopDelay({ resolution: 20 });
loopDelay.enable();

let lastCpuUsage = process.cpuUsage();
let lastCpuSampleAt = process.hrtime.bigint();
let cpuPercent: number | null = null;

function sampleCpu(): void {
  const now = process.hrtime.bigint();
  const elapsedMs = Number(now - lastCpuSampleAt) / 1_000_000;
  const usage = process.cpuUsage(lastCpuUsage);
  const cpuMs = (usage.user + usage.system) / 1_000;
  const cpuCount = Math.max(1, os.cpus().length);
  cpuPercent = elapsedMs > 0 ? Math.round((cpuMs / elapsedMs / cpuCount) * 10_000) / 100 : null;
  lastCpuUsage = process.cpuUsage();
  lastCpuSampleAt = now;
}
const cpuTimer = setInterval(sampleCpu, 5_000);
cpuTimer.unref();

async function readCgroupMemoryLimit(): Promise<number | null> {
  try {
    const raw = (await readFile("/sys/fs/cgroup/memory.max", "utf8")).trim();
    if (raw === "max") return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

async function readCgroupCpuQuota(): Promise<number | null> {
  try {
    const [quotaText, periodText] = (await readFile("/sys/fs/cgroup/cpu.max", "utf8")).trim().split(/\s+/);
    const quota = Number(quotaText);
    const period = Number(periodText);
    return Number.isFinite(quota) && quota > 0 && Number.isFinite(period) && period > 0
      ? Math.round((quota / period) * 100) / 100
      : null;
  } catch {
    return null;
  }
}

type DatabaseDiagnostics = {
  indexStatsAvailable: boolean;
  indexes: Array<{
    table: string;
    index: string;
    sizeBytes: number;
    scans: number;
    tuplesRead: number;
    tuplesFetched: number;
  }>;
  lockWaits: {
    available: boolean;
    waitingCount: number;
    longestWaitSeconds: number;
  };
  slowQueries: {
    available: boolean;
    reason: string;
    entries: Array<{
      queryId: string;
      calls: number;
      meanMs: number;
      maxMs: number;
      totalMs: number;
    }>;
  };
};

async function readDatabaseDiagnostics(): Promise<DatabaseDiagnostics> {
  const [indexResult, lockResult] = await Promise.all([
    pool.query<{
      table_name: string;
      index_name: string;
      size_bytes: string;
      scans: string;
      tuples_read: string;
      tuples_fetched: string;
    }>(`
      SELECT
        schemaname || '.' || relname AS table_name,
        indexrelname AS index_name,
        pg_relation_size(indexrelid)::text AS size_bytes,
        idx_scan::text AS scans,
        idx_tup_read::text AS tuples_read,
        idx_tup_fetch::text AS tuples_fetched
      FROM pg_stat_user_indexes
      ORDER BY pg_relation_size(indexrelid) DESC
      LIMIT 25
    `).then((result) => ({ result, available: true as const })).catch(() => ({ result: null, available: false as const })),
    pool.query<{ waiting_count: string; longest_wait_seconds: string }>(`
      SELECT
        count(*)::text AS waiting_count,
        coalesce(max(extract(epoch FROM now() - query_start)), 0)::text AS longest_wait_seconds
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pid <> pg_backend_pid()
        AND wait_event_type = 'Lock'
    `).then((result) => ({ result, available: true as const })).catch(() => ({ result: null, available: false as const })),
  ]);

  const lockRow = lockResult.result?.rows[0];
  let slowQueries: DatabaseDiagnostics["slowQueries"] = {
    available: false,
    reason: "pg_stat_statements is not enabled.",
    entries: [],
  };

  try {
    const extension = await pool.query<{ installed: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') AS installed",
    );
    if (extension.rows[0]?.installed) {
      const stats = await pool.query<{
        query_id: string;
        calls: string;
        mean_ms: string;
        max_ms: string;
        total_ms: string;
      }>(`
        SELECT
          queryid::text AS query_id,
          calls::text AS calls,
          mean_exec_time::text AS mean_ms,
          max_exec_time::text AS max_ms,
          total_exec_time::text AS total_ms
        FROM pg_stat_statements
        WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
          AND calls > 0
          AND queryid IS NOT NULL
        ORDER BY mean_exec_time DESC
        LIMIT 10
      `);
      slowQueries = {
        available: true,
        reason: "",
        entries: stats.rows.map((row) => ({
          queryId: row.query_id,
          calls: Number(row.calls),
          meanMs: Number(row.mean_ms),
          maxMs: Number(row.max_ms),
          totalMs: Number(row.total_ms),
        })),
      };
    }
  } catch {
    slowQueries = {
      available: false,
      reason: "Query statistics are unavailable or the database role cannot read them.",
      entries: [],
    };
  }

  return {
    indexStatsAvailable: indexResult.available,
    indexes: (indexResult.result?.rows ?? []).map((row) => ({
      table: row.table_name,
      index: row.index_name,
      sizeBytes: Number(row.size_bytes),
      scans: Number(row.scans),
      tuplesRead: Number(row.tuples_read),
      tuplesFetched: Number(row.tuples_fetched),
    })),
    lockWaits: {
      available: lockResult.available,
      waitingCount: Number(lockRow?.waiting_count ?? 0),
      longestWaitSeconds: Number(lockRow?.longest_wait_seconds ?? 0),
    },
    slowQueries,
  };
}

function isSet(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

router.get("/admin/monitoring", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const probeStarted = performance.now();
    await pool.query("select 1");
    const databaseProbeMs = Math.round(performance.now() - probeStarted);
    const [database, tableSizes, usage, routeUsage, dailyUsage, restarts, filesystem, memoryLimitBytes, cpuQuota, databaseDiagnostics] = await Promise.all([
      pool.query<{
        size_bytes: string;
        table_count: string;
        estimated_rows: string;
        active_connections: string;
      }>(`
        SELECT
          pg_database_size(current_database())::text AS size_bytes,
          (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public')::text AS table_count,
          (SELECT coalesce(sum(n_live_tup), 0) FROM pg_stat_user_tables)::text AS estimated_rows,
          (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database())::text AS active_connections
      `),
      pool.query<{
        table_name: string;
        bytes: string;
        estimated_rows: string;
      }>(`
        SELECT
          relname AS table_name,
          pg_total_relation_size(relid)::text AS bytes,
          n_live_tup::text AS estimated_rows
        FROM pg_stat_user_tables
        ORDER BY pg_total_relation_size(relid) DESC
        LIMIT 20
      `),
      pool.query<{
        requests_24h: string;
        requests_30d: string;
        errors_24h: string;
        rate_limited_24h: string;
        unauthorized_24h: string;
        forbidden_24h: string;
        average_latency_24h: string;
        request_bytes_24h: string;
        response_bytes_24h: string;
      }>(`
        SELECT
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours'), 0)::text AS requests_24h,
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '30 days'), 0)::text AS requests_30d,
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours' AND status_code >= 400), 0)::text AS errors_24h,
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours' AND status_code = 429), 0)::text AS rate_limited_24h,
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours' AND status_code = 401), 0)::text AS unauthorized_24h,
          coalesce(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours' AND status_code = 403), 0)::text AS forbidden_24h,
          coalesce(round(
            sum(total_duration_ms) FILTER (WHERE bucket_start >= now() - interval '24 hours')::numeric
            / nullif(sum(request_count) FILTER (WHERE bucket_start >= now() - interval '24 hours'), 0)
          ), 0)::text AS average_latency_24h,
          coalesce(sum(request_bytes) FILTER (WHERE bucket_start >= now() - interval '24 hours'), 0)::text AS request_bytes_24h,
          coalesce(sum(response_bytes) FILTER (WHERE bucket_start >= now() - interval '24 hours'), 0)::text AS response_bytes_24h
        FROM api_metric_buckets
        WHERE bucket_start >= now() - interval '30 days'
      `),
      pool.query<{
        method: string;
        route: string;
        requests: string;
        errors: string;
        average_latency_ms: string;
        max_latency_ms: string;
      }>(`
        SELECT
          method,
          route,
          sum(request_count)::text AS requests,
          sum(request_count) FILTER (WHERE status_code >= 400)::text AS errors,
          round(sum(total_duration_ms)::numeric / nullif(sum(request_count), 0))::text AS average_latency_ms,
          max(max_duration_ms)::text AS max_latency_ms
        FROM api_metric_buckets
        WHERE bucket_start >= now() - interval '24 hours'
        GROUP BY method, route
        ORDER BY sum(request_count) DESC
        LIMIT 30
      `),
      pool.query<{ day: string; requests: string; errors: string }>(`
        SELECT
          (bucket_start AT TIME ZONE 'Asia/Bangkok')::date::text AS day,
          sum(request_count)::text AS requests,
          sum(request_count) FILTER (WHERE status_code >= 400)::text AS errors
        FROM api_metric_buckets
        WHERE bucket_start >= now() - interval '30 days'
        GROUP BY (bucket_start AT TIME ZONE 'Asia/Bangkok')::date
        ORDER BY day
      `),
      pool.query<{ id: number; started_at: Date; node_version: string; environment: string }>(`
        SELECT id, started_at, node_version, environment
        FROM system_runtime_events
        ORDER BY started_at DESC
        LIMIT 20
      `),
      statfs(process.cwd()).catch(() => null),
      readCgroupMemoryLimit(),
      readCgroupCpuQuota(),
      readDatabaseDiagnostics(),
    ]);

    const [databaseRow] = database.rows;
    const [usageRow] = usage.rows;
    let filesystemStats: { totalBytes: number; usedBytes: number; freeBytes: number } | null = null;
    if (filesystem) {
      const blockSize = Number(filesystem.bsize);
      const totalBytes = Number(filesystem.blocks) * blockSize;
      const freeBytes = Number(filesystem.bavail) * blockSize;
      filesystemStats = {
        totalBytes,
        usedBytes: Math.max(0, totalBytes - freeBytes),
        freeBytes,
      };
    }
    const envAdminCount = getConfiguredAdminCount();
    const cspMode = "report-only";
    res.json(GetAdminMonitoringSnapshotResponse.parse({
      sampledAt: new Date().toISOString(),
      service: {
        status: "healthy",
        processUptimeSeconds: Math.floor(process.uptime()),
        nodeVersion: process.version,
        environment: databaseEnvironment,
        eventLoopDelayMs: Math.round(loopDelay.mean / 1_000_000) || 0,
        cpuPercent,
        cpuQuotaCores: cpuQuota,
        cpuHostCoreCount: os.cpus().length,
        memory: {
          rssBytes: process.memoryUsage().rss,
          heapUsedBytes: process.memoryUsage().heapUsed,
          heapTotalBytes: process.memoryUsage().heapTotal,
          hostReportedTotalBytes: os.totalmem(),
          hostReportedFreeBytes: os.freemem(),
          cgroupLimitBytes: memoryLimitBytes,
        },
        filesystem: filesystemStats,
        filesystemNote: "Runtime filesystem only; this is not durable App Storage.",
      },
      database: {
        status: "healthy",
        probeLatencyMs: databaseProbeMs,
        sizeBytes: Number(databaseRow?.size_bytes ?? 0),
        tableCount: Number(databaseRow?.table_count ?? 0),
        estimatedRows: Number(databaseRow?.estimated_rows ?? 0),
        activeConnections: Number(databaseRow?.active_connections ?? 0),
        pool: {
          total: pool.totalCount,
          idle: pool.idleCount,
          waiting: pool.waitingCount,
        },
        topTables: tableSizes.rows.map((row) => ({
          table: row.table_name,
          bytes: Number(row.bytes),
          estimatedRows: Number(row.estimated_rows),
        })),
        diagnostics: databaseDiagnostics,
      },
      api: {
        requests24h: Number(usageRow?.requests_24h ?? 0),
        requests30d: Number(usageRow?.requests_30d ?? 0),
        errors24h: Number(usageRow?.errors_24h ?? 0),
        rateLimited24h: Number(usageRow?.rate_limited_24h ?? 0),
        unauthorizedResponses24h: Number(usageRow?.unauthorized_24h ?? 0),
        forbiddenResponses24h: Number(usageRow?.forbidden_24h ?? 0),
        averageLatencyMs24h: Number(usageRow?.average_latency_24h ?? 0),
        requestBytes24h: Number(usageRow?.request_bytes_24h ?? 0),
        responseBytes24h: Number(usageRow?.response_bytes_24h ?? 0),
        routes: routeUsage.rows.map((row) => ({
          method: row.method,
          route: row.route,
          requests: Number(row.requests),
          errors: Number(row.errors ?? 0),
          averageLatencyMs: Number(row.average_latency_ms ?? 0),
          maxLatencyMs: Number(row.max_latency_ms ?? 0),
        })),
        daily: dailyUsage.rows.map((row) => ({
          day: row.day,
          requests: Number(row.requests),
          errors: Number(row.errors ?? 0),
        })),
      },
      security: {
        authentication: usesFirebaseAuth() ? "Firebase Authentication" : "Clerk",
        configuredAdminCount: envAdminCount,
        sameOriginWriteGuard: true,
        apiWriteRateLimit: true,
        helmetHeaders: true,
        hstsEnabledInProduction: process.env.NODE_ENV === "production",
        contentSecurityPolicy: cspMode,
        failedLoginHistory: "Not available from this app; authentication events remain with the identity provider.",
        ipAndDeviceTracking: "Not collected.",
      },
      integrations: [
        { name: "PostgreSQL", configured: true, status: "healthy" },
        {
          name: usesFirebaseAuth() ? "Firebase Authentication" : "Clerk authentication",
          configured: usesFirebaseAuth()
            ? isSet("FIREBASE_SERVICE_ACCOUNT_JSON")
            : isSet("CLERK_SECRET_KEY") && isSet("CLERK_PUBLISHABLE_KEY"),
          status: "provider health not independently probed",
        },
        { name: "Resend authentication email", configured: isResendConfigured() && isSet("AUTH_EMAIL_FROM"), status: "sender and project API key presence only" },
        { name: "Google Maps JavaScript key", configured: isSet("VITE_GOOGLE_MAPS_API_KEY"), status: "key presence only; billing and API restrictions are not checked" },
        { name: "Mapbox token", configured: isSet("VITE_MAPBOX_ACCESS_TOKEN"), status: "key presence only" },
        { name: "App Storage", configured: isSet("DEFAULT_OBJECT_STORAGE_BUCKET_ID"), status: "bucket configuration only" },
      ],
      restarts: restarts.rows.map((row) => ({
        id: row.id,
        startedAt: row.started_at,
        nodeVersion: row.node_version,
        environment: row.environment,
      })),
      retentionDays: 90,
      notes: [
        "Metrics are aggregated by route, method, status and minute; no IP, account, query string, request body or raw user-agent is stored.",
        "CPU, memory and filesystem values describe this runtime container, not total Replit deployment capacity.",
        "CPU is process usage normalized over host-reported cores; the cgroup CPU quota is shown separately. Daily API totals use Asia/Bangkok dates.",
        "Replit Publishing Monitoring provides deployment uptime checks and alerts separately; those platform results are not imported into this app dashboard.",
        "Replit-managed production database backups and point-in-time recovery are configured in the Replit Database tool, not through this app API.",
        "A restore drill still requires a separate staging database; provider quotas and external SSL expiry require provider-level monitoring.",
      ],
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin monitoring snapshot failed");
    res.status(503).json({ error: "System monitoring is temporarily unavailable." });
  }
});

export default router;
