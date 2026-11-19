import { getBangkokDateKey, getBangkokDayStart } from "./siteAnalytics";

export type AdminSecurityReportRange = "today" | "yesterday" | "7d" | "30d" | "90d" | "custom";

export type AdminSecurityTimeWindow = {
  start: Date;
  end: Date;
  startDate: string;
  endDate: string;
};

function dateStartFromKey(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function calendarDayNumber(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function resolveAdminSecurityTimeWindow(input: {
  range: AdminSecurityReportRange;
  startDate?: Date;
  endDate?: Date;
}, now = new Date()): AdminSecurityTimeWindow | null {
  const todayStart = getBangkokDayStart(now);
  let start: Date;
  let end: Date;

  if (input.range === "custom") {
    if (!input.startDate || !input.endDate
      || Number.isNaN(input.startDate.getTime())
      || Number.isNaN(input.endDate.getTime())) return null;

    const startKey = input.startDate.toISOString().slice(0, 10);
    const endKey = input.endDate.toISOString().slice(0, 10);
    const dayCount = (calendarDayNumber(endKey) - calendarDayNumber(startKey)) / 86_400_000 + 1;
    if (dayCount < 1 || dayCount > 90) return null;
    start = getBangkokDayStart(dateStartFromKey(startKey));
    end = new Date(getBangkokDayStart(dateStartFromKey(endKey)).getTime() + 86_400_000);
  } else {
    end = input.range === "yesterday" ? todayStart : now;
    const days = input.range === "today" ? 1
      : input.range === "yesterday" ? 1
        : input.range === "7d" ? 7
          : input.range === "30d" ? 30
            : 90;
    const endDayStart = input.range === "yesterday"
      ? todayStart
      : todayStart;
    start = new Date(endDayStart.getTime() - (days - 1) * 86_400_000);
    if (input.range === "yesterday") {
      start = new Date(todayStart.getTime() - 86_400_000);
    }
  }

  if (start >= end) return null;
  const startDate = getBangkokDateKey(start);
  const endDate = getBangkokDateKey(new Date(end.getTime() - 1));
  return { start, end, startDate, endDate };
}

export function safeAdminRequestReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const reference = value.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference)
    ? reference
    : null;
}
