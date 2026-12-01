import assert from "node:assert/strict";
import test from "node:test";
import { legacyIdentityEmailHash } from "../src/lib/firebaseIdentityPolicy.ts";

test("legacy email mapping normalizes case and surrounding whitespace", () => {
  assert.equal(
    legacyIdentityEmailHash("  Traveler@Example.com ", "stable-secret"),
    legacyIdentityEmailHash("traveler@example.com", "stable-secret"),
  );
});

test("legacy email mapping is keyed so hashes cannot be compared across environments", () => {
  assert.notEqual(
    legacyIdentityEmailHash("traveler@example.com", "development-secret"),
    legacyIdentityEmailHash("traveler@example.com", "production-secret"),
  );
});

test("legacy email mapping rejects empty email or secret values", () => {
  assert.throws(
    () => legacyIdentityEmailHash(" ", "stable-secret"),
    /verified email and stable identity secret/,
  );
  assert.throws(
    () => legacyIdentityEmailHash("traveler@example.com", ""),
    /verified email and stable identity secret/,
  );
});
