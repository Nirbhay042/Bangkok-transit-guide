import assert from "node:assert/strict";
import test from "node:test";
import {
  createSearchConsoleOAuthState,
  dateKeyDaysAgo,
  decryptSearchConsoleSecret,
  encryptSearchConsoleSecret,
  isExpectedSearchConsoleProperty,
  summarizeSearchConsoleRows,
  verifySearchConsoleOAuthState,
} from "../src/lib/adminSearchConsolePolicy.ts";

const secret = "a-long-session-secret-used-only-for-policy-tests";

test("Search Console OAuth state is signed, time-limited, and bound to an admin id", () => {
  const issuedAt = 1_800_000_000_000;
  const state = createSearchConsoleOAuthState("admin_123", secret, issuedAt);

  assert.equal(verifySearchConsoleOAuthState(state, secret, issuedAt)?.userId, "admin_123");
  assert.equal(verifySearchConsoleOAuthState(`${state}x`, secret, issuedAt), null);
  assert.equal(verifySearchConsoleOAuthState(state, `${secret}different`, issuedAt), null);
  assert.equal(verifySearchConsoleOAuthState(state, secret, issuedAt + 11 * 60 * 1000), null);
});

test("Search Console credentials encrypt and decrypt, and ciphertext cannot be tampered with", () => {
  const encrypted = encryptSearchConsoleSecret("refresh-token-value", secret);
  assert.notEqual(encrypted.ciphertext, Buffer.from("refresh-token-value").toString("base64url"));
  assert.equal(decryptSearchConsoleSecret(encrypted, secret), "refresh-token-value");
  assert.throws(
    () => decryptSearchConsoleSecret({ ...encrypted, ciphertext: `${encrypted.ciphertext}x` }, secret),
  );
});

test("only the verified Bangkok Transit Guide URL-prefix property is accepted", () => {
  assert.equal(isExpectedSearchConsoleProperty("https://bangkoktransitguide.replit.app/"), true);
  assert.equal(isExpectedSearchConsoleProperty("https://BangkokTransitGuide.replit.app/"), true);
  assert.equal(isExpectedSearchConsoleProperty("https://other.example/"), false);
  assert.equal(isExpectedSearchConsoleProperty("https://bangkoktransitguide.replit.app/admin"), false);
  assert.equal(isExpectedSearchConsoleProperty("http://bangkoktransitguide.replit.app/"), false);
});

test("Search Console report totals use impression-weighted average position", () => {
  assert.deepEqual(summarizeSearchConsoleRows([
    { clicks: 2, impressions: 10, position: 4 },
    { clicks: 3, impressions: 30, position: 8 },
  ]), {
    clicks: 5,
    impressions: 40,
    ctr: 0.125,
    averagePosition: 7,
  });
  assert.equal(summarizeSearchConsoleRows([]).averagePosition, null);
});

test("Search Console reporting dates are stable UTC calendar days", () => {
  assert.equal(dateKeyDaysAgo(0, new Date("2026-11-15T23:59:00.000Z")), "2026-11-15");
  assert.equal(dateKeyDaysAgo(3, new Date("2026-11-15T23:59:00.000Z")), "2026-11-12");
});
