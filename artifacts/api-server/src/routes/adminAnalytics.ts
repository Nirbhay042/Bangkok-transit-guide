import { and, desc, gte, isNull, lt, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import {
  db,
  siteAnalyticsEventsTable,
  siteAnalyticsSessionsTable,
} from "@workspace/db";
import {
  GetAdminAnalyticsQueryParams,
  GetAdminAnalyticsResponse,
} from "@workspace/api-zod";
import { requireAdmin, requireAuth } from "../middlewares/auth";
import { getBangkokDateKey, getBangkokDayStart } from "../lib/siteAnalytics";
import { pruneExpiredAnalytics } from "../lib/siteAnalyticsRetention";
import { listFirebaseUsers, usesFirebaseAuth } from "../lib/firebaseAdminUsers";

const router: IRouter = Router();
const REGISTRATION_PAGE_SIZE = 500;
const MAX_REGISTRATION_PAGES = 50;
const BANGKOK_DAY_MS = 24 * 60 * 60 * 1000;

type SqlRow = Record<string, unknown>;

function numberValue(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asRows(result: { rows: unknown[] }): SqlRow[] {
  return result.rows.filter((row): row is SqlRow => typeof row === "object" && row !== null);
}

function parseBangkokDate(value: Date | string | undefined): Date | null {
  const key = value instanceof Date
    ? (Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10))
    : value ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const parsed = new Date(`${key}T00:00:00+07:00`);
  return Number.isNaN(parsed.getTime()) || getBangkokDateKey(parsed) !== key ? null : parsed;
}

async function countVisitorsSince(start: Date): Promise<number> {
  const [row] = await db.select({
    total: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
  })
    .from(siteAnalyticsSessionsTable)
    .where(gte(siteAnalyticsSessionsTable.startedAt, start));
  return numberValue(row?.total);
}

router.get("/admin/analytics", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const query = GetAdminAnalyticsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Choose today, 7, 30, 90 days, or a valid custom date range." });
    return;
  }

  const now = new Date();
  const todayStart = getBangkokDayStart(now);
  let days: number;
  let rangeStart: Date;
  let rangeEndExclusive: Date;
  if (query.data.range === "custom") {
    const customStart = parseBangkokDate(query.data.startDate);
    const customEnd = parseBangkokDate(query.data.endDate);
    if (!customStart || !customEnd || customEnd < customStart
      || getBangkokDateKey(customEnd) > getBangkokDateKey(now)) {
      res.status(400).json({ error: "Choose valid custom dates ending today or earlier." });
      return;
    }
    days = Math.floor((customEnd.getTime() - customStart.getTime()) / BANGKOK_DAY_MS) + 1;
    if (days > 90) {
      res.status(400).json({ error: "Custom analytics ranges are limited to 90 days." });
      return;
    }
    rangeStart = customStart;
    rangeEndExclusive = new Date(customEnd.getTime() + BANGKOK_DAY_MS);
  } else {
    days = query.data.range === "today" ? 1 : Number(query.data.range.slice(0, -1));
    rangeEndExclusive = new Date(todayStart.getTime() + BANGKOK_DAY_MS);
    rangeStart = new Date(rangeEndExclusive.getTime() - days * BANGKOK_DAY_MS);
  }
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const activeSince = new Date(now.getTime() - 5 * 60 * 1000);

  try {
    await pruneExpiredAnalytics();
    const firebaseUsers = usesFirebaseAuth() ? await listFirebaseUsers() : null;
    const firebaseRegistrationUsers = firebaseUsers?.filter((user) => {
      const createdAt = new Date(user.metadata.creationTime).getTime();
      return createdAt >= rangeStart.getTime() && createdAt < rangeEndExclusive.getTime();
    }) ?? null;
    const [
      [sessionSummary],
      pageViewsSummary,
      [activeSummary],
      registrationSummary,
      todayVisitors,
      weekVisitors,
      monthVisitors,
      returningResult,
      bounceResult,
      sessionDailyResult,
      eventDailyResult,
      pagePerformanceResult,
      topPagesResult,
      topFeaturesResult,
      sourcesResult,
      devicesResult,
      browsersResult,
      activePagesResult,
      recentEventsResult,
      userCount,
    ] = await Promise.all([
      db.select({
        sessions: sql<number>`count(*)::int`,
        visitors: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
        averageSessionSeconds: sql<number>`coalesce(round(avg(${siteAnalyticsSessionsTable.durationSeconds})::numeric, 1), 0)::float`,
      })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.startedAt, rangeStart),
          lt(siteAnalyticsSessionsTable.startedAt, rangeEndExclusive),
        )),
      db.select({ total: sql<number>`count(*)::int` })
        .from(siteAnalyticsEventsTable)
        .where(andEventTypeInRange("page_view", rangeStart, rangeEndExclusive)),
      db.select({ total: sql<number>`count(*)::int` })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.lastSeenAt, activeSince),
          isNull(siteAnalyticsSessionsTable.endedAt),
        )),
      firebaseRegistrationUsers
        ? Promise.resolve({
            totalCount: firebaseRegistrationUsers.length,
            data: firebaseRegistrationUsers.map((user) => ({
              id: user.uid,
              createdAt: new Date(user.metadata.creationTime).getTime(),
            })),
          })
        : clerkClient.users.getUserList({
            limit: REGISTRATION_PAGE_SIZE,
            offset: 0,
            createdAtAfter: rangeStart.getTime(),
            createdAtBefore: rangeEndExclusive.getTime() - 1,
            orderBy: "-created_at",
          }),
      countVisitorsSince(todayStart),
      countVisitorsSince(weekStart),
      countVisitorsSince(monthStart),
      db.execute(sql`
        SELECT count(*)::int AS total
        FROM (
          SELECT visitor_hash
          FROM site_analytics_sessions
           WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
          GROUP BY visitor_hash
          HAVING count(*) > 1
        ) AS returning_visitors
      `),
      db.execute(sql`
        SELECT coalesce(
          round(100.0 * count(*) FILTER (WHERE page_views <= 1) / nullif(count(*), 0), 1),
          0
        )::float AS rate
        FROM (
          SELECT s.session_hash, count(e.id) FILTER (WHERE e.event_type = 'page_view') AS page_views
          FROM site_analytics_sessions s
          LEFT JOIN site_analytics_events e
             ON e.session_hash = s.session_hash
               AND e.created_at >= ${rangeStart}
               AND e.created_at < ${rangeEndExclusive}
           WHERE s.started_at >= ${rangeStart} AND s.started_at < ${rangeEndExclusive}
          GROUP BY s.session_hash
        ) AS session_page_counts
      `),
      db.execute(sql`
        SELECT to_char(date_trunc('day', started_at AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day,
          count(DISTINCT visitor_hash)::int AS visitors,
          count(*)::int AS sessions,
          coalesce(round(avg(duration_seconds)), 0)::int AS average_seconds
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day,
          count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views
        FROM site_analytics_events
        WHERE created_at >= ${rangeStart} AND created_at < ${rangeEndExclusive}
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        SELECT page_key AS key,
          count(*)::int AS views,
          count(*) FILTER (WHERE position_in_session = 1)::int AS landing_sessions,
          count(*) FILTER (WHERE reverse_position_in_session = 1)::int AS exit_sessions,
          coalesce(round((avg(seconds_on_page) FILTER (WHERE seconds_on_page >= 0 AND seconds_on_page <= 1800))::numeric, 1), 0)::float AS average_seconds
        FROM (
          SELECT session_hash, page_key,
            row_number() OVER (PARTITION BY session_hash ORDER BY created_at, id) AS position_in_session,
            row_number() OVER (PARTITION BY session_hash ORDER BY created_at DESC, id DESC) AS reverse_position_in_session,
            extract(epoch FROM (lead(created_at) OVER (PARTITION BY session_hash ORDER BY created_at, id) - created_at)) AS seconds_on_page
          FROM site_analytics_events
          WHERE event_type = 'page_view' AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
        ) AS page_events
        GROUP BY page_key
        ORDER BY views DESC
        LIMIT 10
      `),
      db.execute(sql`
        SELECT page_key AS key, count(*)::int AS count
        FROM site_analytics_events
        WHERE event_type = 'page_view' AND created_at >= ${rangeStart}
          AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
        GROUP BY page_key ORDER BY count DESC LIMIT 8
      `),
      db.execute(sql`
        SELECT feature_key AS key, count(*)::int AS count
        FROM site_analytics_events
        WHERE event_type = 'feature_use' AND created_at >= ${rangeStart}
          AND created_at < ${rangeEndExclusive} AND feature_key IS NOT NULL
        GROUP BY feature_key ORDER BY count DESC LIMIT 8
      `),
      db.execute(sql`
        SELECT source_category AS key, count(*)::int AS count
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY source_category ORDER BY count DESC
      `),
      db.execute(sql`
        SELECT device_category AS key, count(*)::int AS count
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY device_category ORDER BY count DESC
      `),
      db.execute(sql`
        SELECT browser_category AS key, count(*)::int AS count
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY browser_category ORDER BY count DESC
      `),
      db.execute(sql`
        SELECT current_page AS page_key, count(*)::int AS active_sessions
        FROM site_analytics_sessions
        WHERE last_seen_at >= ${activeSince} AND ended_at IS NULL
        GROUP BY current_page ORDER BY active_sessions DESC
      `),
      db.select({
        eventType: siteAnalyticsEventsTable.eventType,
        pageKey: siteAnalyticsEventsTable.pageKey,
        featureKey: siteAnalyticsEventsTable.featureKey,
        createdAt: siteAnalyticsEventsTable.createdAt,
      })
        .from(siteAnalyticsEventsTable)
        .where(and(
          gte(siteAnalyticsEventsTable.createdAt, rangeStart),
          lt(siteAnalyticsEventsTable.createdAt, rangeEndExclusive),
        ))
        .orderBy(desc(siteAnalyticsEventsTable.createdAt))
        .limit(20),
      firebaseUsers
        ? Promise.resolve({ totalCount: firebaseUsers.length })
        : clerkClient.users.getUserList({ limit: 1 }),
    ]);

    const registrationTotal = registrationSummary.totalCount;
    const registrationPages = Math.min(
      Math.ceil(registrationTotal / REGISTRATION_PAGE_SIZE),
      MAX_REGISTRATION_PAGES,
    );
    const registrationCounts = new Map<string, number>();

    if (firebaseRegistrationUsers) {
      for (const user of firebaseRegistrationUsers) {
        const day = getBangkokDateKey(new Date(user.metadata.creationTime));
        registrationCounts.set(day, (registrationCounts.get(day) ?? 0) + 1);
      }
    } else {
      for (let pageIndex = 0; pageIndex < registrationPages; pageIndex += 1) {
        const page = pageIndex === 0
          ? registrationSummary
          : await clerkClient.users.getUserList({
              limit: REGISTRATION_PAGE_SIZE,
              offset: pageIndex * REGISTRATION_PAGE_SIZE,
              createdAtAfter: rangeStart.getTime(),
              createdAtBefore: rangeEndExclusive.getTime() - 1,
              orderBy: "-created_at",
            });
        for (const user of page.data) {
          const day = getBangkokDateKey(new Date(user.createdAt));
          registrationCounts.set(day, (registrationCounts.get(day) ?? 0) + 1);
        }
      }
    }

    const registrationsComplete = registrationTotal <= registrationPages * REGISTRATION_PAGE_SIZE;
    const sessionsByDay = new Map(asRows(sessionDailyResult).map((row) => [
      String(row.day),
      {
        visitors: numberValue(row.visitors),
        sessions: numberValue(row.sessions),
      },
    ]));
    const pageViewsByDay = new Map(asRows(eventDailyResult).map((row) => [
      String(row.day),
      numberValue(row.page_views),
    ]));
    const daily = Array.from({ length: days }, (_, index) => {
      const date = new Date(rangeStart.getTime() + index * BANGKOK_DAY_MS);
      const day = getBangkokDateKey(date);
      const dailySessions = sessionsByDay.get(day);
      return {
        day: new Date(`${day}T00:00:00.000Z`),
        visitors: dailySessions?.visitors ?? 0,
        sessions: dailySessions?.sessions ?? 0,
        pageViews: pageViewsByDay.get(day) ?? 0,
        registrations: registrationCounts.get(day) ?? 0,
      };
    });

    const pageViewCount = numberValue(pageViewsSummary[0]?.total);
    const report = {
      range: query.data.range,
      registrationsComplete,
      metrics: {
        registeredUsers: userCount.totalCount,
        visitors: numberValue(sessionSummary?.visitors),
        todayVisitors,
        weekVisitors,
        monthVisitors,
        returningVisitors: numberValue(asRows(returningResult)[0]?.total),
        pageViews: pageViewCount,
        sessions: numberValue(sessionSummary?.sessions),
        activeSessions: numberValue(activeSummary?.total),
        averageSessionSeconds: numberValue(sessionSummary?.averageSessionSeconds),
        bounceRate: numberValue(asRows(bounceResult)[0]?.rate),
        newRegistrations: registrationTotal,
        subscriptionStatus: "not_configured" as const,
        passwordValuesStored: false,
      },
      daily,
      topPages: asRows(topPagesResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      pagePerformance: asRows(pagePerformanceResult).map((row) => ({
        key: String(row.key),
        views: numberValue(row.views),
        landingSessions: numberValue(row.landing_sessions),
        exitSessions: numberValue(row.exit_sessions),
        averageSeconds: numberValue(row.average_seconds),
      })),
      topFeatures: asRows(topFeaturesResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      sources: asRows(sourcesResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      devices: asRows(devicesResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      browsers: asRows(browsersResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      activePages: asRows(activePagesResult).map((row) => ({
        pageKey: String(row.page_key),
        activeSessions: numberValue(row.active_sessions),
      })),
      recentEvents: recentEventsResult.map((event) => ({
        eventType: event.eventType,
        pageKey: event.pageKey,
        featureKey: event.featureKey,
        createdAt: event.createdAt,
      })),
    };

    res.json(GetAdminAnalyticsResponse.parse(report));
  } catch (error) {
    req.log.error({ err: error }, "Admin analytics could not be loaded");
    res.status(503).json({ error: "Analytics are temporarily unavailable." });
  }
});

function andEventTypeInRange(eventType: string, start: Date, endExclusive: Date) {
  return sql`${siteAnalyticsEventsTable.eventType} = ${eventType}
    AND ${siteAnalyticsEventsTable.createdAt} >= ${start}
    AND ${siteAnalyticsEventsTable.createdAt} < ${endExclusive}`;
}

export default router;
