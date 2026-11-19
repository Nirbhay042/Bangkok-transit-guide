import { and, asc, desc, gte, inArray, isNull, lt, sql } from "drizzle-orm";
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
import {
  buildAnalyticsPageSequence,
  getBangkokDateKey,
  getBangkokDayStart,
  parseAnalyticsDateParam,
} from "../lib/siteAnalytics";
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
  const startDate = parseAnalyticsDateParam(req.query.startDate);
  const endDate = parseAnalyticsDateParam(req.query.endDate);
  if (startDate === null || endDate === null) {
    res.status(400).json({ error: "Choose valid custom date values." });
    return;
  }
  const query = GetAdminAnalyticsQueryParams.safeParse({ ...req.query, startDate, endDate });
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
  } else if (query.data.range === "yesterday") {
    days = 1;
    rangeEndExclusive = todayStart;
    rangeStart = new Date(todayStart.getTime() - BANGKOK_DAY_MS);
  } else {
    days = query.data.range === "today" ? 1 : Number(query.data.range.slice(0, -1));
    rangeEndExclusive = new Date(todayStart.getTime() + BANGKOK_DAY_MS);
    rangeStart = new Date(rangeEndExclusive.getTime() - days * BANGKOK_DAY_MS);
  }
  const sessionPage = query.data.sessionPage ?? 1;
  const sessionPageSize = 25;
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
      linkClicksSummary,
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
      countriesResult,
      topLinkClicksResult,
      sourcesResult,
      devicesResult,
      browsersResult,
      activePagesResult,
      recentEventsResult,
      userCount,
      sessionCountResult,
      sessionRows,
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
        .from(siteAnalyticsEventsTable)
        .where(andEventTypeInRange("link_click", rangeStart, rangeEndExclusive)),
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
          coalesce(round(avg(duration_seconds)), 0)::int AS average_session_seconds
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day,
          count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
          count(*) FILTER (WHERE event_type = 'link_click')::int AS link_clicks
        FROM site_analytics_events
        WHERE created_at >= ${rangeStart} AND created_at < ${rangeEndExclusive}
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        WITH page_views AS (
          SELECT page_key,
            count(*)::int AS views,
            count(*) FILTER (WHERE position_in_session = 1)::int AS landing_sessions,
            count(*) FILTER (WHERE reverse_position_in_session = 1)::int AS exit_sessions
          FROM (
            SELECT session_hash, page_key,
              row_number() OVER (PARTITION BY session_hash ORDER BY created_at, id) AS position_in_session,
              row_number() OVER (PARTITION BY session_hash ORDER BY created_at DESC, id DESC) AS reverse_position_in_session
            FROM site_analytics_events
            WHERE event_type = 'page_view' AND created_at >= ${rangeStart}
              AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
          ) AS page_events
          GROUP BY page_key
        ), page_times AS (
          SELECT page_key, sum(duration_seconds)::int AS total_seconds,
            count(DISTINCT session_hash)::int AS sessions_with_time
          FROM site_analytics_events
          WHERE event_type = 'page_duration' AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
          GROUP BY page_key
        )
        SELECT page_views.page_key AS key, page_views.views, page_views.landing_sessions,
          page_views.exit_sessions, coalesce(page_times.total_seconds, 0)::int AS total_seconds,
          coalesce(round(page_times.total_seconds::numeric / nullif(page_times.sessions_with_time, 0), 1), 0)::float AS average_seconds
        FROM page_views
        LEFT JOIN page_times USING (page_key)
        ORDER BY page_views.views DESC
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
        SELECT coalesce(country_code, 'unknown') AS key,
          count(DISTINCT visitor_hash)::int AS count
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY country_code
        ORDER BY count DESC, key
        LIMIT 30
      `),
      db.execute(sql`
        SELECT link_key AS key, count(*)::int AS count
        FROM site_analytics_events
        WHERE event_type = 'link_click' AND created_at >= ${rangeStart}
          AND created_at < ${rangeEndExclusive} AND link_key IS NOT NULL
        GROUP BY link_key ORDER BY count DESC LIMIT 12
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
        linkKey: siteAnalyticsEventsTable.linkKey,
        createdAt: siteAnalyticsEventsTable.createdAt,
      })
        .from(siteAnalyticsEventsTable)
        .where(and(
          inArray(siteAnalyticsEventsTable.eventType, ["session_start", "page_view", "feature_use", "link_click"]),
          gte(siteAnalyticsEventsTable.createdAt, rangeStart),
          lt(siteAnalyticsEventsTable.createdAt, rangeEndExclusive),
        ))
        .orderBy(desc(siteAnalyticsEventsTable.createdAt))
        .limit(20),
      firebaseUsers
        ? Promise.resolve({ totalCount: firebaseUsers.length })
        : clerkClient.users.getUserList({ limit: 1 }),
      db.select({ total: sql<number>`count(*)::int` })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.startedAt, rangeStart),
          lt(siteAnalyticsSessionsTable.startedAt, rangeEndExclusive),
        )),
      db.select({
        sessionHash: siteAnalyticsSessionsTable.sessionHash,
        countryCode: siteAnalyticsSessionsTable.countryCode,
        startedAt: siteAnalyticsSessionsTable.startedAt,
        durationSeconds: siteAnalyticsSessionsTable.durationSeconds,
      })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.startedAt, rangeStart),
          lt(siteAnalyticsSessionsTable.startedAt, rangeEndExclusive),
        ))
        .orderBy(desc(siteAnalyticsSessionsTable.startedAt))
        .limit(sessionPageSize)
        .offset((sessionPage - 1) * sessionPageSize),
    ]);

    const sessionHashes = sessionRows.map((session) => session.sessionHash);
    const sessionEventRows = sessionHashes.length
      ? await db.select({
          sessionHash: siteAnalyticsEventsTable.sessionHash,
          eventType: siteAnalyticsEventsTable.eventType,
          pageKey: siteAnalyticsEventsTable.pageKey,
          linkKey: siteAnalyticsEventsTable.linkKey,
          durationSeconds: siteAnalyticsEventsTable.durationSeconds,
          createdAt: siteAnalyticsEventsTable.createdAt,
        })
          .from(siteAnalyticsEventsTable)
          .where(and(
            inArray(siteAnalyticsEventsTable.sessionHash, sessionHashes),
            gte(siteAnalyticsEventsTable.createdAt, rangeStart),
            lt(siteAnalyticsEventsTable.createdAt, rangeEndExclusive),
          ))
          .orderBy(asc(siteAnalyticsEventsTable.createdAt), asc(siteAnalyticsEventsTable.id))
      : [];
    const journeyBySession = new Map<string, typeof sessionEventRows>();
    for (const event of sessionEventRows) {
      const sessionEvents = journeyBySession.get(event.sessionHash) ?? [];
      sessionEvents.push(event);
      journeyBySession.set(event.sessionHash, sessionEvents);
    }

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
        averageSessionSeconds: numberValue(row.average_session_seconds),
      },
    ]));
    const eventsByDay = new Map(asRows(eventDailyResult).map((row) => [
      String(row.day),
      {
        pageViews: numberValue(row.page_views),
        linkClicks: numberValue(row.link_clicks),
      },
    ]));
    const daily = Array.from({ length: days }, (_, index) => {
      const date = new Date(rangeStart.getTime() + index * BANGKOK_DAY_MS);
      const day = getBangkokDateKey(date);
      const dailySessions = sessionsByDay.get(day);
      return {
        day: new Date(`${day}T00:00:00.000Z`),
        visitors: dailySessions?.visitors ?? 0,
        sessions: dailySessions?.sessions ?? 0,
        pageViews: eventsByDay.get(day)?.pageViews ?? 0,
        linkClicks: eventsByDay.get(day)?.linkClicks ?? 0,
        averageSessionSeconds: dailySessions?.averageSessionSeconds ?? 0,
        registrations: registrationCounts.get(day) ?? 0,
      };
    });

    const pageViewCount = numberValue(pageViewsSummary[0]?.total);
    const countryLabels = asRows(countriesResult).map((row) => ({
      key: String(row.key),
      count: numberValue(row.count),
    }));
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
        linkClicks: numberValue(linkClicksSummary[0]?.total),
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
        totalSeconds: numberValue(row.total_seconds),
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
      countries: countryLabels,
      topLinkClicks: asRows(topLinkClicksResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      sessions: sessionRows.map((session) => ({
        sessionId: session.sessionHash.slice(0, 12),
        countryCode: session.countryCode,
        startedAt: session.startedAt,
        durationSeconds: session.durationSeconds,
        pageSequence: buildAnalyticsPageSequence(journeyBySession.get(session.sessionHash) ?? []).map((visit) => ({
          pageKey: visit.pageKey,
          visitedAt: visit.visitedAt,
          durationSeconds: visit.durationSeconds,
          clickKeys: visit.clickKeys,
        })),
      })),
      sessionTotal: numberValue(sessionCountResult[0]?.total),
      sessionPage,
      sessionPageSize,
      recentEvents: recentEventsResult.map((event) => ({
        eventType: event.eventType,
        pageKey: event.pageKey,
        featureKey: event.featureKey,
        linkKey: event.linkKey,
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
