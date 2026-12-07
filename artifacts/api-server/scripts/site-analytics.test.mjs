import assert from "node:assert/strict";
import test from "node:test";

const {
  getBangkokDateKey,
  hashAnalyticsId,
  normalizeAnalyticsCountryCode,
  parseAnalyticsDateParam,
  getBangkokMonthStart,
} = await import("../src/lib/siteAnalytics.ts");
const {
  bangkokDateKey,
  hasOnlyAggregateAnalyticsFields,
  isConsistentAggregateAnalyticsEvent,
  isReportableAggregateCount,
  normalizeAggregateAnalyticsDays,
  shiftDateKey,
} = await import("../src/lib/aggregateAnalyticsPolicy.ts");
const {
  GetAdminAggregateAnalyticsQueryParams,
  GetAdminAggregateAnalyticsResponse,
  RecordSiteAnalyticsEventBody,
} = await import("../../../lib/api-zod/src/generated/api.ts");

test("uses Bangkok calendar days and moves safely across month boundaries", () => {
  assert.equal(getBangkokDateKey(new Date("2026-11-08T16:59:00.000Z")), "2026-11-08");
  assert.equal(getBangkokDateKey(new Date("2026-11-08T17:00:00.000Z")), "2026-11-09");
  assert.equal(bangkokDateKey(new Date("2026-11-08T17:00:00.000Z")), "2026-11-09");
  assert.equal(shiftDateKey("2026-12-01", -1), "2026-11-30");
  assert.equal(getBangkokMonthStart(new Date("2026-11-20T08:00:00.000Z")).toISOString(), "2026-10-31T17:00:00.000Z");
});

test("normalizes only valid two-letter country codes", () => {
  assert.equal(normalizeAnalyticsCountryCode("us"), "US");
  assert.equal(normalizeAnalyticsCountryCode(" TH "), "TH");
  assert.equal(normalizeAnalyticsCountryCode(undefined), null);
  assert.equal(normalizeAnalyticsCountryCode("ZZ"), null);
  assert.equal(normalizeAnalyticsCountryCode("USA"), null);
  assert.equal(normalizeAnalyticsCountryCode("US; city=Boston"), null);
});

test("accepts only allowlisted aggregate page and feature events", () => {
  const pageView = RecordSiteAnalyticsEventBody.safeParse({
    eventType: "page_view",
    pageKey: "home",
  });
  assert.equal(pageView.success, true);
  if (pageView.success) assert.deepEqual(pageView.data, {
    eventType: "page_view",
    pageKey: "home",
  });
  const featureUse = RecordSiteAnalyticsEventBody.safeParse({
    eventType: "feature_use",
    pageKey: "metro",
    featureKey: "metro_route",
  });
  assert.equal(featureUse.success, true);
  if (featureUse.success) assert.deepEqual(featureUse.data, {
    eventType: "feature_use",
    pageKey: "metro",
    featureKey: "metro_route",
  });
  const invalidPageView = RecordSiteAnalyticsEventBody.safeParse({
    eventType: "page_view",
    pageKey: "home",
    featureKey: "metro_route",
  });
  assert.equal(invalidPageView.success, true);
  if (invalidPageView.success) assert.equal(isConsistentAggregateAnalyticsEvent(invalidPageView.data), false);
  const invalidFeatureUse = RecordSiteAnalyticsEventBody.safeParse({
    eventType: "feature_use",
    pageKey: "metro",
  });
  assert.equal(invalidFeatureUse.success, true);
  if (invalidFeatureUse.success) assert.equal(isConsistentAggregateAnalyticsEvent(invalidFeatureUse.data), false);
  assert.equal(RecordSiteAnalyticsEventBody.safeParse({
    eventType: "page_duration",
    pageKey: "home",
  }).success, false);
});

test("rejects visitor, session, URL, and other unapproved payload fields", () => {
  const base = { eventType: "page_view", pageKey: "home" };
  assert.equal(hasOnlyAggregateAnalyticsFields(base), true);
  assert.equal(hasOnlyAggregateAnalyticsFields({ ...base, visitorId: "visitor" }), false);
  assert.equal(hasOnlyAggregateAnalyticsFields({ ...base, sessionId: "session" }), false);
  assert.equal(hasOnlyAggregateAnalyticsFields({ ...base, url: "/private?search=secret" }), false);
  assert.equal(hasOnlyAggregateAnalyticsFields({ ...base, linkKey: "home-to-metro" }), false);
  assert.equal(hasOnlyAggregateAnalyticsFields(null), false);
});

test("hides small breakdown cells below five", () => {
  assert.equal(isReportableAggregateCount(0), false);
  assert.equal(isReportableAggregateCount(4), false);
  assert.equal(isReportableAggregateCount(5), true);
  assert.equal(isReportableAggregateCount(Number.NaN), false);
});

test("validates aggregate analytics query and response shapes", () => {
  assert.equal(GetAdminAggregateAnalyticsQueryParams.safeParse({ days: normalizeAggregateAnalyticsDays("30") }).success, true);
  assert.equal(GetAdminAggregateAnalyticsQueryParams.safeParse({ days: normalizeAggregateAnalyticsDays("45") }).success, false);

  const report = GetAdminAggregateAnalyticsResponse.safeParse({
    days: 30,
    fromDay: "2026-11-01",
    throughDay: "2026-11-30",
    pageViews: 22,
    featureUses: 7,
    countries: [{ countryCode: "TH", pageViews: 22 }],
    pages: [{ pageKey: "home", views: 22 }],
    features: [{ pageKey: "metro", featureKey: "metro_route", uses: 7 }],
  });
  assert.equal(report.success, true);
});

test("keeps legacy deletion identifiers hashed and validates submitted date ranges", () => {
  const visitorId = "2b8c9550-7c78-4fcb-b312-fd31136538d4";
  assert.match(hashAnalyticsId(visitorId), /^[a-f0-9]{64}$/);
  assert.notEqual(hashAnalyticsId(visitorId), visitorId);
  assert.equal(parseAnalyticsDateParam("2026-11-20")?.toISOString(), "2026-11-20T00:00:00.000Z");
  assert.equal(parseAnalyticsDateParam("2026-02-30"), null);
  assert.equal(parseAnalyticsDateParam("2026/11/20"), null);
  assert.equal(parseAnalyticsDateParam(undefined), undefined);
});
