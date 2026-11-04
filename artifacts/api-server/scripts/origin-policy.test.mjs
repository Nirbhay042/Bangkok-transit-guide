import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "production";
process.env.ALLOWED_ORIGINS = "https://preview.example.com,https://preview.example.com/path";
process.env.REPLIT_DOMAINS = "bangkok-staging.replit.app";
delete process.env.REPLIT_DEV_DOMAIN;

const { isAllowedOrigin } = await import("../src/lib/originPolicy.ts");

test("allows the canonical published site", () => {
  assert.equal(isAllowedOrigin("https://bangkoktransitguide.replit.app"), true);
  assert.equal(isAllowedOrigin("https://BANGKOKTRANSITGUIDE.REPLIT.APP"), true);
});

test("allows explicitly configured preview origins", () => {
  assert.equal(isAllowedOrigin("https://preview.example.com"), true);
  assert.equal(isAllowedOrigin("https://bangkok-staging.replit.app"), true);
});

test("does not allow lookalike or malformed origins", () => {
  assert.equal(isAllowedOrigin("https://bangkoktransitguide.replit.app.attacker.invalid"), false);
  assert.equal(isAllowedOrigin("not-an-origin"), false);
  assert.equal(isAllowedOrigin("null"), false);
});
