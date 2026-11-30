import { pool } from "@workspace/db";
import { logger } from "./logger";
import { runRetentionSweep } from "./retentionMaintenance";
import { getBangkokUsageDate, getMetroUsageRetentionCutoff } from "./metroQuotaSecurity";
import { ANALYTICS_RETENTION_DAYS } from "./siteAnalytics";

/** Scheduled at startup, never called by a visitor or reporting handler. */
export function startRetentionMaintenance(): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const cutoff = new Date(Date.now() - ANALYTICS_RETENTION_DAYS * 86_400_000);
      const result = await runRetentionSweep(pool, cutoff, getMetroUsageRetentionCutoff(getBangkokUsageDate()));
      if (result.ran) logger.info(result, "Retention maintenance sweep finished");
    } catch (error) {
      // No completion checkpoint is written on failure; the next minute retries.
      logger.error({ err: error }, "Retention maintenance failed; retry scheduled");
    } finally {
      running = false;
    }
  };
  const initial = setTimeout(() => { void tick(); }, 0);
  const timer = setInterval(() => { void tick(); }, 60_000);
  initial.unref();
  timer.unref();
  return () => { clearTimeout(initial); clearInterval(timer); };
}
