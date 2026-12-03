import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  GetAdminStorageManagementResponse,
  PauseAdminStorageUploadsBody,
  ResumeAdminStorageUploadsBody,
  UpdateAdminStorageManagementSettingsBody,
} from "@workspace/api-zod";
import {
  db,
  r2StorageProtectionEventsTable,
  r2StorageSettingsTable,
  r2StorageSnapshotsTable,
} from "@workspace/db";
import { requireAdmin, requireAuth, requireUserId, getConfiguredAdminEmails } from "../middlewares/auth";
import { isAllowedOrigin } from "../lib/originPolicy";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import {
  canResumeUploadsSafely,
  runR2StorageMonitor,
  storageSnapshotForAdmin,
} from "../lib/r2StorageMonitoring";
import { validateStorageThresholds } from "../lib/r2StoragePolicy";

const router: IRouter = Router();

function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin))) || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

async function respondWithSnapshot(res: Response): Promise<void> {
  res.json(GetAdminStorageManagementResponse.parse(await storageSnapshotForAdmin()));
}

router.get("/admin/storage-management", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    await respondWithSnapshot(res);
  } catch (error) {
    req.log.error({ err: error }, "Admin R2 storage snapshot failed");
    res.status(503).json({ error: "Storage management data is temporarily unavailable." });
  }
});

router.post("/admin/storage-management", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  try {
    await runR2StorageMonitor();
    await respondWithSnapshot(res);
  } catch (error) {
    req.log.error({ err: error }, "Admin R2 storage sync request failed");
    res.status(503).json({ error: "Storage metrics could not be synchronized." });
  }
});

router.patch("/admin/storage-management/settings", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = UpdateAdminStorageManagementSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Storage settings are invalid." });
    return;
  }
  const userId = requireUserId(req);
  const [current] = await db.select().from(r2StorageSettingsTable)
    .where(eq(r2StorageSettingsTable.id, "default")).limit(1);
  const next = { ...current, ...parsed.data };
  if (!validateStorageThresholds(next)) {
    res.status(400).json({ error: "Thresholds must increase in order: warning, critical, pause, full." });
    return;
  }
  if (parsed.data.notificationEmail) {
    const isConfiguredAdmin = getConfiguredAdminEmails()
      .some((email) => email.toLowerCase() === parsed.data.notificationEmail?.toLowerCase());
    if (!isConfiguredAdmin) {
      res.status(400).json({ error: "Choose an email address from the configured administrator allowlist." });
      return;
    }
  }

  try {
    await db.insert(r2StorageSettingsTable).values({
      id: "default",
      warningPercent: next.warningPercent,
      criticalPercent: next.criticalPercent,
      blockPercent: next.blockPercent,
      fullPercent: next.fullPercent,
      allowanceGbMonth: next.allowanceGbMonth,
      notificationEmail: parsed.data.notificationEmail === undefined
        ? current?.notificationEmail ?? null
        : parsed.data.notificationEmail,
      monitoringFrequencyMinutes: next.monitoringFrequencyMinutes,
      automaticProtectionEnabled: next.automaticProtectionEnabled,
      updatedByUserId: userId,
    }).onConflictDoUpdate({
      target: r2StorageSettingsTable.id,
      set: {
        warningPercent: next.warningPercent,
        criticalPercent: next.criticalPercent,
        blockPercent: next.blockPercent,
        fullPercent: next.fullPercent,
        allowanceGbMonth: next.allowanceGbMonth,
        notificationEmail: parsed.data.notificationEmail === undefined
          ? current?.notificationEmail ?? null
          : parsed.data.notificationEmail,
        monitoringFrequencyMinutes: next.monitoringFrequencyMinutes,
        automaticProtectionEnabled: next.automaticProtectionEnabled,
        updatedByUserId: userId,
        updatedAt: new Date(),
      },
    });
    await writeAdminAuditEvent(userId, "storage.settings.updated");
    await respondWithSnapshot(res);
  } catch (error) {
    req.log.error({ err: error }, "Admin R2 storage settings update failed");
    res.status(503).json({ error: "Storage settings could not be saved." });
  }
});

router.post("/admin/storage-management/pause", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = PauseAdminStorageUploadsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Add a short reason for pausing uploads." });
    return;
  }
  const actorUserId = requireUserId(req);
  try {
    const [settings] = await db.select().from(r2StorageSettingsTable)
      .where(eq(r2StorageSettingsTable.id, "default")).limit(1);
    await db.insert(r2StorageSettingsTable).values({
      id: "default",
      manualUploadsPaused: true,
      paidUsageApproved: false,
      paidUsageReason: null,
      updatedByUserId: actorUserId,
    }).onConflictDoUpdate({
      target: r2StorageSettingsTable.id,
      set: {
        manualUploadsPaused: true,
        paidUsageApproved: false,
        paidUsageReason: null,
        paidUsageApprovedBy: null,
        paidUsageApprovedAt: null,
        updatedByUserId: actorUserId,
        updatedAt: new Date(),
      },
    });
    const [snapshot] = await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, process.env.R2_BUCKET_NAME?.trim() ?? ""))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(1);
    await db.insert(r2StorageProtectionEventsTable).values({
      actorUserId,
      action: "manual_pause",
      reason: parsed.data.reason.trim(),
      usageBytesAtAction: snapshot?.storedBytes ?? null,
      paidUsageApproved: false,
    });
    await writeAdminAuditEvent(actorUserId, "storage.uploads.paused", parsed.data.reason.trim());
    await respondWithSnapshot(res);
  } catch (error) {
    req.log.error({ err: error }, "Admin R2 upload pause failed");
    res.status(503).json({ error: "Uploads could not be paused." });
  }
});

router.post("/admin/storage-management/resume", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = ResumeAdminStorageUploadsBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.confirmation) {
    res.status(400).json({ error: "Confirm the upload-resume action before continuing." });
    return;
  }
  const actorUserId = requireUserId(req);
  try {
    await runR2StorageMonitor();
    const snapshot = await storageSnapshotForAdmin();
    if (snapshot.monitorStatus !== "healthy" || snapshot.currentBytes === null) {
      res.status(409).json({ error: "A recent successful Cloudflare metrics sync is required before resuming uploads." });
      return;
    }
    const [latest] = await db.select().from(r2StorageSnapshotsTable)
      .where(eq(r2StorageSnapshotsTable.bucketName, snapshot.bucketName ?? ""))
      .orderBy(desc(r2StorageSnapshotsTable.sampledAt)).limit(1);

    if (parsed.data.mode === "safe") {
      const safe = await canResumeUploadsSafely();
      if (!safe.allowed) {
        res.status(409).json({ error: safe.reason ?? "Current storage is above the safe resume limit." });
        return;
      }
    } else if (!parsed.data.reason || parsed.data.reason.trim().length < 8) {
      res.status(400).json({ error: "Explain why paid R2 usage is being approved (at least 8 characters)." });
      return;
    }

    await db.update(r2StorageSettingsTable).set({
      manualUploadsPaused: false,
      automaticProtectionEnabled: parsed.data.mode === "safe" ? true : undefined,
      paidUsageApproved: parsed.data.mode === "paid",
      paidUsageReason: parsed.data.mode === "paid" ? parsed.data.reason?.trim() ?? null : null,
      paidUsageApprovedBy: parsed.data.mode === "paid" ? actorUserId : null,
      paidUsageApprovedAt: parsed.data.mode === "paid" ? new Date() : null,
      updatedByUserId: actorUserId,
      updatedAt: new Date(),
    }).where(eq(r2StorageSettingsTable.id, "default"));
    await db.insert(r2StorageProtectionEventsTable).values({
      actorUserId,
      action: parsed.data.mode === "paid" ? "paid_usage_approved" : "safe_resume",
      mode: parsed.data.mode,
      reason: parsed.data.reason?.trim() ?? null,
      paidUsageApproved: parsed.data.mode === "paid",
      usageBytesAtAction: latest?.storedBytes ?? null,
    });
    await writeAdminAuditEvent(
      actorUserId,
      parsed.data.mode === "paid" ? "storage.uploads.paid_usage_approved" : "storage.uploads.resumed",
      parsed.data.reason?.trim(),
    );
    await respondWithSnapshot(res);
  } catch (error) {
    req.log.error({ err: error }, "Admin R2 upload resume failed");
    res.status(503).json({ error: "Uploads could not be resumed." });
  }
});

export default router;
