import { loadAwsRuntimeSecrets } from "./lib/awsRuntimeSecrets";

type ScheduledTask =
  | "admin-automation"
  | "retention"
  | "r2-monitor"
  | "upload-cleanup";

type ScheduledEvent = {
  detail?: { task?: string };
  task?: string;
};

function parseTask(event: ScheduledEvent): ScheduledTask {
  const task = event.detail?.task ?? event.task;
  if (
    task === "admin-automation"
    || task === "retention"
    || task === "r2-monitor"
    || task === "upload-cleanup"
  ) {
    return task;
  }
  throw new Error("The scheduled AWS event does not name a supported task.");
}

export async function handler(event: ScheduledEvent): Promise<void> {
  await loadAwsRuntimeSecrets();
  const task = parseTask(event);
  const { pool } = await import("@workspace/db");
  try {
    if (task === "admin-automation") {
      const worker = await import("./adminAutomationWorker");
      await worker.runAdminAutomationWorker();
      return;
    }
    if (task === "retention") {
      const retention = await import("./lib/siteAnalyticsRetention");
      await retention.runRetentionMaintenanceOnce();
      return;
    }
    if (task === "r2-monitor") {
      const monitor = await import("./lib/r2StorageMonitoring");
      const result = await monitor.runR2StorageMonitor();
      if (!result.success) {
        throw new Error("The scheduled R2 storage monitor did not complete successfully.");
      }
      return;
    }
    const cleanup = await import("./lib/r2UploadCleanup");
    await cleanup.cleanupExpiredUploadChunks();
  } finally {
    await pool.end();
  }
}
