import { eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  siteAnalyticsEventsTable,
  siteAnalyticsSessionsTable,
} from "@workspace/db";
import {
  ForgetSiteAnalyticsBody,
  ForgetSiteAnalyticsResponse,
  RecordSiteAnalyticsEventBody,
  RecordSiteAnalyticsEventResponse,
} from "@workspace/api-zod";
import { takeRateLimit } from "../lib/authSecurity";
import { hashAnalyticsId } from "../lib/siteAnalytics";
import { pruneExpiredAnalytics } from "../lib/siteAnalyticsRetention";

const router: IRouter = Router();
const MAX_SESSION_DURATION_SECONDS = 16 * 60 * 60;
const SESSION_EVENT_LIMIT = 180;
const SESSION_EVENT_WINDOW_MS = 60 * 60 * 1000;
const FORGET_LIMIT = 5;
const FORGET_WINDOW_MS = 60 * 60 * 1000;
const retentionCleanupTimer = setInterval(() => {
  void pruneExpiredAnalytics().catch((error) => {
    console.error("Anonymous analytics retention cleanup failed.", error);
  });
}, 6 * 60 * 60 * 1000);
retentionCleanupTimer.unref();

router.post("/analytics/events", async (req, res): Promise<void> => {
  const parsed = RecordSiteAnalyticsEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid analytics event." });
    return;
  }

  const event = parsed.data;
  const sessionHash = hashAnalyticsId(event.sessionId);
  const visitorHash = hashAnalyticsId(event.visitorId);
  const now = new Date();

  try {
    const limit = await takeRateLimit(
      "site-analytics-session",
      sessionHash,
      SESSION_EVENT_LIMIT,
      SESSION_EVENT_WINDOW_MS,
    );
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Analytics event limit reached." });
      return;
    }

    await pruneExpiredAnalytics();
    const pageKey = event.pageKey ?? "other";

    if (event.eventType === "session_start") {
      const [createdSession] = await db.insert(siteAnalyticsSessionsTable)
        .values({
          sessionHash,
          visitorHash,
          startedAt: now,
          lastSeenAt: now,
          durationSeconds: 0,
          landingPage: pageKey,
          currentPage: pageKey,
          deviceCategory: event.deviceCategory ?? "unknown",
          browserCategory: event.browserCategory ?? "other",
          sourceCategory: event.sourceCategory ?? "unknown",
        })
        .onConflictDoNothing()
        .returning({ sessionHash: siteAnalyticsSessionsTable.sessionHash });
      if (createdSession) {
        await db.insert(siteAnalyticsEventsTable).values({
          sessionHash,
          eventType: "session_start",
          pageKey,
        });
      }
    } else {
      await db.insert(siteAnalyticsSessionsTable)
        .values({
          sessionHash,
          visitorHash,
          startedAt: now,
          lastSeenAt: now,
          durationSeconds: 0,
          landingPage: pageKey,
          currentPage: pageKey,
          deviceCategory: event.deviceCategory ?? "unknown",
          browserCategory: event.browserCategory ?? "other",
          sourceCategory: event.sourceCategory ?? "unknown",
        })
        .onConflictDoUpdate({
          target: siteAnalyticsSessionsTable.sessionHash,
          set: {
            lastSeenAt: now,
            currentPage: pageKey,
          },
        });

      if (event.eventType === "page_view" || event.eventType === "feature_use") {
        await db.insert(siteAnalyticsEventsTable).values({
          sessionHash,
          eventType: event.eventType,
          pageKey: event.pageKey ?? null,
          featureKey: event.featureKey ?? null,
        });
      } else {
        const [session] = await db.select({
          startedAt: siteAnalyticsSessionsTable.startedAt,
          durationSeconds: siteAnalyticsSessionsTable.durationSeconds,
        })
          .from(siteAnalyticsSessionsTable)
          .where(eq(siteAnalyticsSessionsTable.sessionHash, sessionHash))
          .limit(1);

        if (session) {
          const elapsedSeconds = Math.max(
            0,
            Math.floor((now.getTime() - session.startedAt.getTime()) / 1000),
          );
          const reportedSeconds = Math.min(
            event.durationSeconds ?? session.durationSeconds,
            elapsedSeconds,
            MAX_SESSION_DURATION_SECONDS,
          );
          await db.update(siteAnalyticsSessionsTable)
            .set({
              lastSeenAt: now,
              currentPage: pageKey,
              durationSeconds: Math.max(session.durationSeconds, reportedSeconds),
              endedAt: event.eventType === "session_end" ? now : null,
            })
            .where(eq(siteAnalyticsSessionsTable.sessionHash, sessionHash));
        }
      }
    }

    res.status(202).json(RecordSiteAnalyticsEventResponse.parse({ accepted: true }));
  } catch (error) {
    req.log.error({ err: error }, "Anonymous site analytics event could not be stored");
    res.status(503).json({ error: "Analytics is temporarily unavailable." });
  }
});

router.post("/analytics/forget", async (req, res): Promise<void> => {
  const parsed = ForgetSiteAnalyticsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid analytics visitor identifier." });
    return;
  }

  const visitorHash = hashAnalyticsId(parsed.data.visitorId);
  try {
    const limit = await takeRateLimit(
      "site-analytics-forget",
      visitorHash,
      FORGET_LIMIT,
      FORGET_WINDOW_MS,
    );
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Please wait before changing analytics preferences again." });
      return;
    }

      await db.delete(siteAnalyticsSessionsTable)
        .where(eq(siteAnalyticsSessionsTable.visitorHash, visitorHash));

    res.json(ForgetSiteAnalyticsResponse.parse({ deleted: true }));
  } catch (error) {
    req.log.error({ err: error }, "Visitor analytics deletion failed");
    res.status(503).json({ error: "Analytics data could not be deleted right now." });
  }
});

export default router;
