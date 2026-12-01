import assert from "node:assert/strict";
import test from "node:test";
import { canonicalRedirectForHost, CANONICAL_SITE_ORIGIN } from "../src/lib/canonicalDomain.ts";

test("published Replit alias redirects to the canonical .com and preserves paths", () => {
  assert.equal(
    canonicalRedirectForHost(
      "BangkokTransitGuide.replit.app",
      "/guide/metro?line=blue",
      true,
    ),
    `${CANONICAL_SITE_ORIGIN}/guide/metro?line=blue`,
  );
});

test("canonical .com and preview hosts are not redirected", () => {
  assert.equal(canonicalRedirectForHost("bangkoktransitguide.com", "/", true), null);
  assert.equal(canonicalRedirectForHost("preview.replit.dev", "/", true), null);
  assert.equal(
    canonicalRedirectForHost("bangkoktransitguide.replit.app", "/", false),
    null,
  );
});

test("legacy admin routes stay on the old host until Search Console is migrated", () => {
  assert.equal(
    canonicalRedirectForHost("bangkoktransitguide.replit.app", "/admin?tab=intelligence", true),
    null,
  );
  assert.equal(
    canonicalRedirectForHost(
      "bangkoktransitguide.replit.app",
      "/api/admin/search-console/callback?code=sample&state=sample",
      true,
    ),
    null,
  );
});

test("unsafe or malformed paths fall back to the canonical homepage", () => {
  assert.equal(
    canonicalRedirectForHost("bangkoktransitguide.replit.app", "//example.org/path", true),
    `${CANONICAL_SITE_ORIGIN}/`,
  );
  assert.equal(
    canonicalRedirectForHost("bangkoktransitguide.replit.app", "/\\example.org/path", true),
    `${CANONICAL_SITE_ORIGIN}/`,
  );
});
