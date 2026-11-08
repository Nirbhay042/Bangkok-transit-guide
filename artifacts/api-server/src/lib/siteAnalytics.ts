import { createHash } from "node:crypto";

export const ANALYTICS_RETENTION_DAYS = 90;

export function hashAnalyticsId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function getBangkokDateKey(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getBangkokDayStart(value: Date): Date {
  const dayKey = getBangkokDateKey(value);
  return new Date(`${dayKey}T00:00:00+07:00`);
}
