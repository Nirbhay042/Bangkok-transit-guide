import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  db,
  pool,
  adminAuditEventsTable,
  siteAnalyticsSessionsTable,
  siteContentItemsTable,
  siteSettingsTable,
  validateDatabaseConnection,
} from "@workspace/db";
import { ListAdminIntelligenceAutomationsResponse } from "@workspace/api-zod";
import type { AdminAutomation, AdminAutomationList, AdminAutomationRun } from "@workspace/api-zod";
import { isAutomationDue } from "./lib/adminAutomationPolicy";
import { logger } from "./lib/logger";
import { captureSecuritySnapshot } from "./routes/adminPhase3";

const AUTOMATION_SETTINGS_KEY = "admin_intelligence_automations";
const WORKER_AUDIT_ACTOR = "system:admin-automation-worker";
const MAX_RUNS = 50;
const EMPTY_STORE: AdminAutomationList = {
  automations: [],
  recentRuns: [],
  schedulingNote: "Automatic execution is available through the scheduled worker.",
};

function parseStore(value: Record<string, unknown> | undefined): AdminAutomationList {
  if (!value) return EMPTY_STORE;
  const parsed = ListAdminIntelligenceAutomationsResponse.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_STORE;
}

async function readStore(): Promise<AdminAutomationList> {
  const [row] = await db.select({ value: siteSettingsTable.value })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY))
    .limit(1);
  return parseStore(row?.value);
}

async function executeScheduledTask(taskType: AdminAutomation["taskType"]): Promise<string> {
  if (taskType === "health_snapshot") {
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
    const security = await captureSecuritySnapshot(WORKER_AUDIT_ACTOR);
    const activeAlerts = security.alerts.filter((alert) => alert.state === "active").length;
    return `Scheduled health snapshot completed: database queries succeeded; ${sessionSummary?.sessions24h ?? 0} opted-in sessions in the last 24 hours; ${publishedCount?.published ?? 0} published content pages; ${activeAlerts} active aggregate alerts were checked.`;
  }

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

function appendRun(
  store: AdminAutomationList,
  automation: AdminAutomation,
  status: AdminAutomationRun["status"],
  summary: string,
  startedAt: Date,
  finishedAt: Date,
): AdminAutomationList {
  const run: AdminAutomationRun = {
    id: randomUUID(),
    automationId: automation.id,
    taskType: automation.taskType,
    status,
    startedAt,
    finishedAt,
    summary: summary.slice(0, 500),
  };
  return {
    ...store,
    automations: store.automations.map((item) => item.id === automation.id
      ? { ...item, lastRunAt: finishedAt }
      : item),
    recentRuns: [run, ...store.recentRuns].slice(0, MAX_RUNS),
  };
}

async function persistRun(
  automation: AdminAutomation,
  status: AdminAutomationRun["status"],
  summary: string,
  startedAt: Date,
  finishedAt: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ value: siteSettingsTable.value })
      .from(siteSettingsTable)
      .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY))
      .for("update")
      .limit(1);
    const current = parseStore(row?.value);
    const currentSchedule = current.automations.find((item) => item.id === automation.id);
    if (!row || !currentSchedule || !isAutomationDue(currentSchedule, startedAt)) return false;

    const next = ListAdminIntelligenceAutomationsResponse.parse(
      appendRun(current, automation, status, summary, startedAt, finishedAt),
    );
    await tx.update(siteSettingsTable)
      .set({
        value: next as unknown as Record<string, unknown>,
        updatedBy: WORKER_AUDIT_ACTOR,
        updatedAt: finishedAt,
      })
      .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY));
    await tx.insert(adminAuditEventsTable).values({
      actorUserId: WORKER_AUDIT_ACTOR,
      action: `intelligence.automation.scheduled_run.${status}`,
    });
    return true;
  });
}

async function runDueAutomations(): Promise<number> {
  const now = new Date();
  const store = await readStore();
  const due = store.automations.filter((automation) =>
    isAutomationDue(automation, now));
  let completed = 0;

  if (!due.some((automation) => automation.taskType === "health_snapshot")) {
    try {
      const security = await captureSecuritySnapshot(WORKER_AUDIT_ACTOR);
      logger.info({
        activeAlerts: security.alerts.filter((alert) => alert.state === "active").length,
      }, "Scheduled aggregate security snapshot completed");
    } catch (error) {
      logger.error({ err: error }, "Scheduled aggregate security snapshot failed");
    }
  }

  for (const automation of due) {
    const startedAt = new Date();
    let status: AdminAutomationRun["status"] = "success";
    let summary: string;
    try {
      summary = await executeScheduledTask(automation.taskType);
    } catch (error) {
      status = "failed";
      logger.error({ err: error, automationId: automation.id, taskType: automation.taskType }, "Scheduled admin automation failed");
      summary = "The scheduled task failed. Review the server logs for its request-time error.";
    }
    if (await persistRun(automation, status, summary, startedAt, new Date())) {
      completed += 1;
    }
  }
  return completed;
}

async function main(): Promise<void> {
  const database = await validateDatabaseConnection();
  logger.info({ environment: database.environment }, "Scheduled automation worker validated its database");

  const lockClient = await pool.connect();
  let lockAcquired = false;
  try {
    const lock = await lockClient.query<{ acquired: boolean }>(`
      SELECT pg_try_advisory_lock(
        hashtext(current_database()),
        hashtext('bangkok-transit-guide-admin-automation-worker')
      ) AS acquired
    `);
    lockAcquired = Boolean(lock.rows[0]?.acquired);
    if (!lockAcquired) {
      logger.info("Another scheduled automation worker is already running; this run is skipped.");
      return;
    }
    const completed = await runDueAutomations();
    logger.info({ completed }, "Scheduled admin automation worker finished");
  } finally {
    if (lockAcquired) {
      await lockClient.query(`
        SELECT pg_advisory_unlock(
          hashtext(current_database()),
          hashtext('bangkok-transit-guide-admin-automation-worker')
        )
      `).catch((error: unknown) => {
        logger.error({ err: error }, "Scheduled automation lock could not be released cleanly");
      });
    }
    lockClient.release();
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  logger.fatal({ err: error }, "Scheduled admin automation worker could not start");
  void pool.end().finally(() => process.exit(1));
});
