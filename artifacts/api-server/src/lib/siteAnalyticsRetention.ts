import { lt } from "drizzle-orm";
import { browserTelemetrySamplesTable, db, siteAnalyticsEventsTable, siteAnalyticsSessionsTable } from "@workspace/db";
import { ANALYTICS_RETENTION_DAYS } from "./siteAnalytics";

let nextCleanupAt = 0;

export async function pruneExpiredAnalytics(): Promise<void> {
  if (Date.now() < nextCleanupAt) return;
  nextCleanupAt = Date.now() + 6 * 60 * 60 * 1000;
  const cutoff = new Date(Date.now() - ANALYTICS_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  try {
    await db.delete(siteAnalyticsEventsTable)
      .where(lt(siteAnalyticsEventsTable.createdAt, cutoff));
    await db.delete(siteAnalyticsSessionsTable)
      .where(lt(siteAnalyticsSessionsTable.startedAt, cutoff));
    await db.delete(browserTelemetrySamplesTable)
      .where(lt(browserTelemetrySamplesTable.recordedAt, cutoff));
  } catch (error) {
    nextCleanupAt = 0;
    throw error;
  }
}
