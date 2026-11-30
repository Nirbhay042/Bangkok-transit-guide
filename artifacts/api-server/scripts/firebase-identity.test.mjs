import assert from "node:assert/strict";
import test from "node:test";
import { chooseFirebaseAppUserId } from "../src/lib/firebaseIdentityPolicy.ts";

test("verified Firebase email keeps the matching existing app account id", () => {
  assert.equal(
    chooseFirebaseAppUserId({
      firebaseUid: "firebase-new-uid",
      emailVerified: true,
      clerkUserIds: ["clerk-existing-id"],
    }),
    "clerk-existing-id",
  );
});

test("Firebase-only accounts use their Firebase uid", () => {
  assert.equal(
    chooseFirebaseAppUserId({
      firebaseUid: "firebase-new-uid",
      emailVerified: true,
      clerkUserIds: [],
    }),
    "firebase-new-uid",
  );
});

test("unverified Firebase emails cannot claim a matching existing app account", () => {
  assert.equal(
    chooseFirebaseAppUserId({
      firebaseUid: "firebase-new-uid",
      emailVerified: false,
      clerkUserIds: ["clerk-existing-id"],
    }),
    "firebase-new-uid",
  );
});

test("ambiguous verified-email matches fail closed", () => {
  assert.throws(
    () =>
      chooseFirebaseAppUserId({
        firebaseUid: "firebase-new-uid",
        emailVerified: true,
        clerkUserIds: ["clerk-account-1", "clerk-account-2"],
      }),
    /More than one existing account/,
  );
});
