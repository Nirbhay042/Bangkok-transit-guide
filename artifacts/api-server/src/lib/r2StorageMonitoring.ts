import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import {
  r2StorageAlertsTable,
  r2StorageMonitorRunsTable,
  r2StorageProtectionEventsTable,
  r2StorageSettingsTable,
  r2StorageSnapshotsTable,
  r2StorageUploadReservationsTable,
} from "@workspace/db";
import { getConfiguredAdminEmails } from "../middlewares/auth";
import { logger } from "./logger";
import { isResendConfigured, sendResendEmail } from "./resend";
import {
  canResumeSafely,
  createStorageAlertDedupeKey,
  getCrossedThresholds,
  getStorageAlertMessage,
  getUploadProtectionDecision,
  getUsagePhase,
  type UploadProtectionDecision,
} from "./r2StoragePolicy";

const GIGABYTE = 1_000_000_000;
const R2_GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql";
const R2_MONITOR_LOCK = 7_401_930_721;
const DEFAULT_SETTINGS = {
  id: "default",
  warningPercent: 80,
  criticalPercent: 90,
  blockPercent: 95,
  fullPercent: 100,
  allowanceGbMonth: 10,
  notificationEmail: null,
  monitoringFrequencyMinutes: 15,
  automaticProtectionEnabled: true,
  manualUploadsPaused: false,
  paidUsageApproved: false,
  paidUsageReason: null,
  paidUsageApprovedBy: null,
  paidUsageApprovedAt: null,
  activeStoragePhase: 0,
  activeClassAPhase: 0,
  activeClassBPhase: 0,
  updatedByUserId: null,
};

const R2_ANALYTICS_QUERY = `
query StorageManagement($accountTag: string!, $startDate: Time!, $endDate: Time!, $bucketName: string!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      storage: r2StorageAdaptiveGroups(
        limit: 10000
        filter: { datetime_geq: $startDate, datetime_leq: $endDate, bucketName: $bucketName }
        orderBy: [datetime_DESC]
      ) {
        max { objectCount uploadCount payloadSize metadataSize }
        dimensions { datetime }
      }
      operations: r2OperationsAdaptiveGroups(
        limit: 10000
        filter: { datetime_geq: $startDate, datetime_leq: $endDate, bucketName: $bucketName }
      ) {
        sum { requests }
        dimensions { actionType }
      }
      bandwidth: r2BandwidthUsageAdaptiveGroups(
        limit: 1000
        filter: { datetime_geq: $startDate, datetime_lt: $endDate, bucketName: $bucketName }
        orderBy: [datetimeHour_ASC]
      ) {
        sum { bytesUpload bytesDownload }
        dimensions { datetimeHour }
      }
    }
  }
}`;

const CLASS_A_ACTIONS = new Set([
  "listbuckets",
  "putbucket",
  "listobjects",
  "putobject",
  "copyobject",
  "completemultipartupload",
  "createmultipartupload",
  "lifecyclestoragetiertransition",
  "listmultipartuploads",
  "uploadpart",
  "uploadpartcopy",
  "listparts",
  "putbucketencryption",
  "putbucketcors",
  "putbucketlifecycleconfiguration",
]);
const CLASS_B_ACTIONS = new Set([
  "headbucket",
  "headobject",
  "getobject",
  "usagesummary",
  "getbucketencryption",
  "getbucketlocation",
  "getbucketcors",
  "getbucketlifecycleconfiguration",
]);
const FREE_ACTIONS = new Set(["deleteobject", "deletebucket", "abortmultipartupload"]);
const OPERATION_ALLOWANCE = { class_a: 1_000_000, class_b: 10_000_000 } as const;

type AnalyticsPoint = {
  datetime: Date;
  payloadSize: number;
  metadataSize: number;
  objectCount: number;
  uploadCount: number;
};

type R2Metrics = {
  points: AnalyticsPoint[];
  classAOperations: number | null;
  classBOperations: number | null;
  bytesUploaded: number;
  bytesDownloaded: number;
  operationWindowStart: Date;
  operationWindowEnd: Date;
};

type AnalyticsOperationRow = {
  sum?: { requests?: unknown };
  dimensions?: { actionType?: unknown };
};

type GraphQLResponse = {
  data?: {
    viewer?: {
      accounts?: Array<{
        storage?: Array<{
          max?: Record<string, unknown>;
          dimensions?: { datetime?: unknown };
        }>;
        operations?: Array<{
          sum?: { requests?: unknown };
          dimensions?: { actionType?: unknown };
        }>;
        bandwidth?: Array<{
          sum?: { bytesUpload?: unknown; bytesDownload?: unknown };
          dimensions?: { datetimeHour?: unknown };
        }>;
      }>;
    };
  };
  errors?: Array<{ code?: unknown; message?: unknown; extensions?: { code?: unknown } }>;
};

function getCloudflareFailureHint(
  status: number,
  payload: GraphQLResponse | null,
): string {
  if (status === 401) return "authentication_failed";
  if (status === 403) return "account_permission_denied";
  const errors = payload?.errors ?? [];
  const codes = errors
    .map((error) => error.extensions?.code ?? error.code)
    .map((code) => String(code ?? ""))
    .filter((code) => /^[A-Z0-9_]{1,64}$/.test(code) || /^\d{1,8}$/.test(code));
  if (codes.some((code) => /AUTH|PERMISSION|FORBIDDEN|UNAUTH/i.test(code))) {
    return "graphql_auth_or_permission_error";
  }
  if (codes.some((code) => /VALIDATION|SYNTAX|QUERY/i.test(code))) {
    return "graphql_query_validation_error";
  }
  const messages = errors
    .map((error) => typeof error.message === "string" ? error.message.toLowerCase() : "")
    .join(" ");
  if (status === 429 && /rate limiter budget depleted/.test(messages)) {
    return "graphql_rate_budget_depleted";
  }
  if (status === 429 && /too many nodes|too many .*accounts|too many .*zones/.test(messages)) {
    return "graphql_query_scope_limit";
  }
  if (status === 429 && /excessive resources|query consumed/.test(messages)) {
    return "graphql_query_resource_limit";
  }
  if (/permission|not authorized|unauthorized|forbidden|invalid token/.test(messages)) {
    return "graphql_auth_or_permission_error";
  }
  if (/unknown field|cannot query field|syntax|validation/.test(messages)) {
    return "graphql_query_validation_error";
  }
  if (status === 429) {
    return codes.length ? `rate_limited_cf_${codes[0]}` : "rate_limited";
  }
  if (!payload) return "invalid_response";
  return status === 200 ? "graphql_error" : `http_${status}`;
}

function safeInteger(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function actionName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.split(/[.:/]/).at(-1)?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? null;
}

function firstDayOfCurrentMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function classifyOperations(rows: AnalyticsOperationRow[]) {
  let classA = 0;
  let classB = 0;
  let unknown = 0;
  for (const row of rows) {
    const name = actionName(row.dimensions?.actionType);
    const requests = safeInteger(row.sum?.requests);
    if (!name || requests === null) {
      unknown += 1;
      continue;
    }
    if (CLASS_A_ACTIONS.has(name)) classA += requests;
    else if (CLASS_B_ACTIONS.has(name)) classB += requests;
    else if (!FREE_ACTIONS.has(name)) unknown += 1;
  }
  return {
    classAOperations: unknown ? null : classA,
    classBOperations: unknown ? null : classB,
    unknownActionGroups: unknown,
  };
}

async function fetchAnalyticsWithRetry(
  accountId: string,
  bucketName: string,
  token: string,
  startDate: Date,
  endDate: Date,
): Promise<R2Metrics> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(R2_GRAPHQL_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: R2_ANALYTICS_QUERY,
          variables: {
            accountTag: accountId,
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
            bucketName,
          },
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const payload = await response.json().catch(() => null) as GraphQLResponse | null;
      if (!response.ok || !payload || payload.errors?.length) {
        const hint = getCloudflareFailureHint(response.status, payload);
        const retryAfter = response.headers.get("retry-after");
        let retrySeconds = retryAfter && /^\d{1,4}$/.test(retryAfter) ? Number(retryAfter) : null;
        if (retrySeconds === null) {
          const message = payload?.errors
            ?.map((error) => typeof error.message === "string" ? error.message.toLowerCase() : "")
            .join(" ") ?? "";
          const wait = message.match(/try again after\s+(\d{1,4})\s+(seconds?|minutes?|hours?)/);
          if (wait) {
            const amount = Number(wait[1]);
            retrySeconds = wait[2].startsWith("minute") ? amount * 60
              : wait[2].startsWith("hour") ? amount * 3_600
                : amount;
          }
        }
        const safeRetry = retrySeconds !== null && retrySeconds > 0 && retrySeconds <= 86_400
          ? `; retry_after_${retrySeconds}s`
          : "";
        throw new Error(`Cloudflare metrics request rejected (${hint}${safeRetry}).`);
      }
      const account = payload.data?.viewer?.accounts?.[0];
      if (!account) throw new Error("Cloudflare returned no analytics for the configured account.");

      const points: AnalyticsPoint[] = [];
      for (const row of account.storage ?? []) {
        const datetime = parseDate(row.dimensions?.datetime);
        const payloadSize = safeInteger(row.max?.payloadSize);
        const metadataSize = safeInteger(row.max?.metadataSize);
        const objectCount = safeInteger(row.max?.objectCount);
        const uploadCount = safeInteger(row.max?.uploadCount);
        if (!datetime || payloadSize === null || metadataSize === null || objectCount === null) continue;
        points.push({
          datetime,
          payloadSize,
          metadataSize,
          objectCount,
          uploadCount: uploadCount ?? 0,
        });
      }
      if (!points.length) throw new Error("Cloudflare returned no valid storage samples.");
      points.sort((left, right) => left.datetime.getTime() - right.datetime.getTime());

      const operations = classifyOperations(account.operations ?? []);
      if (operations.unknownActionGroups) {
        logger.warn(
          { count: operations.unknownActionGroups },
          "Cloudflare returned operation types not yet classified; operation totals are marked unavailable",
        );
      }

      const bandwidth = (account.bandwidth ?? []).reduce(
        (total, row) => ({
          uploaded: total.uploaded + (safeInteger(row.sum?.bytesUpload) ?? 0),
          downloaded: total.downloaded + (safeInteger(row.sum?.bytesDownload) ?? 0),
        }),
        { uploaded: 0, downloaded: 0 },
      );
      return {
        points,
        classAOperations: operations.classAOperations,
        classBOperations: operations.classBOperations,
        bytesUploaded: bandwidth.uploaded,
        bytesDownloaded: bandwidth.downloaded,
        operationWindowStart: startDate,
        operationWindowEnd: endDate,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof Error && error.message.includes("rate_limited")) break;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (2 ** attempt)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Cloudflare metrics could not be loaded.");
}

async function ensureSettings() {
  await db.insert(r2StorageSettingsTable).values(DEFAULT_SETTINGS).onConflictDoNothing();
  const [settings] = await db.select().from(r2StorageSettingsTable).where(eq(r2StorageSettingsTable.id, "default")).limit(1);
  return settings ?? DEFAULT_SETTINGS;
}

function storagePhasePercent(value: number, allowanceBytes: number): number {
  return allowanceBytes > 0 ? value / allowanceBytes * 100 : 0;
}

async function sendThresholdAlert(input: {
  metric: "storage" | "class_a" | "class_b";
  thresholdPercent: number;
  value: number;
  snapshotId: number;
  settings: Awaited<ReturnType<typeof ensureSettings>>;
}): Promise<void> {
  const dedupeKey = createStorageAlertDedupeKey(
    input.snapshotId,
    input.metric,
    input.thresholdPercent,
  );
  const recipient = input.settings.notificationEmail
    ?? getConfiguredAdminEmails()[0]
    ?? null;
  const emailStatus = !isResendConfigured() || !process.env.AUTH_EMAIL_FROM?.trim() || !recipient
    ? "disabled"
    : "pending";
  const [alert] = await db.insert(r2StorageAlertsTable).values({
    dedupeKey,
    metric: input.metric,
    thresholdPercent: input.thresholdPercent,
    observedValue: input.value,
    snapshotId: input.snapshotId,
    emailStatus,
  }).onConflictDoNothing({ target: r2StorageAlertsTable.dedupeKey }).returning();
  if (!alert || emailStatus !== "pending" || !recipient) return;

  const allowance = input.metric === "storage"
    ? `${input.settings.allowanceGbMonth} GB-month`
    : `${OPERATION_ALLOWANCE[input.metric]} monthly operations`;
  const label = input.metric === "class_a" ? "Class A operations" : input.metric === "class_b" ? "Class B operations" : "Storage usage";
  const amount = input.metric === "storage" ? `${(input.value / GIGABYTE).toFixed(3)} GB` : input.value.toLocaleString();
  const message = getStorageAlertMessage(
    input.metric,
    input.thresholdPercent,
    input.settings.blockPercent,
  );
  const body = [
    `Bangkok Transit Guide R2: ${message.headline}`,
    `Observed usage: ${amount}`,
    `Configured free allowance: ${allowance}`,
    `Threshold: ${input.thresholdPercent}% of the configured allowance.`,
    `Bucket: ${process.env.R2_BUCKET_NAME ?? "configured R2 bucket"}`,
    `Time: ${new Date().toISOString()}`,
    `Recommended action: ${message.recommendedAction}`,
    "Review Storage Management in the Admin Panel. Analytics are estimates and are not an invoice or hard Cloudflare spending limit.",
  ].join("\n");
  try {
    await sendResendEmail({
      from: process.env.AUTH_EMAIL_FROM?.trim() ?? "",
      to: recipient,
      subject: `R2 ${label} alert: ${input.thresholdPercent}%`,
      text: body,
    }, `r2-storage-alert-${alert.id}`);
    await db.update(r2StorageAlertsTable)
      .set({ emailStatus: "sent", sentAt: new Date() })
      .where(eq(r2StorageAlertsTable.id, alert.id));
  } catch (error) {
    logger.error({ err: error, alertId: alert.id }, "R2 storage alert email failed");
    await db.update(r2StorageAlertsTable)
      .set({ emailStatus: "failed", emailError: "Email delivery failed; review the Resend configuration." })
      .where(eq(r2StorageAlertsTable.id, alert.id));
  }
}

async function updateAlertPhases(
  snapshotId: number,
  settings: Awaited<ReturnType<typeof ensureSettings>>,
  currentBytes: number,
  classA: number | null,
  classB: number | null,
): Promise<void> {
  const thresholds = {
    warningPercent: settings.warningPercent,
    criticalPercent: settings.criticalPercent,
    blockPercent: settings.blockPercent,
    fullPercent: settings.fullPercent,
  };
  const storagePercent = storagePhasePercent(currentBytes, settings.allowanceGbMonth * GIGABYTE);
  const nextStoragePhase = getUsagePhase(storagePercent, thresholds);
  const nextClassAPhase = classA === null ? settings.activeClassAPhase : getUsagePhase(classA / OPERATION_ALLOWANCE.class_a * 100, thresholds);
  const nextClassBPhase = classB === null ? settings.activeClassBPhase : getUsagePhase(classB / OPERATION_ALLOWANCE.class_b * 100, thresholds);

  const metrics = [
    { metric: "storage" as const, previous: settings.activeStoragePhase, next: nextStoragePhase, value: currentBytes },
    { metric: "class_a" as const, previous: settings.activeClassAPhase, next: nextClassAPhase, value: classA ?? 0 },
    { metric: "class_b" as const, previous: settings.activeClassBPhase, next: nextClassBPhase, value: classB ?? 0 },
  ];

  for (const entry of metrics) {
    for (const percent of getCrossedThresholds(entry.previous, entry.next, thresholds)) {
      await sendThresholdAlert({
        metric: entry.metric,
        thresholdPercent: percent,
        value: entry.value,
        snapshotId,
        settings,
      });
    }
  }
  await db.update(r2StorageSettingsTable).set({
    activeStoragePhase: nextStoragePhase,
    activeClassAPhase: nextClassAPhase,
    activeClassBPhase: nextClassBPhase,
  }).where(eq(r2StorageSettingsTable.id, "default"));
}

async function syncWithLock(): Promise<{ success: boolean; error?: string }> {
  const client = await pool.connect();
  let locked = false;
  const run = await db.insert(r2StorageMonitorRunsTable).values({ status: "running" }).returning();
  const runId = run[0]?.id;
  try {
    const lockResult = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [R2_MONITOR_LOCK],
    );
    locked = lockResult.rows[0]?.locked === true;
    if (!locked) {
      if (runId) await db.delete(r2StorageMonitorRunsTable).where(eq(r2StorageMonitorRunsTable.id, runId));
      return { success: false, error: "another_monitor_run_is_active" };
    }

    const settings = await ensureSettings();
    const accountId = process.env.R2_ACCOUNT_ID?.trim();
    const bucketName = process.env.R2_BUCKET_NAME?.trim();
    const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
    if (!accountId || !bucketName || !token) {
      throw new Error("Cloudflare R2 analytics credentials are not configured.");
    }

    const now = new Date();
    const periodStart = firstDayOfCurrentMonth(now);
    const metrics = await fetchAnalyticsWithRetry(accountId, bucketName, token, periodStart, now);
    const storageRows = metrics.points.map((point, index) => ({
      bucketName,
      sampledAt: point.datetime,
      storedBytes: point.payloadSize + point.metadataSize,
      metadataBytes: point.metadataSize,
      objectCount: point.objectCount,
      pendingMultipartUploads: point.uploadCount,
      classAOperations: index === metrics.points.length - 1 ? metrics.classAOperations : null,
      classBOperations: index === metrics.points.length - 1 ? metrics.classBOperations : null,
      bytesUploaded: index === metrics.points.length - 1 ? metrics.bytesUploaded : null,
      bytesDownloaded: index === metrics.points.length - 1 ? metrics.bytesDownloaded : null,
      operationWindowStart: index === metrics.points.length - 1 ? metrics.operationWindowStart : null,
      operationWindowEnd: index === metrics.points.length - 1 ? metrics.operationWindowEnd : null,
    }));
    for (const row of storageRows) {
      await db.insert(r2StorageSnapshotsTable).values(row).onConflictDoUpdate({
        target: [r2StorageSnapshotsTable.bucketName, r2StorageSnapshotsTable.sampledAt],
        set: {
          storedBytes: row.storedBytes,
          metadataBytes: row.metadataBytes,
          objectCount: row.objectCount,
          pendingMultipartUploads: row.pendingMultipartUploads,
          ...(row.classAOperations === null ? {} : { classAOperations: row.classAOperations }),
          ...(row.classBOperations === null ? {} : { classBOperations: row.classBOperations }),
          ...(row.bytesUploaded === null ? {} : { bytesUploaded: row.bytesUploaded }),
          ...(row.bytesDownloaded === null ? {} : { bytesDownloaded: row.bytesDownloaded }),
          ...(row.operationWindowStart === null ? {} : { operationWindowStart: row.operationWindowStart }),
          ...(row.operationWindowEnd === null ? {} : { operationWindowEnd: row.operationWindowEnd }),
        },
      });
    }
    const latest = metrics.points.at(-1);
    if (!latest) throw new Error("Cloudflare returned no storage sample.");
    const [snapshot] = await db.select({ id: r2StorageSnapshotsTable.id })
      .from(r2StorageSnapshotsTable)
      .where(and(eq(r2StorageSnapshotsTable.bucketName, bucketName), eq(r2StorageSnapshotsTable.sampledAt, latest.datetime)))
      .limit(1);
    if (!snapshot) throw new Error("Could not persist the Cloudflare storage sample.");
    await updateAlertPhases(
      snapshot.id,
      settings,
      latest.payloadSize + latest.metadataSize,
      metrics.classAOperations,
      metrics.classBOperations,
    );
    await db.update(r2StorageUploadReservationsTable)
      .set({ releasedAt: new Date() })
      .where(and(
        isNull(r2StorageUploadReservationsTable.releasedAt),
        lte(r2StorageUploadReservationsTable.createdAt, latest.datetime),
      ));
    await db.delete(r2StorageSnapshotsTable)
      .where(lte(r2StorageSnapshotsTable.sampledAt, new Date(Date.now() - 90 * 24 * 60 * 60_000)));
    if (runId) {
      await db.update(r2StorageMonitorRunsTable)
        .set({ status: "success", completedAt: new Date(), snapshotId: snapshot.id })
        .where(eq(r2StorageMonitorRunsTable.id, runId));
    }
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cloudflare metrics could not be loaded.";
    const failureCode = message.includes("not configured")
      ? "configuration_missing"
      : message.includes("authentication_failed")
        ? "authentication_failed"
      : message.includes("rate_limited")
        ? "rate_limited"
        : "metrics_unavailable";
    if (runId) {
      await db.update(r2StorageMonitorRunsTable)
        .set({ status: "failed", completedAt: new Date(), failureCode })
        .where(eq(r2StorageMonitorRunsTable.id, runId));
    }
    logger.error({ err: error, failureCode }, "R2 storage monitor sync failed");
    return { success: false, error: failureCode };
  } finally {
    if (locked) {
      await client.query("SELECT pg_advisory_unlock($1)", [R2_MONITOR_LOCK]).catch(() => undefined);
    }
    client.release();
  }
}

export async function runR2StorageMonitor(): Promise<{ success: boolean; error?: string }> {
  return syncWithLock();
}

export function startR2StorageMonitoring(): () => void {
  let running = false;
  const tick = async (force = false) => {
    if (running) return;
    running = true;
    try {
      const [settings] = await db.select().from(r2StorageSettingsTable)
        .where(eq(r2StorageSettingsTable.id, "default")).limit(1);
      const [lastRun] = await db.select({
        completedAt: r2StorageMonitorRunsTable.completedAt,
        status: r2StorageMonitorRunsTable.status,
        failureCode: r2StorageMonitorRunsTable.failureCode,
      })
        .from(r2StorageMonitorRunsTable)
        .orderBy(desc(r2StorageMonitorRunsTable.startedAt))
        .limit(1);
      const intervalMs = (settings?.monitoringFrequencyMinutes ?? 15) * 60_000;
      const lastAt = lastRun?.completedAt?.getTime() ?? 0;
      const failureBackoffMs = Math.max(intervalMs, 5 * 60_000);
      const requiredWaitMs = lastRun?.status === "failed" ? failureBackoffMs : intervalMs;
      const awaitingCredentials = lastRun?.status === "failed" &&
        ["authentication_failed", "configuration_missing"].includes(lastRun.failureCode ?? "");
      if (force || !lastAt || (!awaitingCredentials && Date.now() - lastAt >= requiredWaitMs)) {
        await runR2StorageMonitor();
      }
    } catch (error) {
      logger.error({ err: error }, "R2 storage monitoring scheduler tick failed");
    } finally {
      running = false;
    }
  };
  const initial = setTimeout(() => { void tick(true); }, 0);
  const timer = setInterval(() => { void tick(); }, 60_000);
  initial.unref();
  timer.unref();
  return () => {
    clearTimeout(initial);
    clearInterval(timer);
  };
}

export async function getUploadProtection(): Promise<UploadProtectionDecision> {
  try {
    const settings = await ensureSettings();
    const [latest] = await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, process.env.R2_BUCKET_NAME?.trim() ?? ""))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt))
      .limit(1);
    const [lastRun] = await db.select().from(r2StorageMonitorRunsTable)
      .orderBy(desc(r2StorageMonitorRunsTable.startedAt))
      .limit(1);
    let status: "healthy" | "failed" | "unconfigured" | "stale" = "unconfigured";
    if (lastRun?.status === "failed") status = "failed";
    else if (latest && lastRun?.status === "success") {
      status = Date.now() - latest.sampledAt.getTime() > Math.max(settings.monitoringFrequencyMinutes * 2.5 * 60_000, 30 * 60_000)
        ? "stale"
        : "healthy";
    }
    return getUploadProtectionDecision({
      monitorStatus: status,
      sampledAt: latest?.sampledAt ?? null,
      now: new Date(),
      monitorFrequencyMinutes: settings.monitoringFrequencyMinutes,
      automaticProtectionEnabled: settings.automaticProtectionEnabled,
      manualUploadsPaused: settings.manualUploadsPaused,
      paidUsageApproved: settings.paidUsageApproved,
      currentBytes: latest?.storedBytes ?? null,
      allowanceGbMonth: settings.allowanceGbMonth,
      thresholds: settings,
    });
  } catch (error) {
    logger.error({ err: error }, "Could not verify R2 upload protection state");
    return {
      uploadsBlocked: true,
      mode: "monitoring_unavailable",
      reason: "Storage monitoring could not be verified, so uploads are paused for safety.",
    };
  }
}

export async function reserveR2Upload(input: {
  objectPath: string;
  ownerUserId: string;
  size: number;
}): Promise<{ allowed: true } | { allowed: false; message: string }> {
  const client = await pool.connect();
  let locked = false;
  try {
    const lockResult = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [R2_MONITOR_LOCK + 1],
    );
    locked = lockResult.rows[0]?.locked === true;
    if (!locked) return { allowed: false, message: "Another upload reservation is being processed. Try again." };
    const protection = await getUploadProtection();
    if (protection.uploadsBlocked) {
      return {
        allowed: false,
        message: protection.reason ?? "Uploads are temporarily unavailable due to storage capacity limits. Please try again later.",
      };
    }
    const [settings] = await db.select().from(r2StorageSettingsTable)
      .where(eq(r2StorageSettingsTable.id, "default")).limit(1);
    await db.delete(r2StorageUploadReservationsTable)
      .where(lte(r2StorageUploadReservationsTable.expiresAt, new Date()));
    const [latest] = await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, process.env.R2_BUCKET_NAME?.trim() ?? ""))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(1);
    const reservations = await db.select({ size: r2StorageUploadReservationsTable.reservedBytes })
      .from(r2StorageUploadReservationsTable)
      .where(and(
        isNull(r2StorageUploadReservationsTable.releasedAt),
        gte(r2StorageUploadReservationsTable.expiresAt, new Date()),
      ));
    const reservedBytes = reservations.reduce((total, row) => total + row.size, 0);
    const limitBytes = (settings?.allowanceGbMonth ?? 10) * GIGABYTE
      * (settings?.blockPercent ?? 95) / 100;
    if (settings?.automaticProtectionEnabled && !settings.paidUsageApproved
      && (!latest || latest.storedBytes + reservedBytes + input.size >= limitBytes)) {
      return {
        allowed: false,
        message: "This upload may exceed the safe storage limit. Please try again later.",
      };
    }
    await db.insert(r2StorageUploadReservationsTable).values({
      objectPath: input.objectPath,
      ownerUserId: input.ownerUserId,
      reservedBytes: input.size,
      expiresAt: new Date(Date.now() + 2 * 60 * 60_000),
    });
    return { allowed: true };
  } catch (error) {
    logger.error({ err: error }, "Could not reserve storage for a new upload");
    return {
      allowed: false,
      message: "Storage capacity could not be verified. Uploads are paused for safety.",
    };
  } finally {
    if (locked) await client.query("SELECT pg_advisory_unlock($1)", [R2_MONITOR_LOCK + 1]).catch(() => undefined);
    client.release();
  }
}

export async function releaseR2UploadReservation(objectPath: string): Promise<void> {
  await db.update(r2StorageUploadReservationsTable)
    .set({ releasedAt: new Date() })
    .where(and(
      eq(r2StorageUploadReservationsTable.objectPath, objectPath),
      isNull(r2StorageUploadReservationsTable.releasedAt),
    ));
}

export async function canResumeUploadsSafely(): Promise<{ allowed: boolean; reason: string | null }> {
  const settings = await ensureSettings();
  const [latest] = await db.select().from(r2StorageSnapshotsTable)
    .where(eq(r2StorageSnapshotsTable.bucketName, process.env.R2_BUCKET_NAME?.trim() ?? ""))
    .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(1);
  const [lastRun] = await db.select().from(r2StorageMonitorRunsTable)
    .orderBy(desc(r2StorageMonitorRunsTable.startedAt)).limit(1);
  const history = await db.select().from(r2StorageSnapshotsTable)
    .where(eq(r2StorageSnapshotsTable.bucketName, process.env.R2_BUCKET_NAME?.trim() ?? ""))
    .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(3000);
  const status = lastRun?.status === "success" && latest
    ? (Date.now() - latest.sampledAt.getTime() <= Math.max(settings.monitoringFrequencyMinutes * 2.5 * 60_000, 30 * 60_000) ? "healthy" : "stale")
    : lastRun?.status === "failed" ? "failed" : "unconfigured";
  return canResumeSafely({
    monitorStatus: status,
    sampledAt: latest?.sampledAt ?? null,
    now: new Date(),
    monitorFrequencyMinutes: settings.monitoringFrequencyMinutes,
    currentBytes: latest?.storedBytes ?? null,
    projectedGbMonthEstimate: estimateProjectedGbMonth(
      estimateObservedGbMonth(history),
      latest?.storedBytes ?? null,
    ),
    allowanceGbMonth: settings.allowanceGbMonth,
    automaticProtectionEnabled: true,
    blockPercent: settings.blockPercent,
  });
}

export async function storageSnapshotForAdmin() {
  const settings = await ensureSettings();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || null;
  const [latest] = bucketName
    ? await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, bucketName))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(1)
    : [];
  const [successRun] = await db.select().from(r2StorageMonitorRunsTable)
    .where(eq(r2StorageMonitorRunsTable.status, "success"))
    .orderBy(desc(r2StorageMonitorRunsTable.completedAt)).limit(1);
  const [failedRun] = await db.select().from(r2StorageMonitorRunsTable)
    .where(eq(r2StorageMonitorRunsTable.status, "failed"))
    .orderBy(desc(r2StorageMonitorRunsTable.completedAt)).limit(1);
  const history = bucketName
    ? await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, bucketName))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(3000)
    : [];
  const alerts = await db.select().from(r2StorageAlertsTable)
    .orderBy(desc(r2StorageAlertsTable.createdAt)).limit(50);
  const protectionEvents = await db.select().from(r2StorageProtectionEventsTable)
    .orderBy(desc(r2StorageProtectionEventsTable.createdAt)).limit(50);
  const [lastRun] = await db.select().from(r2StorageMonitorRunsTable)
    .orderBy(desc(r2StorageMonitorRunsTable.startedAt)).limit(1);
  const monitorAge = latest ? Date.now() - latest.sampledAt.getTime() : Number.POSITIVE_INFINITY;
  let monitorStatus: "healthy" | "failed" | "unconfigured" | "stale" = "unconfigured";
  const maxMonitorAge = Math.max(settings.monitoringFrequencyMinutes * 2.5 * 60_000, 30 * 60_000);
  if (!process.env.CLOUDFLARE_API_TOKEN?.trim() || !process.env.R2_ACCOUNT_ID?.trim() || !bucketName) {
    monitorStatus = "unconfigured";
  } else if (lastRun?.status === "failed") {
    monitorStatus = "failed";
  } else if (latest && lastRun?.status === "success" && monitorAge <= maxMonitorAge) {
    monitorStatus = "healthy";
  } else if (latest) {
    monitorStatus = "stale";
  }

  const protection = await getUploadProtection();
  return {
    configured: Boolean(process.env.R2_ACCESS_KEY_ID?.trim() && process.env.R2_SECRET_ACCESS_KEY?.trim() && bucketName),
    bucketName,
    cloudflareApiConfigured: Boolean(process.env.CLOUDFLARE_API_TOKEN?.trim()),
    emailConfigured: isResendConfigured()
      && Boolean(process.env.AUTH_EMAIL_FROM?.trim())
      && Boolean(settings.notificationEmail || getConfiguredAdminEmails().length),
    monitorStatus,
    lastSuccessfulSyncAt: successRun?.completedAt?.toISOString() ?? null,
    lastFailureAt: failedRun?.completedAt?.toISOString() ?? null,
    lastFailureMessage: failedRun?.failureCode === "configuration_missing"
      ? "Add the Cloudflare Account Analytics API token to enable live monitoring."
      : failedRun
        ? "Cloudflare metrics could not be synchronized. Uploads remain paused until monitoring recovers."
        : null,
    currentBytes: latest?.storedBytes ?? null,
    currentMetadataBytes: latest?.metadataBytes ?? null,
    objectCount: latest?.objectCount ?? null,
    pendingMultipartUploads: latest?.pendingMultipartUploads ?? null,
    currentStoragePercent: latest ? latest.storedBytes / (settings.allowanceGbMonth * GIGABYTE) * 100 : null,
    allowanceGbMonth: settings.allowanceGbMonth,
    observedGbMonthEstimate: estimateObservedGbMonth(history),
    projectedGbMonthEstimate: estimateProjectedGbMonth(
      estimateObservedGbMonth(history),
      latest?.storedBytes ?? null,
    ),
    classAOperations: latest?.classAOperations ?? null,
    classBOperations: latest?.classBOperations ?? null,
    bytesUploaded: latest?.bytesUploaded ?? null,
    bytesDownloaded: latest?.bytesDownloaded ?? null,
    operationWindowStart: latest?.operationWindowStart?.toISOString() ?? null,
    operationWindowEnd: latest?.operationWindowEnd?.toISOString() ?? null,
    history: history.reverse().map((point) => ({
      sampledAt: point.sampledAt.toISOString(),
      storedBytes: point.storedBytes,
      objectCount: point.objectCount,
      classAOperations: point.classAOperations,
      classBOperations: point.classBOperations,
    })),
    alerts: alerts.map((alert) => ({
      id: alert.id,
      metric: alert.metric as "storage" | "class_a" | "class_b",
      thresholdPercent: alert.thresholdPercent,
      observedValue: alert.observedValue,
      emailStatus: alert.emailStatus as "pending" | "sent" | "failed" | "disabled",
      createdAt: alert.createdAt.toISOString(),
      sentAt: alert.sentAt?.toISOString() ?? null,
    })),
    protectionEvents: protectionEvents.map((event) => ({
      id: event.id,
      actorUserId: event.actorUserId,
      action: event.action,
      mode: event.mode as "safe" | "paid" | null,
      reason: event.reason,
      paidUsageApproved: event.paidUsageApproved,
      usageBytesAtAction: event.usageBytesAtAction,
      createdAt: event.createdAt.toISOString(),
    })),
    settings: {
      warningPercent: settings.warningPercent,
      criticalPercent: settings.criticalPercent,
      blockPercent: settings.blockPercent,
      fullPercent: settings.fullPercent,
      allowanceGbMonth: settings.allowanceGbMonth,
      notificationEmail: settings.notificationEmail,
      monitoringFrequencyMinutes: settings.monitoringFrequencyMinutes,
      automaticProtectionEnabled: settings.automaticProtectionEnabled,
      manualUploadsPaused: settings.manualUploadsPaused,
      paidUsageApproved: settings.paidUsageApproved,
      paidUsageReason: settings.paidUsageReason,
      paidUsageApprovedAt: settings.paidUsageApprovedAt?.toISOString() ?? null,
    },
    protection: {
      uploadsBlocked: protection.uploadsBlocked,
      mode: protection.mode,
      reason: protection.reason,
    },
  };
}

function estimateObservedGbMonth(
  snapshots: Array<typeof r2StorageSnapshotsTable.$inferSelect>,
): number | null {
  const monthStart = firstDayOfCurrentMonth(new Date()).getTime();
  const dailyPeaks = new Map<string, number>();
  for (const snapshot of snapshots) {
    if (snapshot.sampledAt.getTime() < monthStart) continue;
    const dateKey = snapshot.sampledAt.toISOString().slice(0, 10);
    dailyPeaks.set(dateKey, Math.max(dailyPeaks.get(dateKey) ?? 0, snapshot.storedBytes));
  }
  if (!dailyPeaks.size) return null;
  const sum = [...dailyPeaks.values()].reduce((total, bytes) => total + bytes, 0);
  return Math.round((sum / dailyPeaks.size / GIGABYTE) * 1000) / 1000;
}

function estimateProjectedGbMonth(
  observedGbMonthEstimate: number | null,
  currentBytes: number | null,
): number | null {
  if (observedGbMonthEstimate === null || currentBytes === null) return null;
  const currentStorageGb = currentBytes / GIGABYTE;
  // Conservative level-held estimate: assume today's volume remains for the billing month.
  return Math.round(Math.max(observedGbMonthEstimate, currentStorageGb) * 1000) / 1000;
}
