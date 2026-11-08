import assert from "node:assert/strict";
import test from "node:test";

const {
  getBangkokDateKey,
  getBangkokDayStart,
  hashAnalyticsId,
} = await import("../src/lib/siteAnalytics.ts");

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
