import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveAdminSecurityTimeWindow,
  safeAdminRequestReference,
} from "../src/lib/adminSecurityReport.ts";

const now = new Date("2026-11-20T05:00:00.000Z"); // 12:00 Bangkok

test("security report presets use Bangkok calendar boundaries", () => {
  const today = resolveAdminSecurityTimeWindow({ range: "today" }, now);
  assert.equal(today.start.toISOString(), "2026-11-19T17:00:00.000Z");
  assert.equal(today.end.toISOString(), now.toISOString());
  assert.equal(today.startDate, "2026-11-20");
  assert.equal(today.endDate, "2026-11-20");

  const yesterday = resolveAdminSecurityTimeWindow({ range: "yesterday" }, now);
  assert.equal(yesterday.start.toISOString(), "2026-11-18T17:00:00.000Z");
  assert.equal(yesterday.end.toISOString(), "2026-11-19T17:00:00.000Z");
  assert.equal(yesterday.startDate, "2026-11-19");
  assert.equal(yesterday.endDate, "2026-11-19");

  const week = resolveAdminSecurityTimeWindow({ range: "7d" }, now);
  assert.equal(week.startDate, "2026-11-14");
  assert.equal(week.endDate, "2026-11-20");
});

test("custom security report dates are inclusive and limited to 90 days", () => {
  const valid = resolveAdminSecurityTimeWindow({
    range: "custom",
    startDate: new Date("2026-11-01T00:00:00.000Z"),
    endDate: new Date("2026-11-02T00:00:00.000Z"),
  }, now);
  assert.equal(valid.start.toISOString(), "2026-10-31T17:00:00.000Z");
  assert.equal(valid.end.toISOString(), "2026-11-02T17:00:00.000Z");

  assert.equal(resolveAdminSecurityTimeWindow({
    range: "custom",
    startDate: new Date("2026-08-01T00:00:00.000Z"),
    endDate: new Date("2026-11-01T00:00:00.000Z"),
  }, now), null);
  assert.equal(resolveAdminSecurityTimeWindow({
    range: "custom",
    startDate: new Date("2026-11-21T00:00:00.000Z"),
    endDate: new Date("2026-11-21T00:00:00.000Z"),
  }, now), null);
  assert.equal(resolveAdminSecurityTimeWindow({ range: "custom" }, now), null);
});

test("only UUID request references are eligible for display", () => {
  const id = "c1d2e3f4-a5b6-47c8-9d01-23456789abcd";
  assert.equal(safeAdminRequestReference(id), id);
  assert.equal(safeAdminRequestReference("admin@example.com"), null);
  assert.equal(safeAdminRequestReference("x-request-id: personal-data"), null);
  assert.equal(safeAdminRequestReference(null), null);
});
