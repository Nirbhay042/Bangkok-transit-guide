import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { apiRouteLabel, contentLengthBytes } from "../src/lib/apiMetricPolicy.ts";

test("API metrics keep route templates, not request identifiers or query strings", () => {
  assert.equal(apiRouteLabel("/admin/users/:userId/profile"), "/api/admin/users/:userId/profile");
  assert.equal(apiRouteLabel("/api/healthz"), "/api/healthz");
  assert.equal(apiRouteLabel(undefined), "/api/:unmatched");
  assert.equal(apiRouteLabel("/users/person@example.com"), "/api/:unmatched");
  assert.equal(apiRouteLabel("/search?q=private"), "/api/:unmatched");
  assert.equal(apiRouteLabel("/" + "x".repeat(240)), "/api/:unmatched");
});

test("byte metrics ignore invalid lengths and bound attacker-provided headers", () => {
  assert.equal(contentLengthBytes("123"), 123);
  assert.equal(contentLengthBytes(undefined), 0);
  assert.equal(contentLengthBytes("-5"), 0);
  assert.equal(contentLengthBytes("NaN"), 0);
  assert.equal(contentLengthBytes("Infinity"), 0);
  assert.equal(contentLengthBytes("100000000000000"), 1_000_000_000);
});

test("API metric persistence batches the existing per-minute buckets once per minute", async () => {
  const source = await readFile(new URL("../src/lib/apiMonitoring.ts", import.meta.url), "utf8");
  assert.match(source, /const API_METRIC_FLUSH_INTERVAL_MS = 60_000/);
  assert.match(source, /setInterval\(\(\) => void flushApiMetrics\(\), API_METRIC_FLUSH_INTERVAL_MS\)/);
});
