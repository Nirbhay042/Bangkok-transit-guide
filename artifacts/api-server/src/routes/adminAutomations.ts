import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateAdminIntelligenceAutomationBody,
  CreateAdminIntelligenceAutomationResponse,
  DeleteAdminIntelligenceAutomationParams,
  DeleteAdminIntelligenceAutomationResponse,
  ListAdminIntelligenceAutomationsResponse,
  RunAdminIntelligenceAutomationParams,
  RunAdminIntelligenceAutomationResponse,
  UpdateAdminIntelligenceAutomationBody,
  UpdateAdminIntelligenceAutomationParams,
  UpdateAdminIntelligenceAutomationResponse,
} from "@workspace/api-zod";
import type { AdminAutomation, AdminAutomationList, AdminAutomationRun } from "@workspace/api-zod";
import {
  db,
  adminAuditEventsTable,
  siteContentItemsTable,
  siteAnalyticsSessionsTable,
  siteSettingsTable,
} from "@workspace/db";
import { takeRateLimit } from "../lib/authSecurity";
import { calculateAutomationNextDueAt, isValidAutomationId } from "../lib/adminAutomationPolicy";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { isAllowedOrigin } from "../lib/originPolicy";
import { captureSecuritySnapshot } from "./adminPhase3";

const router: IRouter = Router();
const AUTOMATION_SETTINGS_KEY = "admin_intelligence_automations";
const MAX_AUTOMATIONS = 20;
const MAX_RUNS = 50;
const SCHEDULING_NOTE = "Schedules run only when the separate worker is invoked. Health snapshots also evaluate durable alerts and may email admins in production when a new alert is detected.";
const EMPTY_STORE: AdminAutomationList = {
  automations: [],
  recentRuns: [],
  schedulingNote: SCHEDULING_NOTE,
};

class AutomationLimitError extends Error {}

function sameOrigin(
  req: import("express").Request,
  res: import("express").Response,
  next: import("express").NextFunction,
): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function parseStore(value: Record<string, unknown> | undefined): AdminAutomationList {
  if (!value) return EMPTY_STORE;
  const parsed = ListAdminIntelligenceAutomationsResponse.safeParse(value);
  return parsed.success
    ? { ...parsed.data, schedulingNote: SCHEDULING_NOTE }
    : EMPTY_STORE;
}

async function readStore(): Promise<AdminAutomationList> {
  const [row] = await db.select({ value: siteSettingsTable.value })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY))
    .limit(1);
  return parseStore(row?.value);
}

async function updateStore(
  actorUserId: string,
  change: (store: AdminAutomationList) => AdminAutomationList,
  auditAction: string,
): Promise<AdminAutomationList> {
  await db.insert(siteSettingsTable).values({
    key: AUTOMATION_SETTINGS_KEY,
    value: EMPTY_STORE as unknown as Record<string, unknown>,
    updatedBy: actorUserId,
  }).onConflictDoNothing();

  return db.transaction(async (tx) => {
    const [row] = await tx.select({ value: siteSettingsTable.value })
      .from(siteSettingsTable)
      .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY))
      .for("update")
      .limit(1);
    const current = parseStore(row?.value);
    const next = change(current);
    const validated = ListAdminIntelligenceAutomationsResponse.parse({
      ...next,
      schedulingNote: SCHEDULING_NOTE,
    });
    await tx.update(siteSettingsTable)
      .set({
        value: validated as unknown as Record<string, unknown>,
        updatedBy: actorUserId,
        updatedAt: new Date(),
      })
      .where(eq(siteSettingsTable.key, AUTOMATION_SETTINGS_KEY));
    await tx.insert(adminAuditEventsTable).values({
      actorUserId,
      action: auditAction,
    });
    return validated;
  });
}

function nextDueAt(automation: AdminAutomation): Date | null {
  return calculateAutomationNextDueAt(automation);
}

async function executeScheduledTask(taskType: AdminAutomation["taskType"]): Promise<string> {
  if (taskType === "health_snapshot") {
    const [sessionSummary] = await db.select({
      sessions24h: sql<number>`count(*)::int`,
    }).from(siteAnalyticsSessionsTable)
      .where(sql`${siteAnalyticsSessionsTable.startedAt} >= now() - interval '24 hours'`);
    const [publishedCount] = await db.select({
      published: sql<number>`count(*)::int`,
    }).from(siteContentItemsTable)
      .where(and(
        eq(siteContentItemsTable.status, "published"),
        isNull(siteContentItemsTable.deletedAt),
      ));
    const security = await captureSecuritySnapshot("system:admin-automation-manual-run");
    const activeAlerts = security.alerts.filter((alert) => alert.state === "active").length;
    return `Health snapshot completed: database queries succeeded; ${sessionSummary?.sessions24h ?? 0} opted-in sessions in the last 24 hours; ${publishedCount?.published ?? 0} published content pages; ${activeAlerts} active aggregate alerts checked.`;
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
  return `SEO metadata audit checked ${items.length} published CMS pages (maximum 500): ${missingTitle} missing SEO title, ${missingDescription} missing meta description, ${imagesMissingAlt} images missing alt text, ${missingCanonical} missing canonical URL. No content was changed.`;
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
      ? { ...item, lastRunAt: finishedAt, nextDueAt: nextDueAt({ ...item, lastRunAt: finishedAt }) }
      : item),
    recentRuns: [run, ...store.recentRuns].slice(0, MAX_RUNS),
  };
}

router.get("/admin/intelligence/automations", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const store = await readStore();
    res.json(ListAdminIntelligenceAutomationsResponse.parse({
      ...store,
      automations: store.automations.map((automation) => ({
        ...automation,
        nextDueAt: nextDueAt(automation),
      })),
      schedulingNote: SCHEDULING_NOTE,
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin automation schedules could not be loaded");
    res.status(503).json({ error: "Automation schedules are temporarily unavailable." });
  }
});

router.post("/admin/intelligence/automations", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const parsed = CreateAdminIntelligenceAutomationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a valid name, read-only task, and frequency." });
    return;
  }
  try {
    const actorUserId = requireUserId(req);
    const now = new Date();
    const automation: AdminAutomation = {
      id: randomUUID(),
      name: parsed.data.name.trim(),
      taskType: parsed.data.taskType,
      frequency: parsed.data.frequency,
      enabled: false,
      createdAt: now,
      lastRunAt: null,
      nextDueAt: null,
    };
    const store = await updateStore(actorUserId, (current) => {
      if (current.automations.length >= MAX_AUTOMATIONS) throw new AutomationLimitError();
      return { ...current, automations: [...current.automations, automation] };
    }, "intelligence.automation.created");
    res.status(201).json(CreateAdminIntelligenceAutomationResponse.parse(store));
  } catch (error) {
    if (error instanceof AutomationLimitError) {
      res.status(409).json({ error: "The limit of 20 saved automations has been reached." });
      return;
    }
    req.log.error({ err: error }, "Admin automation could not be created");
    res.status(503).json({ error: "The automation could not be saved." });
  }
});

router.patch("/admin/intelligence/automations/:automationId", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = UpdateAdminIntelligenceAutomationParams.safeParse(req.params);
  const body = UpdateAdminIntelligenceAutomationBody.safeParse(req.body);
  if (!params.success || !body.success || Object.keys(body.data).length === 0
    || !isValidAutomationId(params.data.automationId)) {
    res.status(400).json({ error: "Provide a valid automation ID and at least one supported change." });
    return;
  }
  try {
    const actorUserId = requireUserId(req);
    const current = await readStore();
    if (!current.automations.some((item) => item.id === params.data.automationId)) {
      res.status(404).json({ error: "Automation not found." });
      return;
    }
    const store = await updateStore(actorUserId, (state) => ({
      ...state,
      automations: state.automations.map((item) => item.id === params.data.automationId
        ? { ...item, ...body.data, name: body.data.name?.trim() ?? item.name }
        : item),
    }), "intelligence.automation.updated");
    res.json(UpdateAdminIntelligenceAutomationResponse.parse({
      ...store,
      automations: store.automations.map((item) => ({ ...item, nextDueAt: nextDueAt(item) })),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin automation could not be updated");
    res.status(503).json({ error: "The automation could not be updated." });
  }
});

router.delete("/admin/intelligence/automations/:automationId", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = DeleteAdminIntelligenceAutomationParams.safeParse(req.params);
  if (!params.success || !isValidAutomationId(params.data.automationId)) {
    res.status(400).json({ error: "Provide a valid automation ID." });
    return;
  }
  try {
    const actorUserId = requireUserId(req);
    const current = await readStore();
    if (!current.automations.some((item) => item.id === params.data.automationId)) {
      res.status(404).json({ error: "Automation not found." });
      return;
    }
    const store = await updateStore(actorUserId, (state) => ({
      ...state,
      automations: state.automations.filter((item) => item.id !== params.data.automationId),
    }), "intelligence.automation.deleted");
    res.json(DeleteAdminIntelligenceAutomationResponse.parse(store));
  } catch (error) {
    req.log.error({ err: error }, "Admin automation could not be deleted");
    res.status(503).json({ error: "The automation could not be deleted." });
  }
});

router.post("/admin/intelligence/automations/:automationId/run", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = RunAdminIntelligenceAutomationParams.safeParse(req.params);
  if (!params.success || !isValidAutomationId(params.data.automationId)) {
    res.status(400).json({ error: "Provide a valid automation ID." });
    return;
  }
  const actorUserId = requireUserId(req);
  const rateLimit = await takeRateLimit("admin-intelligence-automation-run", actorUserId, 5, 60_000);
  if (!rateLimit.allowed) {
    res.status(429).json({ error: "Wait before running another admin automation." });
    return;
  }
  const startedAt = new Date();
  try {
    const current = await readStore();
    const automation = current.automations.find((item) => item.id === params.data.automationId);
    if (!automation) {
      res.status(404).json({ error: "Automation not found." });
      return;
    }
    let status: AdminAutomationRun["status"] = "success";
    let summary: string;
    try {
      summary = await executeScheduledTask(automation.taskType);
    } catch (error) {
      status = "failed";
      summary = error instanceof Error ? error.message : "The scheduled task failed.";
    }
    const finishedAt = new Date();
    const store = await updateStore(actorUserId, (state) => appendRun(
      state,
      automation,
      status,
      summary,
      startedAt,
      finishedAt,
    ), `intelligence.automation.run.${status}`);
    res.json(RunAdminIntelligenceAutomationResponse.parse({
      ...store,
      automations: store.automations.map((item) => ({ ...item, nextDueAt: nextDueAt(item) })),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin automation run could not be recorded");
    res.status(503).json({ error: "The automation run could not be completed or recorded." });
  }
});

export default router;
