const EVENT_FIELDS = new Set(["eventType", "pageKey", "featureKey"]);
export const ANALYTICS_MINIMUM_REPORT_COUNT = 5;

export function bangkokDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function shiftDateKey(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function hasOnlyAggregateAnalyticsFields(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.keys(value).every((key) => EVENT_FIELDS.has(key));
}

export function isConsistentAggregateAnalyticsEvent(event: {
  eventType: string;
  featureKey?: unknown;
}): boolean {
  return (event.eventType === "feature_use") === Boolean(event.featureKey);
}

export function isReportableAggregateCount(value: number): boolean {
  return Number.isFinite(value) && value >= ANALYTICS_MINIMUM_REPORT_COUNT;
}

export function normalizeAggregateAnalyticsDays(value: unknown): unknown {
  return typeof value === "string" && /^(7|30|90)$/.test(value) ? Number(value) : value;
}
