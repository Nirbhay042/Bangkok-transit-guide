import { pool } from "@workspace/db";
import { logger } from "./logger";
import { runRetentionSweep } from "./retentionMaintenance";
import { getBangkokUsageDate, getMetroUsageRetentionCutoff } from "./metroQuotaSecurity";
import { ANALYTICS_RETENTION_DAYS } from "./siteAnalytics";

const RETRY_DELAY_MS = 5 * 60_000;

export async function runRetentionMaintenanceOnce() {
  const cutoff = new Date(Date.now() - ANALYTICS_RETENTION_DAYS * 86_400_000);
  const result = await runRetentionSweep(
    pool,
    cutoff,
    getMetroUsageRetentionCutoff(getBangkokUsageDate()),
  );
  if (result.ran) logger.info(result, "Retention maintenance sweep finished");
  return result;
}

/** Scheduled at startup, never called by a visitor or reporting handler. */
export function startRetentionMaintenance(): () => void {
  let running = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = (delayMs: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void tick();
    }, Math.max(0, delayMs));
    timer.unref();
  };
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    let nextDelayMs = RETRY_DELAY_MS;
    try {
      const result = await runRetentionMaintenanceOnce();
      if (result.complete && typeof result.nextRunAt === "number") {
        nextDelayMs = Math.max(0, result.nextRunAt - Date.now());
      }
    } catch (error) {
      // No completion checkpoint is written on failure; retry without polling every minute.
      logger.error({ err: error }, "Retention maintenance failed; retry scheduled");
    } finally {
      running = false;
      schedule(nextDelayMs);
    }
  };
  schedule(0);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
