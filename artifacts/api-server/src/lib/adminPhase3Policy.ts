export type AdminAlertSeverity = "warning" | "critical";
export type AdminAlertState = "active" | "resolved";
export type AdminAlertDelivery = "pending" | "sent" | "failed" | "not_configured";
export type AdminAlertReviewStatus = "needs_review" | "reviewed_signal" | "confirmed_incident";

export type AdminAlertRule = {
  key: string;
  category: "operations" | "security";
  title: string;
  severity: AdminAlertSeverity;
  active: boolean;
  currentValue: number | null;
  threshold: number | null;
  unit: string;
  summary: string;
};

export type AdminAlertRecord = AdminAlertRule & {
  id: string;
  state: AdminAlertState;
  firstTriggeredAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  reviewStatus: AdminAlertReviewStatus;
  reviewUpdatedAt: string | null;
  reviewUpdatedBy: string | null;
  confirmedAt: string | null;
  delivery: AdminAlertDelivery;
};

export function reconcileAdminAlerts(
  previous: AdminAlertRecord[],
  rules: AdminAlertRule[],
  now: Date,
  createId: () => string,
  deliveryConfigured: boolean,
): { alerts: AdminAlertRecord[]; newlyTriggered: AdminAlertRecord[] } {
  const timestamp = now.toISOString();
  const next = previous.map((alert) => ({ ...alert }));
  const newlyTriggered: AdminAlertRecord[] = [];
  const knownKeys = new Set<string>();

  for (const rule of rules) {
    knownKeys.add(rule.key);
    const active = next.find((alert) => alert.key === rule.key && alert.state === "active");
    if (rule.active) {
      if (active) {
        Object.assign(active, rule, { lastSeenAt: timestamp });
      } else {
        const created: AdminAlertRecord = {
          ...rule,
          id: createId(),
          state: "active",
          firstTriggeredAt: timestamp,
          lastSeenAt: timestamp,
          resolvedAt: null,
          acknowledgedAt: null,
          acknowledgedBy: null,
          reviewStatus: "needs_review",
          reviewUpdatedAt: null,
          reviewUpdatedBy: null,
          confirmedAt: null,
          delivery: deliveryConfigured ? "pending" : "not_configured",
        };
        next.unshift(created);
        newlyTriggered.push(created);
      }
    } else if (active) {
      active.state = "resolved";
      active.resolvedAt = timestamp;
      active.lastSeenAt = timestamp;
      Object.assign(active, rule);
    }
  }

  for (const alert of next) {
    if (alert.state === "active" && !knownKeys.has(alert.key)) {
      alert.state = "resolved";
      alert.resolvedAt = timestamp;
      alert.lastSeenAt = timestamp;
    }
  }

  return {
    alerts: next.slice(0, 100),
    newlyTriggered,
  };
}

export function updateAdminAlertReview(
  alert: AdminAlertRecord,
  reviewStatus: Exclude<AdminAlertReviewStatus, "needs_review">,
  now: Date,
  actorId: string,
): AdminAlertRecord {
  if (alert.reviewStatus === "confirmed_incident" && reviewStatus !== "confirmed_incident") return alert;
  const timestamp = now.toISOString();
  return {
    ...alert,
    acknowledgedAt: alert.acknowledgedAt ?? timestamp,
    acknowledgedBy: alert.acknowledgedBy ?? actorId,
    reviewStatus,
    reviewUpdatedAt: timestamp,
    reviewUpdatedBy: actorId,
    confirmedAt: reviewStatus === "confirmed_incident" ? timestamp : null,
  };
}

export function canApproveAdminWorkflow(input: {
  requesterId: string;
  actorId: string;
  approverIds: string[];
  requiredSteps: number;
  completedSteps: number;
}): boolean {
  return input.completedSteps < input.requiredSteps
    && input.actorId !== input.requesterId
    && !input.approverIds.includes(input.actorId);
}

export function isWorkflowApprovalComplete(input: {
  requiredSteps: number;
  completedSteps: number;
}): boolean {
  return input.completedSteps >= input.requiredSteps;
}

export function shouldApplyApprovedWorkflowAction(input: {
  hasAction: boolean;
  status: "pending" | "approved" | "rejected";
  requiredSteps: number;
  completedSteps: number;
  appliedAt: string | null | undefined;
}): boolean {
  return input.hasAction
    && input.status === "approved"
    && isWorkflowApprovalComplete(input)
    && !input.appliedAt;
}
