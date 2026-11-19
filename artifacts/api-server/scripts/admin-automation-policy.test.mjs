import assert from "node:assert/strict";
import test from "node:test";
import {
  analyticsReportPeriodDays,
  calculateAutomationNextDueAt,
  isAutomationDue,
  isValidAutomationId,
} from "../src/lib/adminAutomationPolicy.ts";
import {
  canApproveAdminWorkflow,
  isWorkflowApprovalComplete,
  reconcileAdminAlerts,
  shouldApplyApprovedWorkflowAction,
  updateAdminAlertReview,
} from "../src/lib/adminPhase3Policy.ts";
import { compareMetricPeriods } from "../src/lib/adminIntelligence.ts";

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
  assert.equal(calculateAutomationNextDueAt({
    enabled: true,
    frequency: "monthly",
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    lastRunAt,
  })?.toISOString(), "2026-12-10T00:00:00.000Z");
});

test("scheduled analytics reports use explicitly labeled 1, 7, or 30 day windows", () => {
  assert.equal(analyticsReportPeriodDays("daily"), 1);
  assert.equal(analyticsReportPeriodDays("weekly"), 7);
  assert.equal(analyticsReportPeriodDays("monthly"), 30);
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
  assert.equal(isAutomationDue({ ...daily, frequency: "monthly" }, now), false);
});

test("automation IDs accept UUIDs and reject malformed path values", () => {
  assert.equal(isValidAutomationId("7bcd5e17-c9ab-4cf1-83a2-33d5f35f90de"), true);
  assert.equal(isValidAutomationId("../admin"), false);
  assert.equal(isValidAutomationId("00000000-0000-0000-0000-000000000000"), false);
});

test("admin alert history deduplicates active alerts and resolves cleared rules", () => {
  const rule = {
    key: "rate_limit_spike",
    category: "security",
    title: "Rate-limit spike",
    severity: "warning",
    active: true,
    currentValue: 30,
    threshold: 10,
    unit: " requests",
    summary: "Aggregate HTTP 429 volume is unusually high.",
  };
  const now = new Date("2026-11-11T00:00:00.000Z");
  const first = reconcileAdminAlerts([], [rule], now, () => "alert-1", true);
  assert.equal(first.alerts.length, 1);
  assert.equal(first.newlyTriggered.length, 1);
  assert.equal(first.alerts[0].delivery, "pending");
  assert.equal(first.alerts[0].reviewStatus, "needs_review");

  const second = reconcileAdminAlerts(first.alerts, [{ ...rule, currentValue: 40 }], new Date(now.getTime() + 1000), () => "alert-2", true);
  assert.equal(second.alerts.length, 1);
  assert.equal(second.newlyTriggered.length, 0);
  assert.equal(second.alerts[0].currentValue, 40);

  const cleared = reconcileAdminAlerts(second.alerts, [{ ...rule, active: false }], new Date(now.getTime() + 2000), () => "alert-3", true);
  assert.equal(cleared.alerts[0].state, "resolved");
  assert.ok(cleared.alerts[0].resolvedAt);
});

test("security alerts stay signals until an admin reviews or confirms them", () => {
  const rule = {
    key: "rate_limit_spike",
    category: "security",
    title: "Rate-limit spike",
    severity: "warning",
    active: true,
    currentValue: 30,
    threshold: 10,
    unit: " requests",
    summary: "Aggregate HTTP 429 volume is unusually high.",
  };
  const alert = reconcileAdminAlerts([], [rule], new Date("2026-11-11T00:00:00.000Z"), () => "alert-1", true).alerts[0];
  const reviewedAt = new Date("2026-11-11T01:00:00.000Z");
  const reviewed = updateAdminAlertReview(alert, "reviewed_signal", reviewedAt, "admin-1");
  assert.equal(reviewed.reviewStatus, "reviewed_signal");
  assert.equal(reviewed.confirmedAt, null);
  assert.equal(reviewed.acknowledgedAt, reviewedAt.toISOString());

  const confirmedAt = new Date("2026-11-11T02:00:00.000Z");
  const confirmed = updateAdminAlertReview(reviewed, "confirmed_incident", confirmedAt, "admin-2");
  assert.equal(confirmed.reviewStatus, "confirmed_incident");
  assert.equal(confirmed.confirmedAt, confirmedAt.toISOString());
  assert.equal(updateAdminAlertReview(confirmed, "reviewed_signal", new Date(), "admin-3"), confirmed);
});

test("approval steps require distinct admins and stop at configured count", () => {
  const base = { requesterId: "admin-1", actorId: "admin-2", approverIds: [], requiredSteps: 2, completedSteps: 0 };
  assert.equal(canApproveAdminWorkflow(base), true);
  assert.equal(canApproveAdminWorkflow({ ...base, actorId: "admin-1" }), false);
  assert.equal(canApproveAdminWorkflow({ ...base, actorId: "admin-2", approverIds: ["admin-2"], completedSteps: 1 }), false);
  assert.equal(isWorkflowApprovalComplete({ requiredSteps: 2, completedSteps: 2 }), true);
});

test("approved workflow actions apply once, only after every approval", () => {
  const workflow = {
    hasAction: true,
    status: "approved",
    requiredSteps: 2,
    completedSteps: 2,
    appliedAt: null,
  };
  assert.equal(shouldApplyApprovedWorkflowAction({ ...workflow, status: "pending" }), false);
  assert.equal(shouldApplyApprovedWorkflowAction({ ...workflow, completedSteps: 1 }), false);
  assert.equal(shouldApplyApprovedWorkflowAction(workflow), true);
  assert.equal(shouldApplyApprovedWorkflowAction({ ...workflow, appliedAt: "2026-11-10T00:00:00.000Z" }), false);
  assert.equal(shouldApplyApprovedWorkflowAction({ ...workflow, hasAction: false }), false);
});

test("aggregate security anomaly comparisons require a baseline and meaningful increase", () => {
  assert.equal(compareMetricPeriods(60, 20, 10).status, "spike");
  assert.equal(compareMetricPeriods(20, 10, 10).status, "normal");
  assert.equal(compareMetricPeriods(60, 8, 10).status, "insufficient-data");
});
