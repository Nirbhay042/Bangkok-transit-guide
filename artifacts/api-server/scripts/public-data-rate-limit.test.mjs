import assert from "node:assert/strict";
import test from "node:test";
import { getPublicDataRateLimitRule } from "../src/lib/publicDataRateLimitPolicy.ts";

test("public directory and timetable reads have bounded per-IP request rates", () => {
  assert.deepEqual(getPublicDataRateLimitRule("GET", "/areas"), {
    scope: "area-directory",
    maximum: 20,
    windowMs: 60_000,
  });
  assert.deepEqual(getPublicDataRateLimitRule("GET", "/metro/lines"), {
    scope: "metro-line-directory",
    maximum: 10,
    windowMs: 60_000,
  });
  assert.deepEqual(getPublicDataRateLimitRule("GET", "/metro/timetable"), {
    scope: "metro-timetable",
    maximum: 30,
    windowMs: 60_000,
  });
  assert.deepEqual(getPublicDataRateLimitRule("GET", "/areas/sukhumvit"), {
    scope: "area-guide-detail",
    maximum: 18,
    windowMs: 60_000,
  });
});

test("unrelated routes and non-read requests are not throttled by the public-data policy", () => {
  assert.equal(getPublicDataRateLimitRule("GET", "/metro/lines/extra"), null);
  assert.equal(getPublicDataRateLimitRule("POST", "/metro/lines"), null);
  assert.equal(getPublicDataRateLimitRule("GET", "/areas/not/a/slug"), null);
  assert.equal(getPublicDataRateLimitRule("GET", "/hotels"), null);
});
