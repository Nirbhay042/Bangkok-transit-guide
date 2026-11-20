import { and, asc, desc, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import {
  db,
  siteAnalyticsEventsTable,
  siteAnalyticsSessionsTable,
} from "@workspace/db";
import {
  GetAdminAnalyticsJourneysQueryParams,
  GetAdminAnalyticsQueryParams,
  GetAdminAnalyticsJourneysResponse,
  GetAdminAnalyticsResponse,
} from "@workspace/api-zod";
import { requireAdmin, requireAuth } from "../middlewares/auth";
import {
  buildAnalyticsPageSequence,
  getBangkokDateKey,
  getBangkokDayStart,
  getBangkokMonthStart,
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

function jsonArrayValue(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseBangkokDate(value: Date | string | undefined): Date | null {
  const key = value instanceof Date
    ? (Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10))
    : value ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const parsed = new Date(`${key}T00:00:00+07:00`);
  return Number.isNaN(parsed.getTime()) || getBangkokDateKey(parsed) !== key ? null : parsed;
}

function parseAnalyticsTimestampParam(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string") return null;
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime()) ? null : timestamp;
}

type AnalyticsRange = "today" | "yesterday" | "7d" | "30d" | "90d" | "thisMonth" | "lastMonth" | "custom";

type AnalyticsPeriod = {
  days: number;
  rangeStart: Date;
  rangeEndExclusive: Date;
};

function resolveAnalyticsPeriod(
  range: AnalyticsRange,
  startDate: Date | string | undefined,
  endDate: Date | string | undefined,
  now: Date,
): { period: AnalyticsPeriod; error?: never } | { period?: never; error: string } {
  const todayStart = getBangkokDayStart(now);
  if (range === "custom") {
    const customStart = parseBangkokDate(startDate);
    const customEnd = parseBangkokDate(endDate);
    if (!customStart || !customEnd || customEnd < customStart
      || getBangkokDateKey(customEnd) > getBangkokDateKey(now)) {
      return { error: "Choose valid custom dates ending today or earlier." };
    }
    const days = Math.floor((customEnd.getTime() - customStart.getTime()) / BANGKOK_DAY_MS) + 1;
    if (days > 90) return { error: "Custom analytics ranges are limited to 90 days." };
    return {
      period: {
        days,
        rangeStart: customStart,
        rangeEndExclusive: new Date(customEnd.getTime() + BANGKOK_DAY_MS),
      },
    };
  }
  if (range === "yesterday") {
    return {
      period: {
        days: 1,
        rangeStart: new Date(todayStart.getTime() - BANGKOK_DAY_MS),
        rangeEndExclusive: todayStart,
      },
    };
  }
  if (range === "thisMonth") {
    const rangeStart = getBangkokMonthStart(now);
    const rangeEndExclusive = new Date(todayStart.getTime() + BANGKOK_DAY_MS);
    return {
      period: {
        rangeStart,
        rangeEndExclusive,
        days: Math.floor((rangeEndExclusive.getTime() - rangeStart.getTime()) / BANGKOK_DAY_MS),
      },
    };
  }
  if (range === "lastMonth") {
    const rangeStart = getBangkokMonthStart(now, -1);
    const rangeEndExclusive = getBangkokMonthStart(now);
    return {
      period: {
        rangeStart,
        rangeEndExclusive,
        days: Math.floor((rangeEndExclusive.getTime() - rangeStart.getTime()) / BANGKOK_DAY_MS),
      },
    };
  }
  const days = range === "today" ? 1 : Number(range.slice(0, -1));
  const rangeEndExclusive = new Date(todayStart.getTime() + BANGKOK_DAY_MS);
  return {
    period: {
      days,
      rangeStart: new Date(rangeEndExclusive.getTime() - days * BANGKOK_DAY_MS),
      rangeEndExclusive,
    },
  };
}

const ANALYTICS_JOURNEYS_PAGE_SIZE = 100;

type JourneySessionRow = Pick<
  typeof siteAnalyticsSessionsTable.$inferSelect,
  "sessionHash" | "countryCode" | "startedAt" | "lastSeenAt" | "endedAt" | "durationSeconds" | "deviceCategory" | "browserCategory"
>;
type JourneyEventRow = Pick<
  typeof siteAnalyticsEventsTable.$inferSelect,
  "sessionHash" | "eventType" | "pageKey" | "featureKey" | "linkKey" | "durationSeconds" | "createdAt"
>;

function mapAnalyticsSessions(
  sessionRows: JourneySessionRow[],
  sessionEventRows: JourneyEventRow[],
) {
  const journeyBySession = new Map<string, JourneyEventRow[]>();
  for (const event of sessionEventRows) {
    const sessionEvents = journeyBySession.get(event.sessionHash) ?? [];
    sessionEvents.push(event);
    journeyBySession.set(event.sessionHash, sessionEvents);
  }
  return sessionRows.map((session) => {
    const sessionEvents = journeyBySession.get(session.sessionHash) ?? [];
    return {
      sessionId: session.sessionHash.slice(0, 12),
      countryCode: session.countryCode,
      startedAt: session.startedAt,
      lastActivityAt: session.lastSeenAt,
      endedAt: session.endedAt,
      durationSeconds: session.durationSeconds,
      deviceCategory: session.deviceCategory,
      browserCategory: session.browserCategory,
      pageViews: sessionEvents.filter((event) => event.eventType === "page_view").length,
      linkClicks: sessionEvents.filter((event) => event.eventType === "link_click").length,
      buttonClicks: sessionEvents.filter((event) => event.eventType === "button_click").length,
      pageSequence: buildAnalyticsPageSequence(sessionEvents).map((visit) => ({
        pageKey: visit.pageKey,
        visitedAt: visit.visitedAt,
        durationSeconds: visit.durationSeconds,
        clickKeys: visit.clickKeys,
      })),
      journeyEvents: [
        ...sessionEvents
          .filter((event) => ["page_view", "link_click", "button_click", "page_duration"].includes(event.eventType))
          .map((event) => ({
            eventType: event.eventType as "page_view" | "link_click" | "button_click" | "page_duration",
            pageKey: event.pageKey,
            category: event.eventType === "link_click"
              ? event.linkKey
              : event.eventType === "button_click"
                ? event.featureKey
                : null,
            occurredAt: event.createdAt,
            durationSeconds: event.eventType === "page_duration" ? event.durationSeconds : null,
          })),
        ...(session.endedAt ? [{
          eventType: "session_end" as const,
          pageKey: null,
          category: null,
          occurredAt: session.endedAt,
          durationSeconds: null,
        }] : []),
      ].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()),
    };
  });
}

async function countVisitorsSince(start: Date): Promise<number> {
  const [row] = await db.select({
    total: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
  })
    .from(siteAnalyticsSessionsTable)
    .where(gte(siteAnalyticsSessionsTable.startedAt, start));
  return numberValue(row?.total);
}

router.get("/admin/analytics/journeys", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const startDate = parseAnalyticsDateParam(req.query.startDate);
  const endDate = parseAnalyticsDateParam(req.query.endDate);
  const asOf = parseAnalyticsTimestampParam(req.query.asOf);
  if (startDate === null || endDate === null || asOf === null) {
    res.status(400).json({ error: "Choose valid custom date values." });
    return;
  }
  const query = GetAdminAnalyticsJourneysQueryParams.safeParse({ ...req.query, startDate, endDate, asOf });
  if (!query.success) {
    res.status(400).json({ error: "Choose a valid report period or custom date range." });
    return;
  }
  const resolved = resolveAnalyticsPeriod(
    query.data.range,
    query.data.startDate,
    query.data.endDate,
    new Date(),
  );
  if (!resolved.period) {
    res.status(400).json({ error: resolved.error });
    return;
  }

  const page = query.data.sessionPage ?? 1;
  const { rangeStart, rangeEndExclusive } = resolved.period;
  const snapshotAt = query.data.asOf ?? new Date();
  try {
    const [countRows, sessionRows] = await Promise.all([
      db.select({ total: sql<number>`count(*)::int` })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.startedAt, rangeStart),
          lt(siteAnalyticsSessionsTable.startedAt, rangeEndExclusive),
          lt(siteAnalyticsSessionsTable.startedAt, snapshotAt),
        )),
      db.select({
        sessionHash: siteAnalyticsSessionsTable.sessionHash,
        countryCode: siteAnalyticsSessionsTable.countryCode,
        startedAt: siteAnalyticsSessionsTable.startedAt,
        lastSeenAt: siteAnalyticsSessionsTable.lastSeenAt,
        endedAt: siteAnalyticsSessionsTable.endedAt,
        durationSeconds: siteAnalyticsSessionsTable.durationSeconds,
        deviceCategory: siteAnalyticsSessionsTable.deviceCategory,
        browserCategory: siteAnalyticsSessionsTable.browserCategory,
      })
        .from(siteAnalyticsSessionsTable)
        .where(and(
          gte(siteAnalyticsSessionsTable.startedAt, rangeStart),
          lt(siteAnalyticsSessionsTable.startedAt, rangeEndExclusive),
          lt(siteAnalyticsSessionsTable.startedAt, snapshotAt),
        ))
        .orderBy(desc(siteAnalyticsSessionsTable.startedAt), desc(siteAnalyticsSessionsTable.sessionHash))
        .limit(ANALYTICS_JOURNEYS_PAGE_SIZE)
        .offset((page - 1) * ANALYTICS_JOURNEYS_PAGE_SIZE),
    ]);
    const sessionHashes = sessionRows.map((session) => session.sessionHash);
    const sessionEventRows = sessionHashes.length
      ? await db.select({
          sessionHash: siteAnalyticsEventsTable.sessionHash,
          eventType: siteAnalyticsEventsTable.eventType,
          pageKey: siteAnalyticsEventsTable.pageKey,
          featureKey: siteAnalyticsEventsTable.featureKey,
          linkKey: siteAnalyticsEventsTable.linkKey,
          durationSeconds: siteAnalyticsEventsTable.durationSeconds,
          createdAt: siteAnalyticsEventsTable.createdAt,
        })
          .from(siteAnalyticsEventsTable)
          .where(and(
            inArray(siteAnalyticsEventsTable.sessionHash, sessionHashes),
            gte(siteAnalyticsEventsTable.createdAt, rangeStart),
            lt(siteAnalyticsEventsTable.createdAt, rangeEndExclusive),
            lt(siteAnalyticsEventsTable.createdAt, snapshotAt),
          ))
          .orderBy(asc(siteAnalyticsEventsTable.createdAt), asc(siteAnalyticsEventsTable.id))
      : [];

    res.json(GetAdminAnalyticsJourneysResponse.parse({
      sessions: mapAnalyticsSessions(sessionRows, sessionEventRows),
      total: numberValue(countRows[0]?.total),
      page,
      pageSize: ANALYTICS_JOURNEYS_PAGE_SIZE,
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin analytics journeys could not be loaded");
    res.status(503).json({ error: "Analytics journeys are temporarily unavailable." });
  }
});

router.get("/admin/analytics", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const startDate = parseAnalyticsDateParam(req.query.startDate);
  const endDate = parseAnalyticsDateParam(req.query.endDate);
  if (startDate === null || endDate === null) {
    res.status(400).json({ error: "Choose valid custom date values." });
    return;
  }
  const query = GetAdminAnalyticsQueryParams.safeParse({ ...req.query, startDate, endDate });
  if (!query.success) {
    res.status(400).json({ error: "Choose a valid report period or custom date range." });
    return;
  }

  const now = new Date();
  const todayStart = getBangkokDayStart(now);
  const resolved = resolveAnalyticsPeriod(query.data.range, query.data.startDate, query.data.endDate, now);
  if (!resolved.period) {
    res.status(400).json({ error: resolved.error });
    return;
  }
  const { days, rangeStart, rangeEndExclusive } = resolved.period;
  const sessionPage = query.data.sessionPage ?? 1;
  const sessionPageSize = 25;
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const activeSince = new Date(now.getTime() - 5 * 60 * 1000);
  const retentionStart = new Date(now.getTime() - 90 * BANGKOK_DAY_MS);
  const periodComparisonStart = new Date(rangeStart.getTime() - days * BANGKOK_DAY_MS);
  const periodComparisonAvailable = periodComparisonStart >= retentionStart;

  try {
    await pruneExpiredAnalytics();
    const firebaseUsers = usesFirebaseAuth() ? await listFirebaseUsers() : null;
    const firebaseRegistrationUsers = firebaseUsers?.filter((user) => {
      const createdAt = new Date(user.metadata.creationTime).getTime();
      return createdAt >= rangeStart.getTime() && createdAt < rangeEndExclusive.getTime();
    }) ?? null;
    const [
      analyticsSummaryResult,
      [activeSummary],
      registrationSummary,
      todayVisitors,
      weekVisitors,
      monthVisitors,
      bounceResult,
      sessionDailyResult,
      eventDailyResult,
      pagePerformanceResult,
      topPagesResult,
      topFeaturesResult,
      countriesResult,
      topLinkClicksResult,
      linkPerformanceResult,
      sourcesResult,
      devicesResult,
      devicePerformanceResult,
      browsersResult,
      activePagesResult,
      activeVisitorRows,
      recentEventsResult,
      userCount,
      sessionCountResult,
      sessionRows,
    ] = await Promise.all([
      db.execute(sql`
        WITH selected_sessions AS (
          SELECT session_hash, visitor_hash, started_at, duration_seconds
          FROM site_analytics_sessions
          WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        ),
        comparison_sessions AS (
          SELECT visitor_hash, duration_seconds
          FROM site_analytics_sessions
          WHERE started_at >= ${periodComparisonStart} AND started_at < ${rangeStart}
        ),
        selected_events AS (
          SELECT event_type
          FROM site_analytics_events
          WHERE created_at >= ${rangeStart} AND created_at < ${rangeEndExclusive}
        ),
        comparison_events AS (
          SELECT event_type
          FROM site_analytics_events
          WHERE created_at >= ${periodComparisonStart} AND created_at < ${rangeStart}
        )
        SELECT
          (SELECT count(*)::int FROM selected_sessions) AS sessions,
          (SELECT count(DISTINCT visitor_hash)::int FROM selected_sessions) AS visitors,
          coalesce((SELECT round(avg(duration_seconds)::numeric, 1)::float FROM selected_sessions), 0)::float AS average_session_seconds,
          (SELECT count(*)::int FROM selected_events WHERE event_type = 'page_view') AS page_views,
          (SELECT count(*)::int FROM selected_events WHERE event_type = 'link_click') AS link_clicks,
          (SELECT count(*)::int FROM selected_events WHERE event_type = 'button_click') AS button_clicks,
          (
            SELECT count(DISTINCT selected.visitor_hash)::int
            FROM selected_sessions selected
            WHERE EXISTS (
              SELECT 1 FROM site_analytics_sessions prior
              WHERE prior.visitor_hash = selected.visitor_hash
                AND prior.started_at >= ${retentionStart}
                AND prior.started_at < ${rangeStart}
            )
          ) AS returning_visitors,
          (SELECT count(*)::int FROM comparison_sessions) AS previous_sessions,
          (SELECT count(DISTINCT visitor_hash)::int FROM comparison_sessions) AS previous_visitors,
          coalesce((SELECT round(avg(duration_seconds)::numeric, 1)::float FROM comparison_sessions), 0)::float AS previous_average_session_seconds,
          (SELECT count(*)::int FROM comparison_events WHERE event_type = 'page_view') AS previous_page_views,
          (SELECT count(*)::int FROM comparison_events WHERE event_type = 'link_click') AS previous_link_clicks,
          (SELECT count(*)::int FROM comparison_events WHERE event_type = 'button_click') AS previous_button_clicks
      `),
      db.select({
        total: sql<number>`count(*)::int`,
        visitors: sql<number>`count(distinct ${siteAnalyticsSessionsTable.visitorHash})::int`,
      })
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
          count(*) FILTER (WHERE event_type = 'link_click')::int AS link_clicks,
          count(*) FILTER (WHERE event_type = 'button_click')::int AS button_clicks
        FROM site_analytics_events
        WHERE created_at >= ${rangeStart} AND created_at < ${rangeEndExclusive}
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        WITH ranked_page_events AS (
          SELECT e.session_hash, s.visitor_hash, e.page_key,
            row_number() OVER (PARTITION BY e.session_hash ORDER BY e.created_at, e.id) AS position_in_session,
            row_number() OVER (PARTITION BY e.session_hash ORDER BY e.created_at DESC, e.id DESC) AS reverse_position_in_session
          FROM site_analytics_events e
          INNER JOIN site_analytics_sessions s ON s.session_hash = e.session_hash
          WHERE e.event_type = 'page_view' AND e.created_at >= ${rangeStart}
            AND e.created_at < ${rangeEndExclusive} AND e.page_key IS NOT NULL
        ),
        page_views AS (
          SELECT page_key,
            count(*)::int AS views,
            count(DISTINCT visitor_hash)::int AS unique_visitors,
            count(DISTINCT session_hash)::int AS sessions,
            count(*) FILTER (WHERE position_in_session = 1)::int AS landing_sessions,
            count(*) FILTER (WHERE reverse_position_in_session = 1)::int AS exit_sessions
          FROM ranked_page_events
          GROUP BY page_key
        ), page_times AS (
          SELECT page_key, sum(duration_seconds)::int AS total_seconds,
            count(DISTINCT session_hash)::int AS sessions_with_time
          FROM site_analytics_events
          WHERE event_type = 'page_duration' AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
          GROUP BY page_key
        ), page_clicks AS (
          SELECT page_key,
            count(*) FILTER (WHERE event_type = 'link_click')::int AS link_clicks,
            count(*) FILTER (WHERE event_type = 'button_click')::int AS button_clicks
          FROM site_analytics_events
          WHERE event_type IN ('link_click', 'button_click') AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND page_key IS NOT NULL
          GROUP BY page_key
        ), engaged_sessions AS (
          SELECT page_key, count(*)::int AS engaged_sessions
          FROM (
            SELECT session_hash, page_key,
              count(*) FILTER (WHERE event_type = 'page_view') AS page_views,
              coalesce(sum(duration_seconds) FILTER (WHERE event_type = 'page_duration'), 0) AS active_seconds
            FROM site_analytics_events
            WHERE event_type IN ('page_view', 'page_duration')
              AND created_at >= ${rangeStart} AND created_at < ${rangeEndExclusive}
              AND page_key IS NOT NULL
            GROUP BY session_hash, page_key
            HAVING count(*) FILTER (WHERE event_type = 'page_view') > 1
              OR coalesce(sum(duration_seconds) FILTER (WHERE event_type = 'page_duration'), 0) >= 10
          ) AS engaged_page_sessions
          GROUP BY page_key
        )
        SELECT page_views.page_key AS key, page_views.views, page_views.unique_visitors,
          page_views.sessions, page_views.landing_sessions, page_views.exit_sessions,
          coalesce(page_clicks.link_clicks, 0)::int AS link_clicks,
          coalesce(page_clicks.button_clicks, 0)::int AS button_clicks,
          page_times.total_seconds::int AS total_seconds,
          round(page_times.total_seconds::numeric / nullif(page_times.sessions_with_time, 0), 1)::float AS average_seconds,
          CASE WHEN page_times.sessions_with_time >= page_views.sessions
            THEN round(100.0 * coalesce(engaged_sessions.engaged_sessions, 0) / nullif(page_views.sessions, 0), 1)::float
            ELSE NULL
          END AS engagement_rate
        FROM page_views
        LEFT JOIN page_times USING (page_key)
        LEFT JOIN page_clicks USING (page_key)
        LEFT JOIN engaged_sessions USING (page_key)
        ORDER BY page_views.views DESC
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
        WITH country_sessions AS (
          SELECT country_code, count(DISTINCT visitor_hash)::int AS visitors,
            count(*)::int AS sessions,
            coalesce(round(avg(duration_seconds)::numeric, 1), 0)::float AS average_session_seconds
          FROM site_analytics_sessions
          WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
          GROUP BY country_code
        ),
        country_events AS (
          SELECT s.country_code,
            count(*) FILTER (WHERE e.event_type = 'page_view')::int AS page_views,
            count(*) FILTER (WHERE e.event_type = 'link_click')::int AS link_clicks,
            count(*) FILTER (WHERE e.event_type = 'button_click')::int AS button_clicks
          FROM site_analytics_events e
          INNER JOIN site_analytics_sessions s ON s.session_hash = e.session_hash
          WHERE e.created_at >= ${rangeStart} AND e.created_at < ${rangeEndExclusive}
          GROUP BY s.country_code
        )
        SELECT coalesce(country_sessions.country_code, country_events.country_code) AS country_code,
          coalesce(country_sessions.visitors, 0)::int AS visitors,
          coalesce(country_sessions.sessions, 0)::int AS sessions,
          coalesce(country_events.page_views, 0)::int AS page_views,
          coalesce(country_events.link_clicks, 0)::int AS link_clicks,
          coalesce(country_events.button_clicks, 0)::int AS button_clicks,
          coalesce(country_sessions.average_session_seconds, 0)::float AS average_session_seconds
        FROM country_sessions
        FULL OUTER JOIN country_events
          ON coalesce(country_sessions.country_code, '') = coalesce(country_events.country_code, '')
        ORDER BY sessions DESC, visitors DESC, country_code
      `),
      db.execute(sql`
        SELECT link_key AS key, count(*)::int AS count
        FROM site_analytics_events
        WHERE event_type = 'link_click' AND created_at >= ${rangeStart}
          AND created_at < ${rangeEndExclusive} AND link_key IS NOT NULL
        GROUP BY link_key ORDER BY count DESC LIMIT 12
      `),
      db.execute(sql`
        WITH link_totals AS (
          SELECT event_type AS kind, coalesce(link_key, feature_key) AS key, page_key AS source_page,
            count(*)::int AS clicks,
            count(DISTINCT session_hash)::int AS unique_sessions
          FROM site_analytics_events
          WHERE event_type IN ('link_click', 'button_click') AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND coalesce(link_key, feature_key) IS NOT NULL
          GROUP BY event_type, coalesce(link_key, feature_key), page_key
        ),
        link_countries AS (
          SELECT e.event_type AS kind, coalesce(e.link_key, e.feature_key) AS key, e.page_key AS source_page,
            coalesce(s.country_code, 'unknown') AS country_code, count(*)::int AS clicks
          FROM site_analytics_events e
          INNER JOIN site_analytics_sessions s ON s.session_hash = e.session_hash
          WHERE e.event_type IN ('link_click', 'button_click') AND e.created_at >= ${rangeStart}
            AND e.created_at < ${rangeEndExclusive} AND coalesce(e.link_key, e.feature_key) IS NOT NULL
          GROUP BY e.event_type, coalesce(e.link_key, e.feature_key), e.page_key, s.country_code
        ),
        link_days AS (
          SELECT event_type AS kind, coalesce(link_key, feature_key) AS key, page_key AS source_page,
            to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS day,
            count(*)::int AS clicks
          FROM site_analytics_events
          WHERE event_type IN ('link_click', 'button_click') AND created_at >= ${rangeStart}
            AND created_at < ${rangeEndExclusive} AND coalesce(link_key, feature_key) IS NOT NULL
          GROUP BY event_type, coalesce(link_key, feature_key), page_key, 4
        )
        SELECT totals.kind, totals.key, totals.source_page, totals.clicks, totals.unique_sessions,
          coalesce((
            SELECT json_agg(json_build_object('key', countries.country_code, 'count', countries.clicks)
              ORDER BY countries.clicks DESC, countries.country_code)
            FROM link_countries countries
            WHERE countries.kind = totals.kind AND countries.key = totals.key
              AND countries.source_page IS NOT DISTINCT FROM totals.source_page
          ), '[]'::json) AS countries,
          coalesce((
            SELECT json_agg(json_build_object('day', days.day, 'clicks', days.clicks) ORDER BY days.day)
            FROM link_days days
            WHERE days.kind = totals.kind AND days.key = totals.key
              AND days.source_page IS NOT DISTINCT FROM totals.source_page
          ), '[]'::json) AS daily
        FROM link_totals totals
        ORDER BY totals.clicks DESC, totals.kind, totals.key
        LIMIT 300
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
        SELECT device_category AS category,
          count(DISTINCT visitor_hash)::int AS visitors,
          count(*)::int AS sessions,
          coalesce(round(avg(duration_seconds)::numeric, 1), 0)::float AS average_session_seconds
        FROM site_analytics_sessions
        WHERE started_at >= ${rangeStart} AND started_at < ${rangeEndExclusive}
        GROUP BY device_category
        ORDER BY visitors DESC, sessions DESC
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
      db.execute(sql`
        SELECT s.session_hash, s.country_code, s.device_category, s.browser_category,
          s.current_page, s.started_at, s.last_seen_at, s.duration_seconds,
          (SELECT count(*)::int FROM site_analytics_events e
            WHERE e.session_hash = s.session_hash AND e.event_type = 'page_view') AS page_views,
          (SELECT count(*)::int FROM site_analytics_events e
            WHERE e.session_hash = s.session_hash AND e.event_type = 'link_click') AS link_clicks,
          (SELECT count(*)::int FROM site_analytics_events e
            WHERE e.session_hash = s.session_hash AND e.event_type = 'button_click') AS button_clicks
        FROM site_analytics_sessions s
        WHERE s.last_seen_at >= ${activeSince} AND s.ended_at IS NULL
        ORDER BY s.last_seen_at DESC
        LIMIT 50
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
          inArray(siteAnalyticsEventsTable.eventType, ["session_start", "page_view", "feature_use", "link_click", "button_click"]),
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
        lastSeenAt: siteAnalyticsSessionsTable.lastSeenAt,
        endedAt: siteAnalyticsSessionsTable.endedAt,
        durationSeconds: siteAnalyticsSessionsTable.durationSeconds,
        deviceCategory: siteAnalyticsSessionsTable.deviceCategory,
        browserCategory: siteAnalyticsSessionsTable.browserCategory,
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
          featureKey: siteAnalyticsEventsTable.featureKey,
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
        buttonClicks: numberValue(row.button_clicks),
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
        buttonClicks: eventsByDay.get(day)?.buttonClicks ?? 0,
        averageSessionSeconds: dailySessions?.averageSessionSeconds ?? 0,
        registrations: registrationCounts.get(day) ?? 0,
      };
    });

    const analyticsSummary = asRows(analyticsSummaryResult)[0] ?? {};
    const visitorCount = numberValue(analyticsSummary.visitors);
    const sessionTotal = numberValue(analyticsSummary.sessions);
    const previousPeriodHasData = numberValue(analyticsSummary.previous_sessions) > 0
      || numberValue(analyticsSummary.previous_page_views) > 0
      || numberValue(analyticsSummary.previous_link_clicks) > 0
      || numberValue(analyticsSummary.previous_button_clicks) > 0;
    const countryBreakdown = asRows(countriesResult).map((row) => ({
      countryCode: row.country_code == null ? null : String(row.country_code),
      visitors: numberValue(row.visitors),
      sessions: numberValue(row.sessions),
      pageViews: numberValue(row.page_views),
      linkClicks: numberValue(row.link_clicks),
      buttonClicks: numberValue(row.button_clicks),
      averageSessionSeconds: numberValue(row.average_session_seconds),
      trafficSharePercent: sessionTotal
        ? Math.round((numberValue(row.sessions) / sessionTotal) * 1000) / 10
        : 0,
    }));
    const interactionPerformance = asRows(linkPerformanceResult).map((row) => ({
      kind: String(row.kind),
      key: String(row.key),
      sourcePage: row.source_page == null ? null : String(row.source_page),
      clicks: numberValue(row.clicks),
      uniqueSessions: numberValue(row.unique_sessions),
      countries: asRows({ rows: jsonArrayValue(row.countries) }).map((country) => ({
        key: String(country.key),
        count: numberValue(country.count),
      })),
      daily: asRows({ rows: jsonArrayValue(row.daily) }).map((point) => ({
        day: String(point.day),
        clicks: numberValue(point.clicks),
      })),
    }));
    const toInteractionReport = (kind: "link_click" | "button_click") => interactionPerformance
      .filter((row) => row.kind === kind)
      .map((row) => ({
        key: row.key,
        sourcePage: row.sourcePage,
        clicks: row.clicks,
        uniqueSessions: row.uniqueSessions,
        countries: row.countries,
        daily: row.daily,
      }));
    const linkPerformance = toInteractionReport("link_click");
    const buttonPerformance = toInteractionReport("button_click");
    const liveVisitors = asRows(activeVisitorRows).map((row) => ({
      sessionId: String(row.session_hash).slice(0, 12),
      countryCode: row.country_code == null ? null : String(row.country_code),
      deviceCategory: String(row.device_category ?? "unknown"),
      browserCategory: String(row.browser_category ?? "other"),
      currentPage: String(row.current_page ?? "other"),
      startedAt: row.started_at as Date,
      lastActivityAt: row.last_seen_at as Date,
      durationSeconds: numberValue(row.duration_seconds),
      pageViews: numberValue(row.page_views),
      linkClicks: numberValue(row.link_clicks),
    }));
    const report = {
      fetchedAt: now,
      range: query.data.range,
      registrationsComplete,
      metrics: {
        registeredUsers: userCount.totalCount,
        visitors: visitorCount,
        todayVisitors,
        weekVisitors,
        monthVisitors,
        returningVisitors: numberValue(analyticsSummary.returning_visitors),
        newVisitors: Math.max(0, visitorCount - numberValue(analyticsSummary.returning_visitors)),
        pageViews: numberValue(analyticsSummary.page_views),
        linkClicks: numberValue(analyticsSummary.link_clicks),
        buttonClicks: numberValue(analyticsSummary.button_clicks),
        sessions: sessionTotal,
        activeSessions: numberValue(activeSummary?.total),
        activeVisitors: numberValue(activeSummary?.visitors),
        averageSessionSeconds: numberValue(analyticsSummary.average_session_seconds),
        bounceRate: numberValue(asRows(bounceResult)[0]?.rate),
        newRegistrations: registrationTotal,
        subscriptionStatus: "not_configured" as const,
        passwordValuesStored: false,
      },
      previousPeriod: periodComparisonAvailable && previousPeriodHasData
        ? {
            startDate: getBangkokDateKey(periodComparisonStart),
            endDate: getBangkokDateKey(new Date(rangeStart.getTime() - BANGKOK_DAY_MS)),
            visitors: numberValue(analyticsSummary.previous_visitors),
            sessions: numberValue(analyticsSummary.previous_sessions),
            pageViews: numberValue(analyticsSummary.previous_page_views),
            linkClicks: numberValue(analyticsSummary.previous_link_clicks),
            buttonClicks: numberValue(analyticsSummary.previous_button_clicks),
            averageSessionSeconds: numberValue(analyticsSummary.previous_average_session_seconds),
          }
        : null,
      daily,
      topPages: asRows(topPagesResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      pagePerformance: asRows(pagePerformanceResult).map((row) => ({
        key: String(row.key),
        views: numberValue(row.views),
        uniqueVisitors: numberValue(row.unique_visitors),
        sessions: numberValue(row.sessions),
        landingSessions: numberValue(row.landing_sessions),
        exitSessions: numberValue(row.exit_sessions),
        linkClicks: numberValue(row.link_clicks),
        buttonClicks: numberValue(row.button_clicks),
        totalSeconds: row.total_seconds == null ? null : numberValue(row.total_seconds),
        averageSeconds: row.average_seconds == null ? null : numberValue(row.average_seconds),
        engagementRate: row.engagement_rate == null ? null : numberValue(row.engagement_rate),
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
      devicePerformance: asRows(devicePerformanceResult).map((row) => ({
        category: String(row.category),
        visitors: numberValue(row.visitors),
        sessions: numberValue(row.sessions),
        averageSessionSeconds: numberValue(row.average_session_seconds),
      })),
      activePages: asRows(activePagesResult).map((row) => ({
        pageKey: String(row.page_key ?? "other"),
        activeSessions: numberValue(row.active_sessions),
      })),
      countries: countryBreakdown,
      topLinkClicks: asRows(topLinkClicksResult).map((row) => ({
        key: String(row.key),
        count: numberValue(row.count),
      })),
      linkPerformance,
      buttonPerformance,
      activeVisitors: liveVisitors,
      sessions: sessionRows.map((session) => {
        const sessionEvents = journeyBySession.get(session.sessionHash) ?? [];
        return {
          sessionId: session.sessionHash.slice(0, 12),
          countryCode: session.countryCode,
          startedAt: session.startedAt,
          lastActivityAt: session.lastSeenAt,
          endedAt: session.endedAt,
          durationSeconds: session.durationSeconds,
          deviceCategory: session.deviceCategory,
          browserCategory: session.browserCategory,
          pageViews: sessionEvents.filter((event) => event.eventType === "page_view").length,
          linkClicks: sessionEvents.filter((event) => event.eventType === "link_click").length,
          buttonClicks: sessionEvents.filter((event) => event.eventType === "button_click").length,
          pageSequence: buildAnalyticsPageSequence(sessionEvents).map((visit) => ({
            pageKey: visit.pageKey,
            visitedAt: visit.visitedAt,
            durationSeconds: visit.durationSeconds,
            clickKeys: visit.clickKeys,
          })),
          journeyEvents: [
            ...sessionEvents
              .filter((event) => ["page_view", "link_click", "button_click", "page_duration"].includes(event.eventType))
              .map((event) => ({
                eventType: event.eventType as "page_view" | "link_click" | "button_click" | "page_duration",
                pageKey: event.pageKey,
                category: event.eventType === "link_click"
                  ? event.linkKey
                  : event.eventType === "button_click"
                    ? event.featureKey
                    : null,
                occurredAt: event.createdAt,
                durationSeconds: event.eventType === "page_duration" ? event.durationSeconds : null,
              })),
            ...(session.endedAt ? [{
              eventType: "session_end" as const,
              pageKey: null,
              category: null,
              occurredAt: session.endedAt,
              durationSeconds: null,
            }] : []),
          ].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()),
        };
      }),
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
