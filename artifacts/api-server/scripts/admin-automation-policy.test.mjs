import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAutomationNextDueAt,
  isAutomationDue,
  isValidAutomationId,
} from "../src/lib/adminAutomationPolicy.ts";

test("automation schedules are dormant until explicitly enabled", () => {
  const createdAt = new Date("2026-11-10T00:00:00.000Z");
  assert.equal(calculateAutomationNextDueAt({
    enabled: false,
    frequency: "daily",
    createdAt,
    lastRunAt: null,
  }), null);
});

test("daily and weekly schedules calculate their next due time from last run", () => {
  const lastRunAt = new Date("2026-11-10T00:00:00.000Z");
  assert.equal(calculateAutomationNextDueAt({
    enabled: true,
    frequency: "daily",
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    lastRunAt,
  })?.toISOString(), "2026-11-11T00:00:00.000Z");
  assert.equal(calculateAutomationNextDueAt({
    enabled: true,
    frequency: "weekly",
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    lastRunAt,
  })?.toISOString(), "2026-11-17T00:00:00.000Z");
});

test("due checks respect disabled schedules and exact schedule boundaries", () => {
  const now = new Date("2026-11-11T00:00:00.000Z");
  const daily = {
    enabled: true,
    frequency: "daily",
    createdAt: new Date("2026-11-10T00:00:00.000Z"),
    lastRunAt: null,
  };
  assert.equal(isAutomationDue(daily, now), true);
  assert.equal(isAutomationDue({ ...daily, enabled: false }, now), false);
  assert.equal(isAutomationDue({ ...daily, createdAt: new Date("2026-11-10T00:00:01.000Z") }, now), false);
  assert.equal(isAutomationDue({ ...daily, frequency: "weekly" }, now), false);
});

test("automation IDs accept UUIDs and reject malformed path values", () => {
  assert.equal(isValidAutomationId("7bcd5e17-c9ab-4cf1-83a2-33d5f35f90de"), true);
  assert.equal(isValidAutomationId("../admin"), false);
  assert.equal(isValidAutomationId("00000000-0000-0000-0000-000000000000"), false);
});
