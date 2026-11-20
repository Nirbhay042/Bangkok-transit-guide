import { createHash } from "node:crypto";

export const ANALYTICS_RETENTION_DAYS = 90;

export function hashAnalyticsId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeAnalyticsCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "ZZ" || code === "XX") return null;
  return code;
}

export function parseAnalyticsDateParam(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

export interface AnalyticsJourneyEvent {
  eventType: string;
  pageKey: string | null;
  featureKey: string | null;
  linkKey: string | null;
  durationSeconds: number | null;
  createdAt: Date;
}

export interface AnalyticsPageVisit {
  pageKey: string;
  visitedAt: Date;
  durationSeconds: number;
  clickKeys: string[];
}

export function buildAnalyticsPageSequence(events: AnalyticsJourneyEvent[]): AnalyticsPageVisit[] {
  const journey: AnalyticsPageVisit[] = [];
  for (const event of events) {
    if (event.eventType === "page_view" && event.pageKey) {
      journey.push({
        pageKey: event.pageKey,
        visitedAt: event.createdAt,
        durationSeconds: 0,
        clickKeys: [],
      });
    } else if (event.eventType === "page_duration" && event.pageKey) {
      const visit = [...journey].reverse().find((item) => item.pageKey === event.pageKey);
      if (visit) {
        visit.durationSeconds = Math.min(
          60 * 60,
          visit.durationSeconds + (event.durationSeconds ?? 0),
        );
      }
    } else if (event.eventType === "link_click" && event.pageKey && event.linkKey) {
      const visit = [...journey].reverse().find((item) => item.pageKey === event.pageKey);
      if (visit) visit.clickKeys.push(event.linkKey);
    } else if (event.eventType === "button_click" && event.pageKey && event.featureKey) {
      const visit = [...journey].reverse().find((item) => item.pageKey === event.pageKey);
      if (visit) visit.clickKeys.push(event.featureKey);
    }
  }
  return journey;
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

export function getBangkokMonthStart(value: Date, monthOffset = 0): Date {
  const [year, month] = getBangkokDateKey(value).slice(0, 7).split("-").map(Number);
  const absoluteMonth = year * 12 + month - 1 + monthOffset;
  const targetYear = Math.floor(absoluteMonth / 12);
  const targetMonth = ((absoluteMonth % 12) + 12) % 12;
  return new Date(Date.UTC(targetYear, targetMonth, 1) - 7 * 60 * 60 * 1000);
}
