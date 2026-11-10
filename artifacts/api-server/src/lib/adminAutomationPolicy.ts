export type AutomationScheduleFields = {
  enabled: boolean;
  frequency: "daily" | "weekly" | "monthly";
  createdAt: Date;
  lastRunAt: Date | null;
};

export function analyticsReportPeriodDays(frequency: AutomationScheduleFields["frequency"]): number {
  if (frequency === "daily") return 1;
  if (frequency === "weekly") return 7;
  return 30;
}

export function isValidAutomationId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function calculateAutomationNextDueAt(automation: AutomationScheduleFields): Date | null {
  if (!automation.enabled) return null;
  const intervalMs = automation.frequency === "daily"
    ? 24 * 60 * 60_000
    : automation.frequency === "weekly"
      ? 7 * 24 * 60 * 60_000
      : 30 * 24 * 60 * 60_000;
  return new Date((automation.lastRunAt ?? automation.createdAt).getTime() + intervalMs);
}

export function isAutomationDue(
  automation: AutomationScheduleFields,
  now: Date,
): boolean {
  const dueAt = calculateAutomationNextDueAt(automation);
  return dueAt !== null && dueAt.getTime() <= now.getTime();
}
