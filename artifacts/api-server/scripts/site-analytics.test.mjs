import assert from "node:assert/strict";
import test from "node:test";

const {
  getBangkokDateKey,
  getBangkokDayStart,
  hashAnalyticsId,
  normalizeAnalyticsCountryCode,
  buildAnalyticsPageSequence,
  parseAnalyticsDateParam,
} = await import("../src/lib/siteAnalytics.ts");
const {
  GetAdminAnalyticsQueryParams,
  GetAdminAnalyticsResponse,
} = await import("../../../lib/api-zod/src/generated/api.ts");

test("hashes random analytics identifiers without retaining the raw value", () => {
  const visitorId = "2b8c9550-7c78-4fcb-b312-fd31136538d4";
  const firstHash = hashAnalyticsId(visitorId);

  assert.match(firstHash, /^[a-f0-9]{64}$/);
  assert.notEqual(firstHash, visitorId);
  assert.equal(hashAnalyticsId(visitorId), firstHash);
  assert.notEqual(hashAnalyticsId(visitorId), hashAnalyticsId("c5db02b2-b28c-4bbd-9686-664ea11d4ac4"));
});

test("uses Bangkok local dates for analytics day buckets", () => {
  assert.equal(getBangkokDateKey(new Date("2026-11-08T16:59:00.000Z")), "2026-11-08");
  assert.equal(getBangkokDateKey(new Date("2026-11-08T17:00:00.000Z")), "2026-11-09");
  assert.equal(
    getBangkokDayStart(new Date("2026-11-09T03:00:00.000Z")).toISOString(),
    "2026-11-08T17:00:00.000Z",
  );
});

test("accepts only a two-letter country code and maps missing or unknown country to unavailable", () => {
  assert.equal(normalizeAnalyticsCountryCode("us"), "US");
  assert.equal(normalizeAnalyticsCountryCode(" TH "), "TH");
  assert.equal(normalizeAnalyticsCountryCode(undefined), null);
  assert.equal(normalizeAnalyticsCountryCode("ZZ"), null);
  assert.equal(normalizeAnalyticsCountryCode("USA"), null);
  assert.equal(normalizeAnalyticsCountryCode("US; city=Boston"), null);
});

test("parses valid custom dates as Bangkok calendar dates and rejects invalid dates", () => {
  assert.equal(parseAnalyticsDateParam("2026-11-20")?.toISOString(), "2026-11-20T00:00:00.000Z");
  assert.equal(parseAnalyticsDateParam("2026-02-30"), null);
  assert.equal(parseAnalyticsDateParam("2026/11/20"), null);
  assert.equal(parseAnalyticsDateParam(undefined), undefined);
  const query = GetAdminAnalyticsQueryParams.safeParse({
    range: "custom",
    startDate: parseAnalyticsDateParam("2026-11-19"),
    endDate: parseAnalyticsDateParam("2026-11-20"),
    sessionPage: "2",
  });
  assert.equal(query.success, true);
  if (query.success) {
    assert.equal(query.data.range, "custom");
    assert.equal(query.data.sessionPage, 2);
  }
});

test("builds a safe page journey with page time and approved click categories", () => {
  const sequence = buildAnalyticsPageSequence([
    { eventType: "page_view", pageKey: "home", linkKey: null, durationSeconds: null, createdAt: new Date("2026-11-19T10:00:00Z") },
    { eventType: "page_duration", pageKey: "home", linkKey: null, durationSeconds: 30, createdAt: new Date("2026-11-19T10:00:30Z") },
    { eventType: "link_click", pageKey: "home", linkKey: "metro", durationSeconds: null, createdAt: new Date("2026-11-19T10:00:31Z") },
    { eventType: "page_view", pageKey: "metro", linkKey: null, durationSeconds: null, createdAt: new Date("2026-11-19T10:00:32Z") },
    { eventType: "page_duration", pageKey: "metro", linkKey: null, durationSeconds: 15, createdAt: new Date("2026-11-19T10:00:47Z") },
  ]);

  assert.deepEqual(sequence.map(({ pageKey, durationSeconds, clickKeys }) => ({
    pageKey,
    durationSeconds,
    clickKeys,
  })), [
    { pageKey: "home", durationSeconds: 30, clickKeys: ["metro"] },
    { pageKey: "metro", durationSeconds: 15, clickKeys: [] },
  ]);
});

test("validates the new country, click, duration, and paginated session report shape", () => {
  const report = GetAdminAnalyticsResponse.safeParse({
    range: "yesterday",
    registrationsComplete: true,
    metrics: {
      registeredUsers: 0,
      visitors: 0,
      todayVisitors: 0,
      weekVisitors: 0,
      monthVisitors: 0,
      returningVisitors: 0,
      pageViews: 0,
      sessions: 0,
      activeSessions: 0,
      averageSessionSeconds: 0,
      bounceRate: 0,
      newRegistrations: 0,
      subscriptionStatus: "not_configured",
      linkClicks: 0,
      passwordValuesStored: false,
    },
    daily: [{
      day: "2026-11-19",
      visitors: 0,
      sessions: 0,
      pageViews: 0,
      linkClicks: 0,
      averageSessionSeconds: 0,
      registrations: 0,
    }],
    topPages: [],
    pagePerformance: [],
    topFeatures: [],
    sources: [],
    devices: [],
    browsers: [],
    activePages: [],
    recentEvents: [],
    countries: [{ key: "unknown", count: 0 }],
    topLinkClicks: [],
    sessions: [{
      sessionId: "a1b2c3d4e5f6",
      countryCode: null,
      startedAt: "2026-11-19T10:00:00.000Z",
      durationSeconds: 0,
      pageSequence: [],
    }],
    sessionTotal: 1,
    sessionPage: 1,
    sessionPageSize: 25,
  });

  assert.equal(report.success, true);
});
