import test from "node:test";
import assert from "node:assert/strict";
import { getUserDeletionBlock } from "../src/lib/adminUserDeletionPolicy.ts";

const validInput = {
  actorUserId: "user_admin",
  targetUserId: "user_traveler",
  targetEmail: "traveler@example.com",
  confirmation: "traveler@example.com",
  targetIsAdmin: false,
};

test("account deletion requires the target email as explicit confirmation", () => {
  assert.equal(getUserDeletionBlock({ ...validInput, confirmation: "" })?.status, 400);
  assert.equal(getUserDeletionBlock({ ...validInput, confirmation: "other@example.com" })?.status, 400);
  assert.equal(getUserDeletionBlock({ ...validInput, confirmation: "TRAVELER@example.com" }), null);
});

test("account deletion blocks self-deletion and administrator accounts", () => {
  assert.equal(getUserDeletionBlock({
    ...validInput,
    actorUserId: "user_traveler",
  })?.status, 409);
  assert.equal(getUserDeletionBlock({
    ...validInput,
    targetIsAdmin: true,
  })?.status, 409);
});

test("account deletion fails closed if the identity has no email", () => {
  assert.equal(getUserDeletionBlock({
    ...validInput,
    targetEmail: null,
  })?.status, 400);
});
