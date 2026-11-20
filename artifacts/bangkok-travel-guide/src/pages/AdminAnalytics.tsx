import { Fragment, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileSpreadsheet,
  Globe2,
  MapPin,
  MousePointer2,
  MousePointerClick,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminAnalyticsJourneysPage, AdminAnalyticsReport } from "@workspace/api-client-react";
import { adminFetch } from "../lib/admin-fetch";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminAnalytics.css";

type Range = "today" | "yesterday" | "7d" | "30d" | "90d" | "thisMonth" | "lastMonth" | "custom";
type TrendMetric = "visitors" | "sessions" | "pageViews" | "linkClicks";
type CountrySort = "visitors" | "sessions" | "pageViews" | "linkClicks" | "buttonClicks" | "averageSessionSeconds" | "trafficSharePercent";
type PageSort = "mostViewed" | "leastViewed" | "highestAverageTime" | "lowestAverageTime";
type WidgetId = "summary" | "trend" | "countries" | "pages" | "actions" | "breakdowns" | "sessions" | "live" | "insights" | "integrity";

const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "custom", label: "Custom range" },
];

const WIDGETS: { id: WidgetId; label: string }[] = [
  { id: "summary", label: "Summary metrics" },
  { id: "trend", label: "Traffic trend" },
  { id: "countries", label: "Country overview" },
  { id: "pages", label: "Page performance" },
  { id: "actions", label: "Links and actions" },
  { id: "breakdowns", label: "Sources and devices" },
  { id: "sessions", label: "Anonymous journeys" },
  { id: "live", label: "Live visitors" },
  { id: "insights", label: "Performance summary" },
  { id: "integrity", label: "Audience & privacy context" },
];

const PAGE_LABELS: Record<string, string> = {
  home: "Home", metro: "Metro guide", hotels: "Hotels", food: "Eat & drink", attractions: "Attractions",
  markets: "Markets", dashboard: "Dashboard", profile: "Profile", trips: "Trip planner",
  community: "Community", feedback: "Feedback", other: "Other page",
};
const PAGE_PATHS: Record<string, string> = {
  home: "/", metro: "/guide/metro", hotels: "/guide/hotels", food: "/guide/food",
  attractions: "/guide/places", markets: "/guide/streets", dashboard: "/dashboard",
  profile: "/profile", trips: "/trips", community: "/community", feedback: "/feedback",
};
const FEATURE_LABELS: Record<string, string> = {
  route_planner: "Route planner", directory_search: "Directory search", nearby_places: "Nearby places",
  metro_route: "Metro route search", trip_planner: "Trip planner", save_favorite: "Save favorite",
  review: "Reviews", community: "Community",
};
const ACTION_LABELS: Record<string, string> = {
  home: "Home", metro: "Metro guide", hotels: "Hotels", food: "Eat & drink", attractions: "Attractions",
  markets: "Markets", dashboard: "Dashboard", profile: "Profile", trips: "Trip planner",
  community: "Community", feedback: "Feedback", other: "Other page", external: "External link",
  google_maps: "Google Maps", hotel_booking: "Hotel booking", download: "Download",
  social: "Social link", route_planner: "Route planner", other_button: "Other action",
  directory_search: "Directory search", nearby_places: "Nearby places", metro_route: "Metro route",
  trip_planner: "Trip planner", save_favorite: "Save favorite", review: "Reviews", other_action: "Other action",
};

const COUNTRY_POINTS: Record<string, [number, number]> = {
  US: [23, 40], CA: [22, 28], MX: [24, 51], BR: [35, 68], AR: [37, 80], GB: [47, 31],
  FR: [49, 36], DE: [51, 34], ES: [47, 40], IT: [52, 40], NL: [50, 32], SE: [53, 24],
  NO: [51, 22], RU: [67, 28], TR: [57, 42], ZA: [55, 76], EG: [55, 49], NG: [51, 55],
  IN: [68, 49], PK: [65, 45], BD: [73, 50], TH: [74, 54], VN: [77, 55], SG: [75, 61],
  MY: [73, 59], ID: [79, 64], PH: [83, 54], JP: [85, 41], KR: [83, 39], CN: [77, 41],
  AU: [85, 75], NZ: [93, 83], AE: [60, 47], SA: [59, 51], CH: [51, 37], PL: [53, 33],
  HK: [79, 49], TW: [81, 48], KH: [76, 56], MM: [72, 53], LK: [67, 57], IE: [45, 31],
};

function bangkokDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function dateSpan(start: string, end: string): number {
  if (!start || !end) return 0;
  return Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

async function requestAnalytics(range: Range, startDate: string, endDate: string, sessionPage: number): Promise<AdminAnalyticsReport> {
  const params = new URLSearchParams({ range, sessionPage: String(sessionPage) });
  if (range === "custom") {
    params.set("startDate", startDate);
    params.set("endDate", endDate);
  }
  const response = await adminFetch(`/api/admin/analytics?${params}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json() as Promise<AdminAnalyticsReport>;
}

async function requestAnalyticsJourneys(
  report: AdminAnalyticsReport,
  startDate: string,
  endDate: string,
  sessionPage: number,
): Promise<AdminAnalyticsJourneysPage> {
  const params = new URLSearchParams({
    range: report.range,
    sessionPage: String(sessionPage),
    asOf: new Date(report.fetchedAt).toISOString(),
  });
  if (report.range === "custom") {
    params.set("startDate", startDate);
    params.set("endDate", endDate);
  }
  const response = await adminFetch(`/api/admin/analytics/journeys?${params}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Journey export failed (${response.status})`);
  }
  return response.json() as Promise<AdminAnalyticsJourneysPage>;
}

async function fetchAllAnalyticsJourneys(
  report: AdminAnalyticsReport,
  startDate: string,
  endDate: string,
): Promise<AdminAnalyticsJourneysPage["sessions"]> {
  const firstPage = await requestAnalyticsJourneys(report, startDate, endDate, 1);
  if (firstPage.page !== 1 || firstPage.pageSize < 1 || firstPage.sessions.length > firstPage.pageSize) {
    throw new Error("The journey export returned an invalid first page.");
  }
  const sessions = [...firstPage.sessions];
  const pageCount = Math.ceil(firstPage.total / firstPage.pageSize);
  for (let firstPageNumber = 2; firstPageNumber <= pageCount; firstPageNumber += 4) {
    const pageNumbers = Array.from(
      { length: Math.min(4, pageCount - firstPageNumber + 1) },
      (_, index) => firstPageNumber + index,
    );
    const pages = await Promise.all(pageNumbers.map((page) =>
      requestAnalyticsJourneys(report, startDate, endDate, page)));
    pages.forEach((page, index) => {
      if (page.page !== pageNumbers[index] || page.total !== firstPage.total || page.pageSize !== firstPage.pageSize) {
        throw new Error("The journey export changed while it was being prepared. Retry the export.");
      }
      sessions.push(...page.sessions);
    });
  }
  if (sessions.length !== firstPage.total) {
    throw new Error("The journey export was incomplete. Retry the export.");
  }
  return sessions;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}
function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "Not available";
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}
function formatAverageDuration(samples: number, seconds: number | null | undefined): string {
  return samples > 0 ? formatDuration(seconds) : "Not available";
}
function formatDay(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00+07:00`);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "Asia/Bangkok" });
}
function formatTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Bangkok",
  });
}
function countryLabel(code: string | null): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "Country unavailable";
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; }
  catch { return code; }
}
function labelForPage(key: string): string { return PAGE_LABELS[key] ?? key.replaceAll("_", " "); }
function pathForPage(key: string): string { return PAGE_PATHS[key] ?? "Not retained"; }
function labelForAction(key: string): string { return ACTION_LABELS[key] ?? key.replaceAll("_", " "); }

function deltaFor(current: number, previous: number): { text: string; direction: "up" | "down" | "flat" } | null {
  if (previous <= 0) return null;
  const change = ((current - previous) / previous) * 100;
  return { text: `${Math.abs(change).toFixed(1)}%`, direction: change > 0 ? "up" : change < 0 ? "down" : "flat" };
}

function reportRows(
  report: AdminAnalyticsReport,
  journeys: AdminAnalyticsJourneysPage["sessions"] = report.sessions,
): (string | number)[][] {
  const rows: (string | number)[][] = [
    ["Bangkok Transit Guide — Anonymous analytics"],
    ["Selected range", RANGE_OPTIONS.find((item) => item.value === report.range)?.label ?? report.range],
    ["Report updated", report.fetchedAt],
    ["Scope", "Consented, anonymous traffic only"],
    [],
    ["Summary metric", "Value"],
    ["Unique visitors", report.metrics.visitors],
    ["Visitors today", report.metrics.todayVisitors],
    ["Visitors in last 7 days", report.metrics.weekVisitors],
    ["Visitors in last 30 days", report.metrics.monthVisitors],
    ["Sessions", report.metrics.sessions],
    ["Page views", report.metrics.pageViews],
    ["Views per session", report.metrics.sessions ? (report.metrics.pageViews / report.metrics.sessions).toFixed(2) : "Not available"],
    ["Average session duration", formatAverageDuration(report.metrics.sessions, report.metrics.averageSessionSeconds)],
    ["Bounce rate", report.metrics.sessions ? `${report.metrics.bounceRate}%` : "Not available"],
    ["Link clicks", report.metrics.linkClicks],
    ["Button and action clicks", report.metrics.buttonClicks],
    ["New registrations", report.metrics.newRegistrations],
    ["New visitors", report.metrics.newVisitors],
    ["Registered accounts", report.metrics.registeredUsers],
    ["Returning visitors", report.metrics.returningVisitors],
    ["Live sessions", report.metrics.activeSessions],
    ["Subscription status", report.metrics.subscriptionStatus],
    ["Password values stored", report.metrics.passwordValuesStored ? "Reported present" : "No"],
    [],
    ["Previous period comparison"],
  ];
  if (report.previousPeriod) {
    rows.push(["Previous period dates", `${report.previousPeriod.startDate} – ${report.previousPeriod.endDate}`]);
    rows.push(["Visitors", report.previousPeriod.visitors], ["Sessions", report.previousPeriod.sessions],
      ["Page views", report.previousPeriod.pageViews], ["Link clicks", report.previousPeriod.linkClicks],
      ["Button clicks", report.previousPeriod.buttonClicks],
      ["Average session duration", formatAverageDuration(report.previousPeriod.sessions, report.previousPeriod.averageSessionSeconds)]);
  } else rows.push(["Comparison", "No valid previous period available"]);
  rows.push([], ["Daily trend"], ["Date", "Visitors", "Sessions", "Page views", "Link clicks", "Button clicks", "Average session", "Registrations"]);
  report.daily.forEach((day) => rows.push([
    day.day.slice(0, 10), day.visitors, day.sessions, day.pageViews, day.linkClicks, day.buttonClicks,
    formatAverageDuration(day.sessions, day.averageSessionSeconds), day.registrations,
  ]));
  rows.push([], ["Top pages"], ["Page", "Page path", "Views"]);
  report.topPages.forEach((page) => rows.push([labelForPage(page.key), pathForPage(page.key), page.count]));
  rows.push([], ["Top link click categories"], ["Category", "Clicks"]);
  report.topLinkClicks.forEach((item) => rows.push([labelForAction(item.key), item.count]));
  rows.push([], ["Country performance"], ["Country", "Visitors", "Sessions", "Page views", "Link clicks", "Button clicks", "Avg. session", "Session share"]);
  report.countries.forEach((country) => rows.push([
    countryLabel(country.countryCode), country.visitors, country.sessions, country.pageViews, country.linkClicks,
    country.buttonClicks, formatAverageDuration(country.sessions, country.averageSessionSeconds), `${country.trafficSharePercent}%`,
  ]));
  rows.push([], ["Page performance"], ["Page", "Page path", "Views", "Unique visitors", "Sessions", "Landings", "Exits", "Link clicks", "Button clicks", "Total active time", "Avg. active time", "Engagement"]);
  report.pagePerformance.forEach((page) => rows.push([
    labelForPage(page.key), pathForPage(page.key), page.views, page.uniqueVisitors, page.sessions, page.landingSessions, page.exitSessions,
    page.linkClicks, page.buttonClicks, formatDuration(page.totalSeconds), formatDuration(page.averageSeconds),
    page.engagementRate === null ? "Not available" : `${page.engagementRate}%`,
  ]));
  rows.push([], ["Device performance"], ["Device", "Unique visitors", "Sessions", "Average session duration"]);
  report.devicePerformance.forEach((device) => rows.push([
    device.category, device.visitors, device.sessions, formatAverageDuration(device.sessions, device.averageSessionSeconds),
  ]));
  for (const [title, items] of [["Traffic sources", report.sources], ["Device sessions", report.devices],
    ["Browsers", report.browsers], ["Top features", report.topFeatures]] as const) {
    rows.push([], [title], ["Category", "Count"]);
    items.forEach((item) => rows.push([FEATURE_LABELS[item.key] ?? item.key, item.count]));
  }
  for (const [title, items] of [["Link categories", report.linkPerformance], ["Button and action categories", report.buttonPerformance]] as const) {
    rows.push([], [title], ["Category", "Source page", "Clicks", "Unique sessions"]);
    items.forEach((item) => rows.push([labelForAction(item.key), item.sourcePage ? labelForPage(item.sourcePage) : "All pages", item.clicks, item.uniqueSessions]));
    rows.push([`${title} by country`], ["Category", "Country", "Count"]);
    items.forEach((item) => item.countries.forEach((country) => rows.push([labelForAction(item.key), countryLabel(country.key), country.count])));
    rows.push([`${title} by day`], ["Category", "Date", "Clicks"]);
    items.forEach((item) => item.daily.forEach((point) => rows.push([labelForAction(item.key), point.day, point.clicks])));
  }
  rows.push([], ["Live visitors"], ["Session label", "Country", "Device", "Browser", "Current page", "Started", "Last activity", "Duration", "Page views", "Link clicks"]);
  report.activeVisitors.forEach((visitor) => rows.push([
    visitor.sessionId, countryLabel(visitor.countryCode), visitor.deviceCategory, visitor.browserCategory,
    labelForPage(visitor.currentPage), visitor.startedAt, visitor.lastActivityAt, formatDuration(visitor.durationSeconds),
    visitor.pageViews, visitor.linkClicks,
  ]));
  rows.push([], ["Active sessions by page"], ["Page", "Active sessions"]);
  report.activePages.forEach((page) => rows.push([labelForPage(page.pageKey), page.activeSessions]));
  rows.push([], ["Recent anonymous events"], ["Event type", "Page", "Feature category", "Link category", "Time"]);
  report.recentEvents.forEach((event) => rows.push([
    event.eventType,
    event.pageKey ? labelForPage(event.pageKey) : "",
    event.featureKey ? FEATURE_LABELS[event.featureKey] ?? event.featureKey : "",
    event.linkKey ? labelForAction(event.linkKey) : "",
    event.createdAt,
  ]));
  rows.push([], ["Anonymous journeys in selected date range"], ["Session label", "Country", "Device", "Browser", "Started", "Duration", "Page views", "Link clicks", "Button clicks", "Journey"]);
  journeys.forEach((session) => rows.push([
    session.sessionId, countryLabel(session.countryCode), session.deviceCategory, session.browserCategory, session.startedAt,
    formatDuration(session.durationSeconds), session.pageViews, session.linkClicks, session.buttonClicks,
    session.journeyEvents.map((event) => `${event.eventType} · ${event.pageKey ? labelForPage(event.pageKey) : "Session"} · ${formatTime(event.occurredAt)}${event.category ? ` · ${labelForAction(event.category)}` : ""}${event.durationSeconds ? ` · ${formatDuration(event.durationSeconds)}` : ""}`).join(" → "),
  ]));
  return rows;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadCsv(report: AdminAnalyticsReport, journeys: AdminAnalyticsJourneysPage["sessions"]): void {
  const csv = reportRows(report, journeys).map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
  triggerDownload(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), `bangkok-transit-guide-analytics-${report.range}.csv`);
}
async function downloadExcel(report: AdminAnalyticsReport, journeys: AdminAnalyticsJourneysPage["sessions"]): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bangkok Transit Guide";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Anonymous analytics");
  const rows = reportRows(report, journeys);
  sheet.addRows(rows);
  sheet.views = [{ state: "frozen", ySplit: 5 }];
  sheet.columns.forEach((column, index) => {
    const values = sheet.getColumn(index + 1).values;
    column.width = Math.min(44, Math.max(14, ...values.map((value) => String(value ?? "").length + 2)));
  });
  rows.forEach((row, index) => {
    const excelRow = sheet.getRow(index + 1);
    if (row.length === 1 || (index === 5 && row[0] === "Summary metric")) {
      excelRow.font = { bold: true, color: { argb: "FF172B45" } };
      excelRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF0F7" } };
    }
  });
  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(new Blob([buffer as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }), `bangkok-transit-guide-analytics-${report.range}.xlsx`);
}

function Empty({ children }: { children: string }) {
  return <div className="aa-empty"><span className="aa-empty-mark"><BarChart3 size={18} /></span><p>{children}</p></div>;
}

function CountBars({ title, subtitle, items }: { title: string; subtitle: string; items: { key: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <section className="aa-card aa-breakdown-card">
      <div className="aa-card-head"><div><h3>{title}</h3><p>{subtitle}</p></div></div>
      {items.length ? <ul className="aa-bar-list">{items.map((item) => (
        <li key={item.key}>
          <div className="aa-bar-copy"><span>{labelForAction(item.key)}</span><strong>{formatNumber(item.count)}</strong></div>
          <span className="aa-bar-track"><i style={{ width: `${Math.max(2, (item.count / max) * 100)}%` }} /></span>
        </li>
      ))}</ul> : <Empty>No consented breakdowns for this period.</Empty>}
    </section>
  );
}

function DevicePerformance({ items }: { items: AdminAnalyticsReport["devicePerformance"] }) {
  return (
    <section className="aa-card aa-device-performance">
      <div className="aa-card-head"><div><h3>Device performance</h3><p>Unique visitors, sessions and session duration. Operating system is not collected separately.</p></div></div>
      {items.length ? <div className="aa-device-list">{items.map((item) => (
        <article key={item.category}>
          <div className="aa-device-name"><Smartphone size={14} /><strong>{item.category}</strong></div>
          <div><span>Visitors</span><b>{formatNumber(item.visitors)}</b></div>
          <div><span>Sessions</span><b>{formatNumber(item.sessions)}</b></div>
          <div><span>Avg. session</span><b>{formatAverageDuration(item.sessions, item.averageSessionSeconds)}</b></div>
        </article>
      ))}</div> : <Empty>No device performance data for this period.</Empty>}
    </section>
  );
}

function InteractionList({ items, noun }: {
  items: AdminAnalyticsReport["linkPerformance"];
  noun: "clicks" | "actions";
}) {
  return (
    <div className="aa-table-scroll aa-action-table-wrap">
      <table className="aa-table aa-action-table">
        <thead><tr><th>Category</th><th>Source page</th><th>{noun === "clicks" ? "Clicks" : "Actions"}</th><th>Unique sessions</th><th>Breakdown</th></tr></thead>
        <tbody>
      {items.map((item) => {
        const maxDaily = Math.max(1, ...item.daily.map((point) => point.clicks));
        const topCountries = [...item.countries].sort((a, b) => b.count - a.count).slice(0, 5);
        return <Fragment key={`${item.key}-${item.sourcePage ?? "any"}`}>
          <tr>
            <th scope="row">{labelForAction(item.key)}</th>
            <td>{item.sourcePage ? labelForPage(item.sourcePage) : "All recorded pages"}</td>
            <td>{formatNumber(item.clicks)}</td>
            <td>{formatNumber(item.uniqueSessions)}</td>
            <td><details className="aa-click-breakdown">
              <summary>View country and daily trends</summary>
          <div className="aa-click-detail-body">
            <div><strong>Country clicks</strong><span>{topCountries.length
              ? topCountries.map((country) => `${countryLabel(country.key === "unknown" ? null : country.key)} ${formatNumber(country.count)}`).join(" · ")
              : "No country breakdown available"}</span></div>
            <div className="aa-click-trend">
              <strong>Daily click trend</strong>
              {item.daily.length ? <div className="aa-daily-clicks" aria-label="Daily click trend">
                {item.daily.map((point) => <span key={point.day} title={`${formatDay(point.day)}: ${formatNumber(point.clicks)} ${noun}`} style={{ height: `${Math.max(4, (point.clicks / maxDaily) * 100)}%` }} />)}
              </div> : <span>No daily breakdown available</span>}
            </div>
          </div>
            </details></td>
          </tr>
        </Fragment>;
      })}
        </tbody>
      </table>
    </div>
  );
}

function CountryMap({ countries, onSelectCountry }: {
  countries: AdminAnalyticsReport["countries"];
  onSelectCountry: (country: string) => void;
}) {
  const max = Math.max(1, ...countries.map((country) => country.visitors));
  const mapped = countries.filter((country) => country.countryCode && COUNTRY_POINTS[country.countryCode]);
  return (
    <div className="aa-map-shell">
      <svg className="aa-world-map" viewBox="0 0 100 100" role="img" aria-label="Approximate country-level visitor distribution">
        <path className="aa-continent" d="M8 24 16 17 27 18 34 25 32 32 28 35 29 42 25 47 22 57 18 53 16 44 12 39 9 32Z" />
        <path className="aa-continent" d="m28 56 9 3 5 8-2 12-5 12-5-5-2-12-4-8Z" />
        <path className="aa-continent" d="m44 24 6-5 8 2 4 5 8-2 12 3 9 7-4 7-9 1-4 7-6 1-3 7-5 1-2-7-7-3-4-8-5-3 3-8-5-3Z" />
        <path className="aa-continent" d="m51 47 8 1 5 9-1 11-6 10-5-3-2-9-4-8 2-7Z" />
        <path className="aa-continent" d="m74 63 10-3 9 5 4 8-5 8-10 1-8-6-3-8Z" />
        <path className="aa-continent" d="m89 85 4 1 2 4-4 2-3-3Z" />
        {mapped.map((country) => {
          const point = COUNTRY_POINTS[country.countryCode ?? ""];
          const radius = 1.25 + Math.sqrt(country.visitors / max) * 2.5;
          const label = countryLabel(country.countryCode);
          return <g key={country.countryCode}>
            <circle className="aa-map-dot-halo" cx={point[0]} cy={point[1]} r={radius + 1.2} />
            <circle
              className="aa-map-dot"
              cx={point[0]}
              cy={point[1]}
              r={radius}
              role="button"
              tabIndex={0}
              aria-label={`Filter country table to ${label}, ${formatNumber(country.visitors)} visitors`}
              onClick={() => onSelectCountry(label)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectCountry(label);
                }
              }}
            >
              <title>{label} · {formatNumber(country.visitors)} visitors. Select to filter the country table.</title>
            </circle>
          </g>;
        })}
      </svg>
      <div className="aa-map-caption"><MapPin size={13} /> Markers indicate approximate country-level locations</div>
      {!mapped.length && <div className="aa-map-empty">Country markers appear when country codes are available.</div>}
    </div>
  );
}

export function AdminAnalyticsPanel() {
  const [range, setRange] = useState<Range>("30d");
  const [startDate, setStartDate] = useState(bangkokDateKey());
  const [endDate, setEndDate] = useState(bangkokDateKey());
  const [sessionPage, setSessionPage] = useState(1);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>("visitors");
  const [countrySort, setCountrySort] = useState<CountrySort>("visitors");
  const [pageSort, setPageSort] = useState<PageSort>("mostViewed");
  const [countrySearch, setCountrySearch] = useState("");
  const [autoRefreshMinutes, setAutoRefreshMinutes] = useState(0);
  const [exportingFormat, setExportingFormat] = useState<"csv" | "excel" | null>(null);
  const [exportError, setExportError] = useState("");
  const [widgets, setWidgets] = useState<Record<WidgetId, boolean>>(() => {
    const defaults = Object.fromEntries(WIDGETS.map(({ id }) => [id, true])) as Record<WidgetId, boolean>;
    try {
      const saved = JSON.parse(window.localStorage.getItem("admin-analytics-widgets-v2") ?? "{}") as Partial<Record<WidgetId, boolean>>;
      WIDGETS.forEach(({ id }) => { if (typeof saved[id] === "boolean") defaults[id] = saved[id]; });
    } catch { /* Preferences are optional; use the full dashboard. */ }
    return defaults;
  });

  const today = bangkokDateKey();
  const oldestDate = bangkokDateKey(new Date(Date.now() - 89 * 86_400_000));
  const customSpan = dateSpan(startDate, endDate);
  const customDatesValid = range !== "custom" || (
    Boolean(startDate && endDate) && startDate <= endDate && endDate <= today && startDate >= oldestDate && customSpan <= 90
  );
  const report = useQuery({
    queryKey: ["admin-analytics", range, startDate, endDate, sessionPage],
    queryFn: () => requestAnalytics(range, startDate, endDate, sessionPage),
    enabled: customDatesValid,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!autoRefreshMinutes) return undefined;
    const interval = window.setInterval(() => { void report.refetch(); }, autoRefreshMinutes * 60_000);
    return () => window.clearInterval(interval);
  }, [autoRefreshMinutes, report.refetch]);
  useEffect(() => setSessionPage(1), [range, startDate, endDate]);
  function toggleWidget(id: WidgetId, visible: boolean) {
    setWidgets((current) => {
      const next = { ...current, [id]: visible };
      try { window.localStorage.setItem("admin-analytics-widgets-v2", JSON.stringify(next)); } catch { /* Keep this session's preference. */ }
      return next;
    });
  }
  async function exportReport(format: "csv" | "excel", reportData: AdminAnalyticsReport) {
    setExportError("");
    setExportingFormat(format);
    try {
      const journeys = await fetchAllAnalyticsJourneys(reportData, startDate, endDate);
      if (format === "csv") downloadCsv(reportData, journeys);
      else await downloadExcel(reportData, journeys);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : `${format === "csv" ? "CSV" : "Excel"} export failed.`);
    } finally {
      setExportingFormat(null);
    }
  }

  if (!customDatesValid) {
    return <section className="admin-section admin-analytics" aria-label="Site analytics">
      <div className="aa-title-block"><div className="aa-eyebrow"><ShieldCheck size={14} /> CONSENTED · PSEUDONYMOUS ANALYTICS</div><h2>Website Analytics</h2><p>Monitor visitors, engagement, traffic sources, and website performance.</p><p>Choose a valid date range within the 90-day analytics retention window.</p></div>
      <div className="aa-filter-bar">
        <div className="aa-range-tabs" role="group" aria-label="Date range">
          {RANGE_OPTIONS.filter((option) => option.value !== "custom").map((option) => <button key={option.value} type="button" className={range === option.value ? "is-active" : ""} onClick={() => setRange(option.value)}>{option.label}</button>)}
          <button type="button" className="is-active" onClick={() => setRange("custom")}>Custom</button>
        </div>
        <div className="aa-custom-dates">
          <label>From <input aria-label="Start date" type="date" min={oldestDate} max={today} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <span>—</span>
          <label>To <input aria-label="End date" type="date" min={oldestDate} max={today} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        </div>
      </div>
      <div className="aa-inline-error" role="status">Select dates in order, no more than 90 days apart, and no earlier than {oldestDate}.</div>
    </section>;
  }
  if (report.isLoading || (!report.data && report.isFetching)) {
    return <section className="admin-section admin-analytics"><div className="aa-loading-head"><i /><i /><i /></div><div className="aa-loading-kpis">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div><div className="aa-loading-panel" /></section>;
  }
  if (report.isError && !report.data) {
    return <section className="admin-section admin-analytics"><div className="aa-error"><strong>Analytics could not be loaded</strong><p>{adminErrorMessage(report.error, "The traffic report could not be loaded. Try again.")}</p><button type="button" onClick={() => void report.refetch()}><RefreshCw size={15} /> Try again</button></div></section>;
  }
  if (!report.data) return null;
  const data = report.data;
  const metricRows = [
    { id: "visitors", label: "Unique visitors", value: formatNumber(data.metrics.visitors), Icon: Users, comparison: data.previousPeriod ? deltaFor(data.metrics.visitors, data.previousPeriod.visitors) : null },
    { id: "sessions", label: "Sessions", value: formatNumber(data.metrics.sessions), Icon: Activity, comparison: data.previousPeriod ? deltaFor(data.metrics.sessions, data.previousPeriod.sessions) : null },
    { id: "views", label: "Page views", value: formatNumber(data.metrics.pageViews), Icon: Eye, comparison: data.previousPeriod ? deltaFor(data.metrics.pageViews, data.previousPeriod.pageViews) : null },
    { id: "duration", label: "Average session", value: formatAverageDuration(data.metrics.sessions, data.metrics.averageSessionSeconds), Icon: Clock3, comparison: data.previousPeriod ? deltaFor(data.metrics.averageSessionSeconds, data.previousPeriod.averageSessionSeconds) : null },
    { id: "views-per-session", label: "Views / session", value: data.metrics.sessions ? (data.metrics.pageViews / data.metrics.sessions).toFixed(2) : "—", Icon: BarChart3, comparison: null },
    { id: "bounce", label: "Bounce rate", value: data.metrics.sessions ? `${data.metrics.bounceRate.toFixed(1)}%` : "Not available", Icon: BarChart3, comparison: null },
    { id: "clicks", label: "Link clicks", value: formatNumber(data.metrics.linkClicks), Icon: MousePointerClick, comparison: data.previousPeriod ? deltaFor(data.metrics.linkClicks, data.previousPeriod.linkClicks) : null },
    { id: "button-clicks", label: "Button actions", value: formatNumber(data.metrics.buttonClicks), Icon: MousePointer2, comparison: data.previousPeriod ? deltaFor(data.metrics.buttonClicks, data.previousPeriod.buttonClicks) : null },
    { id: "new-registrations", label: "New registrations", value: formatNumber(data.metrics.newRegistrations), Icon: Users, comparison: null },
    { id: "returning-visitors", label: "Returning visitors", value: formatNumber(data.metrics.returningVisitors), Icon: Users, comparison: null },
    { id: "active-visitors", label: "Active visitors", value: formatNumber(data.metrics.activeVisitors), Icon: Activity, comparison: null },
  ];
  const trendLabels: Record<TrendMetric, string> = { visitors: "Visitors", sessions: "Sessions", pageViews: "Page views", linkClicks: "Link clicks" };
  const term = countrySearch.trim().toLocaleLowerCase();
  const countryRows = [...data.countries]
    .filter((item) => countryLabel(item.countryCode).toLocaleLowerCase().includes(term) || (item.countryCode ?? "").toLocaleLowerCase().includes(term))
    .sort((a, b) => b[countrySort] - a[countrySort]);
  const maxCountryVisitors = Math.max(1, ...data.countries.map((item) => item.visitors));
  const pages = data.pagePerformance;
  const sortedPages = [...pages].sort((a, b) => {
    if (pageSort === "leastViewed") return a.views - b.views;
    if (pageSort === "highestAverageTime" || pageSort === "lowestAverageTime") {
      if (a.averageSeconds === null && b.averageSeconds !== null) return 1;
      if (a.averageSeconds !== null && b.averageSeconds === null) return -1;
      if (a.averageSeconds === null || b.averageSeconds === null) return 0;
      return pageSort === "highestAverageTime" ? b.averageSeconds - a.averageSeconds : a.averageSeconds - b.averageSeconds;
    }
    return b.views - a.views;
  });
  const topPage = [...pages].sort((a, b) => b.views - a.views)[0];
  const mostEngagedPage = [...pages].filter((page) => page.engagementRate !== null && page.sessions >= 3).sort((a, b) => (b.engagementRate ?? 0) - (a.engagementRate ?? 0))[0];
  const largestSource = [...data.sources].sort((a, b) => b.count - a.count)[0];
  const countryLeader = [...data.countries].sort((a, b) => b.visitors - a.visitors)[0];
  const highestTimePage = [...pages]
    .filter((page) => page.averageSeconds !== null && page.sessions >= 3)
    .sort((a, b) => (b.averageSeconds ?? 0) - (a.averageSeconds ?? 0))[0];
  const lowestEngagementPage = [...pages]
    .filter((page) => page.engagementRate !== null && page.sessions >= 3)
    .sort((a, b) => (a.engagementRate ?? 0) - (b.engagementRate ?? 0))[0];
  const topCountries = [...data.countries].sort((a, b) => b.visitors - a.visitors).slice(0, 5);
  const mostClickedButton = [...data.buttonPerformance].sort((a, b) => b.clicks - a.clicks)[0];
  const mostClickedExternalLink = [...data.linkPerformance]
    .filter((item) => ["external", "google_maps", "hotel_booking", "download", "social"].includes(item.key))
    .sort((a, b) => b.clicks - a.clicks)[0];
  const highestTrafficDay = [...data.daily].sort((a, b) => b.visitors - a.visitors)[0];
  const selectedPeriod = data.daily.length
    ? `${formatDay(data.daily[0].day)} – ${formatDay(data.daily[data.daily.length - 1].day)}`
    : "No days in the selected report";
  const highestExitPage = [...pages]
    .filter((page) => page.sessions >= 3)
    .map((page) => ({ ...page, exitRate: page.sessions ? page.exitSessions / page.sessions : 0 }))
    .sort((a, b) => b.exitRate - a.exitRate)[0];
  const observations: string[] = [];
  if (data.previousPeriod && data.previousPeriod.visitors > 0) {
    const change = deltaFor(data.metrics.visitors, data.previousPeriod.visitors);
    if (change) observations.push(`Unique visitors ${change.direction === "up" ? "rose" : change.direction === "down" ? "fell" : "were unchanged"} ${change.text} versus the previous ${dateSpan(data.previousPeriod.startDate, data.previousPeriod.endDate)}-day period.`);
  }
  if (topPage && topPage.views > 0) observations.push(`${labelForPage(topPage.key)} recorded the most page views (${formatNumber(topPage.views)}).`);
  if (highestTimePage) observations.push(`${labelForPage(highestTimePage.key)} had the highest average active page time (${formatDuration(highestTimePage.averageSeconds)} across ${highestTimePage.sessions} sessions).`);
  if (mostEngagedPage) observations.push(`${labelForPage(mostEngagedPage.key)} had the highest measured engagement rate at ${mostEngagedPage.engagementRate?.toFixed(1)}% (${mostEngagedPage.sessions} sessions).`);
  if (lowestEngagementPage && lowestEngagementPage.key !== mostEngagedPage?.key) observations.push(`${labelForPage(lowestEngagementPage.key)} had the lowest measured engagement rate at ${lowestEngagementPage.engagementRate?.toFixed(1)}% (${lowestEngagementPage.sessions} sessions).`);
  if (largestSource && largestSource.count > 0) observations.push(`${largestSource.key.replaceAll("_", " ")} was the largest recorded source category (${formatNumber(largestSource.count)}).`);
  if (countryLeader?.countryCode && countryLeader.visitors > 0) observations.push(`${countryLabel(countryLeader.countryCode)} led country-level visitors with ${formatNumber(countryLeader.visitors)}.`);
  if (highestTrafficDay && highestTrafficDay.visitors > 0) observations.push(`${formatDay(highestTrafficDay.day)} was the busiest day by unique visitors (${formatNumber(highestTrafficDay.visitors)}).`);
  const recommendations: string[] = [];
  if (highestExitPage && highestExitPage.exitRate >= 0.5) {
    recommendations.push(`${labelForPage(highestExitPage.key)} had exits in ${(highestExitPage.exitRate * 100).toFixed(1)}% of its measured sessions. Review its next-step links or calls to action.`);
  }
  if (lowestEngagementPage && (lowestEngagementPage.engagementRate ?? 100) < 25) {
    recommendations.push(`${labelForPage(lowestEngagementPage.key)} had ${lowestEngagementPage.engagementRate?.toFixed(1)}% measured engagement. Review the page content and navigation paths before changing other pages.`);
  }
  if (data.metrics.visitors > 0 && data.metrics.linkClicks === 0 && data.metrics.buttonClicks === 0) {
    recommendations.push("No link or action clicks were recorded. Check that the main navigation and key actions have approved category-only tracking.");
  }
  if (data.previousPeriod && data.previousPeriod.visitors > 0 && data.metrics.visitors < data.previousPeriod.visitors * 0.8) {
    recommendations.push("Visitors were down by more than 20% versus the prior period. Review recent content and traffic-source changes before making broader changes.");
  }
  const hasUsefulSignal = data.metrics.visitors > 0 || data.metrics.sessions > 0 || data.metrics.pageViews > 0;

  return (
    <section className="admin-section admin-analytics" aria-label="Site analytics">
      <header className="aa-header">
        <div className="aa-title-block">
          <div className="aa-eyebrow"><ShieldCheck size={14} /> CONSENTED · PSEUDONYMOUS ANALYTICS</div>
          <h2>Website Analytics</h2>
          <p>Monitor visitors, engagement, traffic sources and website performance.</p>
          <div className="aa-status-line">
            <span className={`aa-live-indicator${report.isError ? " is-warning" : ""}`}><i /> {report.isError ? "Last refresh failed" : autoRefreshMinutes ? `Auto-refresh · ${autoRefreshMinutes} min` : "Live data · manual refresh"}</span>
          <span>Updated {formatTime(data.fetchedAt)} · Bangkok time</span>
          <span>Selected period: {selectedPeriod}</span>
            {!data.registrationsComplete && <span className="aa-partial-badge">Registration totals are partial</span>}
          </div>
        </div>
        <div className="aa-actions">
          <button className="aa-button aa-button-primary" type="button" onClick={() => void report.refetch()} disabled={report.isFetching}>
            <RefreshCw size={15} className={report.isFetching ? "aa-spin" : ""} /> {report.isFetching ? "Refreshing" : "Refresh"}
          </button>
          <button className="aa-button" type="button" disabled={exportingFormat !== null} onClick={() => void exportReport("csv", data)}>
            <Download size={15} /> {exportingFormat === "csv" ? "Preparing" : "CSV"}
          </button>
          <button className="aa-button" type="button" disabled={exportingFormat !== null} onClick={() => void exportReport("excel", data)}>
            <FileSpreadsheet size={15} /> {exportingFormat === "excel" ? "Preparing" : "Excel"}
          </button>
          <button className="aa-button aa-print-button" type="button" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
          <label className="aa-auto-refresh">Auto-refresh
            <select aria-label="Auto-refresh interval" value={autoRefreshMinutes} onChange={(event) => setAutoRefreshMinutes(Number(event.target.value))}>
              <option value={0}>Off</option><option value={5}>5 min</option><option value={10}>10 min</option>
            </select>
          </label>
          <details className="aa-customize">
            <summary aria-label="Customize dashboard widgets"><span className="aa-customize-icon"><ChevronDown size={15} /></span><span>Customize</span></summary>
            <div className="aa-widget-menu">
              <strong>Visible sections</strong>
              {WIDGETS.map(({ id, label }) => <label key={id}><input type="checkbox" checked={widgets[id]} onChange={(event) => toggleWidget(id, event.target.checked)} /><span>{label}</span></label>)}
            </div>
          </details>
        </div>
      </header>
      <div className="aa-filter-bar">
        <div className="aa-range-tabs" role="group" aria-label="Date range">
          {RANGE_OPTIONS.filter((option) => option.value !== "custom").map((option) => (
            <button key={option.value} type="button" className={range === option.value ? "is-active" : ""} onClick={() => setRange(option.value)}>{option.label}</button>
          ))}
          <button type="button" className={range === "custom" ? "is-active" : ""} onClick={() => setRange("custom")}>Custom</button>
        </div>
        {range === "custom" && <div className="aa-custom-dates">
          <label>From <input aria-label="Start date" type="date" min={oldestDate} max={today} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <span>—</span>
          <label>To <input aria-label="End date" type="date" min={oldestDate} max={today} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        </div>}
        <div className="aa-range-note">
          {range === "custom" && !customDatesValid ? "Choose dates within the last 90 days." : data.previousPeriod
            ? `Compared with ${formatDay(data.previousPeriod.startDate)} – ${formatDay(data.previousPeriod.endDate)}`
            : "No valid previous-period comparison available"}
        </div>
      </div>
      {report.isError && <div className="aa-inline-error" role="alert">Refresh failed. Showing the last available report. <button type="button" onClick={() => void report.refetch()}>Retry</button></div>}
      {exportError && <div className="aa-inline-error" role="alert">{exportError}</div>}

      {widgets.summary && <section className="aa-kpis" aria-label="Key metrics">
        {metricRows.map(({ id, label, value, Icon, comparison }) => (
          <article className="aa-kpi" key={id}>
            <div className="aa-kpi-top"><span>{label}</span><span className="aa-kpi-icon"><Icon size={16} /></span></div>
            <strong>{value}</strong>
            {comparison ? <span className={`aa-kpi-comparison ${comparison.direction}`}>
              {comparison.direction === "up" ? <ArrowUp size={13} /> : comparison.direction === "down" ? <ArrowDown size={13} /> : <Check size={13} />}
              {comparison.text} <small>vs previous</small>
            </span> : <span className="aa-kpi-comparison aa-kpi-muted">{data.previousPeriod ? "No baseline for this metric" : "No prior-period comparison"}</span>}
          </article>
        ))}
      </section>}

      <div className="aa-primary-grid">
        {widgets.trend && <section className="aa-card aa-trend-card">
          <div className="aa-card-head aa-trend-head">
            <div><span className="aa-section-index">01 / TRAFFIC</span><h3>Daily activity</h3><p>Daily totals · timezone: Asia/Bangkok</p></div>
            <div className="aa-metric-tabs" role="group" aria-label="Select chart metric">
              {(Object.keys(trendLabels) as TrendMetric[]).map((metric) => <button type="button" key={metric} aria-pressed={trendMetric === metric} className={trendMetric === metric ? "is-active" : ""} onClick={() => setTrendMetric(metric)}>{trendLabels[metric]}</button>)}
            </div>
          </div>
          {data.daily.length ? <div className="aa-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily} margin={{ top: 10, right: 14, left: -14, bottom: 0 }}>
                <defs><linearGradient id="aaTrendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2864D7" stopOpacity={0.18} /><stop offset="96%" stopColor="#2864D7" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke="#E5EBF2" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} tick={{ fill: "#718096", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} width={42} tick={{ fill: "#718096", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip labelFormatter={(label) => formatDay(String(label))} formatter={(value) => [formatNumber(Number(value)), trendLabels[trendMetric]]}
                  contentStyle={{ border: "1px solid #E5EBF2", borderRadius: 10, boxShadow: "0 8px 26px rgba(25,48,78,.08)", fontFamily: "var(--app-font-sans)" }} />
                <Area type="monotone" dataKey={trendMetric} name={trendLabels[trendMetric]} stroke="#2864D7" fill="url(#aaTrendFill)" strokeWidth={2.5} activeDot={{ r: 4, fill: "#2864D7", stroke: "#fff", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div> : <Empty>No daily activity was recorded for this period.</Empty>}
          <div className="aa-chart-foot"><span><i /> {trendLabels[trendMetric]}</span><span>{data.daily.length} day{data.daily.length === 1 ? "" : "s"} in report</span></div>
        </section>}
        {widgets.live && <section className="aa-card aa-live-card">
          <div className="aa-card-head">
            <div><span className="aa-section-index">LIVE · LAST 5 MIN</span><h3>Visitors now</h3><p>Opted-in sessions with recent activity</p></div>
            <span className="aa-live-count">{formatNumber(data.metrics.activeVisitors)} <small>visitors</small></span>
          </div>
          {data.activeVisitors.length ? <div className="aa-live-list">
            {data.activeVisitors.map((visitor) => <article className="aa-live-row" key={visitor.sessionId}>
              <span className="aa-live-avatar"><Globe2 size={16} /></span>
              <div className="aa-live-main"><strong>{labelForPage(visitor.currentPage)}</strong><span>{visitor.sessionId} · {countryLabel(visitor.countryCode)} · {visitor.deviceCategory} · {visitor.browserCategory}</span></div>
              <div className="aa-live-meta"><span>Started {formatTime(visitor.startedAt)}</span><time dateTime={visitor.lastActivityAt}>Seen {formatTime(visitor.lastActivityAt)}</time></div>
            </article>)}
          </div> : <Empty>No opted-in visitors are active right now.</Empty>}
          <p className="aa-table-footnote">Showing the latest {formatNumber(data.activeVisitors.length)} of {formatNumber(data.metrics.activeSessions)} active sessions.</p>
          <div className="aa-privacy-note"><ShieldCheck size={14} /> Country-level context only. No visitor identity is shown.</div>
        </section>}
      </div>

      {widgets.countries && <section className="aa-card aa-country-card">
        <div className="aa-card-head aa-country-head"><div><span className="aa-section-index">02 / REACH</span><h3>Where visitors are browsing from</h3><p>Country is inferred only from trusted country-code metadata.</p></div><div className="aa-country-total"><strong>{data.countries.length}</strong><span>country categories</span></div></div>
        <div className="aa-country-layout">
          <div className="aa-country-map"><CountryMap countries={data.countries} onSelectCountry={setCountrySearch} /></div>
          <div className="aa-country-table-wrap">
            <div className="aa-table-tools">
              <label className="aa-search"><Search size={15} /><input aria-label="Search countries" value={countrySearch} onChange={(event) => setCountrySearch(event.target.value)} placeholder="Search country" /></label>
              <label className="aa-sort-select">Sort by <select value={countrySort} onChange={(event) => setCountrySort(event.target.value as CountrySort)}><option value="visitors">Visitors</option><option value="sessions">Sessions</option><option value="pageViews">Page views</option><option value="linkClicks">Link clicks</option><option value="buttonClicks">Action clicks</option><option value="averageSessionSeconds">Avg. session</option><option value="trafficSharePercent">Session share</option></select></label>
            </div>
            {countryRows.length ? <div className="aa-table-scroll"><table className="aa-table aa-country-table">
              <thead><tr><th scope="col">Country</th><th scope="col"><button type="button" onClick={() => setCountrySort("visitors")}>Visitors {countrySort === "visitors" ? <ArrowDown size={12} /> : <ArrowUpDown size={12} />}</button></th><th scope="col">Sessions</th><th scope="col">Views</th><th scope="col">Link clicks</th><th scope="col">Action clicks</th><th scope="col">Avg. session</th><th scope="col">Session share</th></tr></thead>
              <tbody>{countryRows.slice(0, 10).map((country, index) => <tr key={`${country.countryCode ?? "unknown"}-${index}`}>
                <th scope="row"><span className="aa-country-rank">{String(index + 1).padStart(2, "0")}</span>{countryLabel(country.countryCode)}</th>
                <td><span className="aa-country-count">{formatNumber(country.visitors)}</span><i className="aa-country-bar"><b style={{ width: `${(country.visitors / maxCountryVisitors) * 100}%` }} /></i></td>
                <td>{formatNumber(country.sessions)}</td><td>{formatNumber(country.pageViews)}</td><td>{formatNumber(country.linkClicks)}</td><td>{formatNumber(country.buttonClicks)}</td><td>{formatAverageDuration(country.sessions, country.averageSessionSeconds)}</td><td>{country.trafficSharePercent.toFixed(1)}%</td>
              </tr>)}</tbody>
            </table></div> : <Empty>No matching country-level records.</Empty>}
            {data.countries.length > 10 && <p className="aa-table-footnote">Showing the top 10 of {formatNumber(data.countries.length)} country categories.</p>}
          </div>
        </div>
      </section>}

      {widgets.pages && <section className="aa-card aa-page-card">
        <div className="aa-card-head">
          <div><span className="aa-section-index">03 / CONTENT</span><h3>Page performance</h3><p>Aggregate views, journeys and visitor-visible active time by page.</p></div>
          <div className="aa-page-tools"><label className="aa-sort-select">Sort by
            <select aria-label="Sort pages" value={pageSort} onChange={(event) => setPageSort(event.target.value as PageSort)}>
              <option value="mostViewed">Most viewed</option><option value="leastViewed">Least viewed</option>
              <option value="highestAverageTime">Highest avg. time</option><option value="lowestAverageTime">Lowest avg. time</option>
            </select>
          </label><span className="aa-subtle-count">{pages.length} pages</span></div>
        </div>
        {pages.length ? <div className="aa-table-scroll"><table className="aa-table aa-performance-table">
          <thead><tr><th scope="col">Page</th><th scope="col">Page path</th><th scope="col">Views</th><th scope="col">Unique visitors</th><th scope="col">Sessions</th><th scope="col">Landings</th><th scope="col">Exits</th><th scope="col">Link clicks</th><th scope="col">Button actions</th><th scope="col">Avg. active time</th><th scope="col">Engagement</th></tr></thead>
          <tbody>{sortedPages.map((page) => <tr key={page.key}>
            <th scope="row"><span className="aa-page-bullet" />{labelForPage(page.key)}</th><td>{pathForPage(page.key)}</td>
            <td>{formatNumber(page.views)}</td><td>{formatNumber(page.uniqueVisitors)}</td><td>{formatNumber(page.sessions)}</td><td>{formatNumber(page.landingSessions)}</td><td>{formatNumber(page.exitSessions)}</td><td>{formatNumber(page.linkClicks)}</td><td>{formatNumber(page.buttonClicks)}</td><td>{formatDuration(page.averageSeconds)}</td>
            <td>{page.engagementRate === null ? <span className="aa-not-measured">Not available</span> : <span className="aa-engagement">{page.engagementRate.toFixed(1)}%</span>}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>No page performance data is available for this period.</Empty>}
      </section>}

      {widgets.actions && <div className="aa-action-grid">
        <section className="aa-card aa-action-card">
          <div className="aa-card-head"><div><span className="aa-section-index">04 / NAVIGATION</span><h3>Link categories</h3><p>Approved links clicked from opted-in sessions.</p></div><MousePointer2 size={17} /></div>
          {data.linkPerformance.length ? <InteractionList items={data.linkPerformance} noun="clicks" /> : <Empty>No approved link clicks for this period.</Empty>}
        </section>
        <section className="aa-card aa-action-card">
          <div className="aa-card-head"><div><span className="aa-section-index">05 / INTERACTIONS</span><h3>Button &amp; action categories</h3><p>Aggregated actions only; no search text or form contents.</p></div><MousePointerClick size={17} /></div>
          {data.buttonPerformance.length ? <InteractionList items={data.buttonPerformance} noun="actions" /> : <Empty>No button or action events for this period.</Empty>}
        </section>
      </div>}

      {widgets.breakdowns && <section className="aa-breakdown-grid">
        <CountBars title="Traffic sources" subtitle="Coarse source categories only" items={data.sources} />
        <DevicePerformance items={data.devicePerformance} />
        <CountBars title="Browsers" subtitle="Tracked sessions by browser family" items={data.browsers} />
      </section>}

      {widgets.insights && <section className="aa-insight-panel">
        <div className="aa-insight-icon"><BarChart3 size={20} /></div>
        <div className="aa-insight-copy">
          <span className="aa-section-index">READOUT · {selectedPeriod}</span>
          <h3>Website Performance Summary</h3>
          {hasUsefulSignal ? <>
            <div className="aa-summary-grid">
              <section><h4>Overall performance</h4><dl>
                <div><dt>Unique visitors</dt><dd>{formatNumber(data.metrics.visitors)}</dd></div>
                <div><dt>Sessions</dt><dd>{formatNumber(data.metrics.sessions)}</dd></div>
                <div><dt>Page views</dt><dd>{formatNumber(data.metrics.pageViews)}</dd></div>
                <div><dt>Average session duration</dt><dd>{formatAverageDuration(data.metrics.sessions, data.metrics.averageSessionSeconds)}</dd></div>
                <div><dt>Tracked link clicks</dt><dd>{formatNumber(data.metrics.linkClicks)}</dd></div>
              </dl></section>
              <section><h4>Audience analysis</h4>
                {topCountries.length ? <ol className="aa-summary-country-list">{topCountries.map((country) => <li key={country.countryCode ?? "unknown"}><span>{countryLabel(country.countryCode)}</span><strong>{formatNumber(country.visitors)}</strong></li>)}</ol> : <p>Country totals are not available for this period.</p>}
                <p>New visitors: <strong>{formatNumber(data.metrics.newVisitors)}</strong> · Returning visitors: <strong>{formatNumber(data.metrics.returningVisitors)}</strong></p>
              </section>
              <section><h4>Page performance</h4>
                <p>Most viewed: <strong>{topPage ? `${labelForPage(topPage.key)} (${formatNumber(topPage.views)})` : "Not available"}</strong></p>
                <p>Highest average active time: <strong>{highestTimePage ? `${labelForPage(highestTimePage.key)} (${formatDuration(highestTimePage.averageSeconds)})` : "Not enough sessions"}</strong></p>
                <p>Lowest measured engagement: <strong>{lowestEngagementPage ? `${labelForPage(lowestEngagementPage.key)} (${lowestEngagementPage.engagementRate?.toFixed(1)}%)` : "Not enough measured sessions"}</strong></p>
              </section>
              <section><h4>Link and action performance</h4>
                <p>Most clicked button/action: <strong>{mostClickedButton ? `${labelForAction(mostClickedButton.key)} (${formatNumber(mostClickedButton.clicks)})` : "No tracked actions"}</strong></p>
                <p>Most clicked external category: <strong>{mostClickedExternalLink ? `${labelForAction(mostClickedExternalLink.key)} (${formatNumber(mostClickedExternalLink.clicks)})` : "No tracked external categories"}</strong></p>
                <p>Tracked link clicks: <strong>{formatNumber(data.metrics.linkClicks)}</strong></p>
              </section>
              <section><h4>Traffic trends</h4>
                <p>{data.previousPeriod && data.previousPeriod.visitors > 0
                  ? `Visitors compared with ${formatDay(data.previousPeriod.startDate)} – ${formatDay(data.previousPeriod.endDate)}: ${deltaFor(data.metrics.visitors, data.previousPeriod.visitors)?.text ?? "No change available"}.`
                  : "A previous-period comparison is not available for this range."}</p>
                <p>Highest visitor day: <strong>{highestTrafficDay?.visitors ? `${formatDay(highestTrafficDay.day)} (${formatNumber(highestTrafficDay.visitors)} visitors)` : "No visitor data"}</strong></p>
              </section>
            </div>
            <div className="aa-summary-observations">
              <h4>What the data shows</h4>
              {observations.length ? <ul>{observations.map((observation) => <li key={observation}>{observation}</li>)}</ul> : <p>More opted-in activity is needed for reliable observations.</p>}
              <h4>Actionable recommendations</h4>
              {recommendations.length ? <ul>{recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}</ul>
                : <p>{hasUsefulSignal ? "This report does not support a specific change recommendation yet." : "Wait for more opted-in sessions before acting on performance recommendations."}</p>}
            </div>
          </> : <p>There is not enough consented activity in this period to produce a reliable performance summary. More tracking data is required.</p>}
          <small>All statements above are calculated from this report’s real aggregates. No forecasts or identity-level analysis.</small>
        </div>
      </section>}

      {widgets.integrity && <section className="aa-card aa-integrity-card">
        <div className="aa-card-head"><div><span className="aa-section-index">07 / DATA BOUNDARIES</span><h3>Audience &amp; privacy context</h3><p>Account-level values remain aggregate; no account details are included in this report.</p></div><ShieldCheck size={17} /></div>
        <div className="aa-integrity-grid">
          <div><span>Registered accounts</span><strong>{formatNumber(data.metrics.registeredUsers)}</strong></div>
          <div><span>New visitors</span><strong>{formatNumber(data.metrics.newVisitors)}</strong></div>
          <div><span>Subscription reporting</span><strong>{data.metrics.subscriptionStatus === "not_configured" ? "Not configured" : data.metrics.subscriptionStatus}</strong></div>
          <div className={data.metrics.passwordValuesStored ? "is-warning" : ""}><span>Password values</span><strong>{data.metrics.passwordValuesStored ? "Reported present" : "Never stored"}</strong></div>
        </div>
        <p className="aa-integrity-note"><ShieldCheck size={14} /> Authentication credentials are not part of anonymous analytics. This report exposes no password content or history.</p>
      </section>}

      {widgets.sessions && <section className="aa-card aa-journeys-card">
        <div className="aa-card-head aa-journeys-head"><div><span className="aa-section-index">06 / ANONYMOUS JOURNEYS</span><h3>Session journeys</h3><p>Pseudonymous session labels with country, device, browser, page sequence and approved click categories.</p></div><span className="aa-subtle-count">{formatNumber(data.sessionTotal)} sessions</span></div>
        {data.sessions.length ? <div className="aa-journey-list">{data.sessions.map((session) => <details className="aa-journey" key={session.sessionId}>
          <summary>
            <span className="aa-session-id">{session.sessionId}</span>
            <span className="aa-session-country"><Globe2 size={14} />{countryLabel(session.countryCode)}</span>
            <span><Smartphone size={14} />{session.deviceCategory}</span>
            <span>{session.browserCategory}</span>
            <span><Clock3 size={14} />{formatDuration(session.durationSeconds)}</span>
            <span className="aa-session-counts">{session.pageViews} pages · {session.linkClicks + session.buttonClicks} clicks</span>
            <ChevronDown className="aa-journey-chevron" size={16} />
          </summary>
          <div className="aa-journey-expanded">
            <div className="aa-journey-summary">
              <span>Started <strong>{formatTime(session.startedAt)}</strong></span>
              <span>Last activity <strong>{formatTime(session.lastActivityAt)}</strong></span>
              {session.endedAt && <span>Session ended <strong>{formatTime(session.endedAt)}</strong></span>}
              <span>Page views <strong>{formatNumber(session.pageViews)}</strong></span>
              <span>Link clicks <strong>{formatNumber(session.linkClicks)}</strong></span>
              <span>Button actions <strong>{formatNumber(session.buttonClicks)}</strong></span>
            </div>
            {session.journeyEvents.length ? <ol className="aa-timeline">{session.journeyEvents.map((event, index) => <li key={`${event.occurredAt}-${event.eventType}-${index}`}>
              <span className="aa-timeline-dot" /><div className="aa-timeline-content">
                <div><strong>{event.eventType === "page_view" ? "Page viewed" : event.eventType === "link_click" ? "Link clicked" : event.eventType === "button_click" ? "Action recorded" : event.eventType === "page_duration" ? "Active page time" : "Session ended"}</strong><time dateTime={event.occurredAt}>{formatTime(event.occurredAt)}</time></div>
                <span>{event.pageKey ? labelForPage(event.pageKey) : "Session"}{event.category ? ` · ${labelForAction(event.category)}` : ""}{event.durationSeconds ? ` · ${formatDuration(event.durationSeconds)} active` : ""}</span>
              </div>
            </li>)}</ol> : <p className="aa-no-journey">No chronological events were recorded for this session.</p>}
          </div>
        </details>)}</div> : <Empty>No anonymous sessions for this period.</Empty>}
        {data.sessionTotal > data.sessionPageSize && <div className="aa-pagination">
          <span>Showing {((data.sessionPage - 1) * data.sessionPageSize) + 1}–{Math.min(data.sessionPage * data.sessionPageSize, data.sessionTotal)} of {formatNumber(data.sessionTotal)}</span>
          <div><button type="button" disabled={data.sessionPage <= 1} onClick={() => setSessionPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15} /> Previous</button>
            <button type="button" disabled={data.sessionPage * data.sessionPageSize >= data.sessionTotal} onClick={() => setSessionPage((page) => page + 1)}>Next <ChevronRight size={15} /></button></div>
        </div>}
      </section>}

      <footer className="aa-footer">
        <div><ShieldCheck size={16} /><strong>Privacy is built into this report</strong></div>
        <p>Only opted-in anonymous tracking is included. Country comes from trusted country-code metadata and is approximate. No city, precise location, raw IP, account identity, email, raw user agent, or search text is collected here. Browser performance metrics use separate consent and are not included.</p>
        <span>Analytics retention: up to 90 days · Password values are never stored</span>
      </footer>
    </section>
  );
}

export default AdminAnalyticsPanel;
