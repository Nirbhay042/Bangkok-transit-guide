import assert from "node:assert/strict";
import test from "node:test";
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
