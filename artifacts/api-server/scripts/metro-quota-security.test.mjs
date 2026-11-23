import test from "node:test";
import assert from "node:assert/strict";
import {
  createSignedMetroVisitorId,
  getBangkokUsageDate,
  getMetroUsageDecision,
  getMetroUsageRetentionCutoff,
  getNextBangkokMidnight,
  hashMetroIdentity,
  hashMetroSubject,
  verifySignedMetroVisitorId,
} from "../src/lib/metroQuotaSecurity.ts";

test("Metro visitor identifiers are signed and tampering is rejected", () => {
  const created = createSignedMetroVisitorId("test-session-secret");
  assert.equal(verifySignedMetroVisitorId(created.cookieValue, "test-session-secret"), created.id);
  assert.equal(verifySignedMetroVisitorId(created.cookieValue, "different-secret"), null);
  assert.equal(verifySignedMetroVisitorId(`${created.cookieValue}x`, "test-session-secret"), null);
  assert.equal(verifySignedMetroVisitorId("not-a-signed-id", "test-session-secret"), null);
});

test("Metro quota identifiers are pseudonymous and separated by subject type", () => {
  const first = hashMetroSubject("account", "user-1", "test-session-secret");
  assert.equal(first, hashMetroSubject("account", "user-1", "test-session-secret"));
  assert.notEqual(first, hashMetroSubject("visitor", "user-1", "test-session-secret"));
  assert.notEqual(first, hashMetroSubject("account", "user-2", "test-session-secret"));
  assert.equal(hashMetroIdentity([first, "visitor-hash"], "secret"), hashMetroIdentity(["visitor-hash", first], "secret"));
});

test("Metro usage dates and resets follow Bangkok midnight", () => {
  assert.equal(getBangkokUsageDate(new Date("2026-11-24T16:59:00.000Z")), "2026-11-24");
  assert.equal(getBangkokUsageDate(new Date("2026-11-24T17:00:00.000Z")), "2026-11-25");
  assert.equal(getNextBangkokMidnight("2026-11-24").toISOString(), "2026-11-24T17:00:00.000Z");
  assert.equal(getMetroUsageRetentionCutoff("2026-11-24"), "2026-08-27");
});

test("Metro quota counts each accepted calculation and unlocks only verified premium", () => {
  assert.deepEqual(getMetroUsageDecision(0, false), {
    allowed: true, premium: false, used: 1, remaining: 4,
  });
  assert.deepEqual(getMetroUsageDecision(4, false), {
    allowed: true, premium: false, used: 5, remaining: 0,
  });
  assert.deepEqual(getMetroUsageDecision(5, false), {
    allowed: false, premium: false, used: 5, remaining: 0,
  });
  assert.deepEqual(getMetroUsageDecision(5, true), {
    allowed: true, premium: true, used: 0, remaining: null,
  });
});
