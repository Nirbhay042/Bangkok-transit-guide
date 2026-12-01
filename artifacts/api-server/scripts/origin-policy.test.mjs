import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "production";
process.env.ALLOWED_ORIGINS = "https://preview.example.com,https://preview.example.com/path";
process.env.REPLIT_DOMAINS = "bangkok-staging.replit.app";
delete process.env.REPLIT_DEV_DOMAIN;

const { isAllowedApiRequestOrigin, isAllowedOrigin } = await import("../src/lib/originPolicy.ts");

test("allows the canonical published site", () => {
  assert.equal(isAllowedOrigin("https://bangkoktransitguide.com"), true);
  assert.equal(isAllowedOrigin("https://BANGKOKTRANSITGUIDE.COM"), true);
  assert.equal(isAllowedOrigin("https://bangkoktransitguide.replit.app"), true);
});

test("allows explicitly configured preview origins", () => {
  assert.equal(isAllowedOrigin("https://preview.example.com"), true);
  assert.equal(isAllowedOrigin("https://bangkok-staging.replit.app"), true);
});

test("does not allow lookalike or malformed origins", () => {
  assert.equal(isAllowedOrigin("https://bangkoktransitguide.com.attacker.invalid"), false);
  assert.equal(isAllowedOrigin("not-an-origin"), false);
  assert.equal(isAllowedOrigin("null"), false);
});

test("blocks cross-site unsafe API methods before route handlers", () => {
  assert.equal(isAllowedApiRequestOrigin("POST", "https://attacker.invalid", "cross-site"), false);
  assert.equal(isAllowedApiRequestOrigin("DELETE", "null", "cross-site"), false);
  assert.equal(isAllowedApiRequestOrigin("PATCH", null, "cross-site"), false);
});

test("allows safe methods and requests from approved origins", () => {
  assert.equal(isAllowedApiRequestOrigin("GET", "https://attacker.invalid", "cross-site"), true);
  assert.equal(isAllowedApiRequestOrigin("POST", "https://bangkoktransitguide.com", "same-origin"), true);
  assert.equal(isAllowedApiRequestOrigin("PUT", null, null), true);
});
