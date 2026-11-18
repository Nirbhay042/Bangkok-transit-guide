import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Download,
  Eye,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShieldCheck,
  Timer,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminAnalyticsReport } from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import "./AdminAnalytics.css";

type Range = "today" | "7d" | "30d" | "90d" | "custom";
type WidgetId = "summary" | "trend" | "pages" | "breakdowns" | "live" | "activity";
const DASHBOARD_WIDGETS: { id: WidgetId; label: string }[] = [
  { id: "summary", label: "Summary metrics" },
  { id: "trend", label: "Traffic trend" },
  { id: "pages", label: "Popular pages" },
  { id: "breakdowns", label: "Sources and devices" },
  { id: "live", label: "Live activity" },
  { id: "activity", label: "Recent events" },
];

function bangkokTodayKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function dateSpan(start: string, end: string): number {
  if (!start || !end) return 0;
  return Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

async function requestAnalytics(range: Range, startDate: string, endDate: string): Promise<AdminAnalyticsReport> {
  const params = new URLSearchParams({ range });
  if (range === "custom") {
    params.set("startDate", startDate);
    params.set("endDate", endDate);
  }
  const response = await fetch(`/api/admin/analytics?${params}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || "Analytics could not be loaded.");
  }
  return response.json() as Promise<AdminAnalyticsReport>;
}

function analyticsErrorMessage(error: unknown): string {
  if (!(error instanceof Error) || !error.message) {
    return "The traffic report could not be loaded. Try again.";
  }
  if (/unauthorized|session expired/i.test(error.message)) {
    return "Your sign-in session may have expired. Sign in again with an authorized admin account, then retry.";
  }
  if (/admin access|administrator access|required/i.test(error.message)) {
    return "This account is not authorized to view site analytics.";
  }
  if (/failed to fetch|networkerror|network request failed/i.test(error.message)) {
    return "The analytics service could not be reached. Check the connection and try again.";
  }
  return error.message;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return remainingSeconds ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
}

function formatDay(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

function formatEventTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  });
}

const PAGE_LABELS: Record<string, string> = {
  home: "Home",
  metro: "Metro",
  hotels: "Hotels",
  food: "Eat",
  attractions: "Attractions",
  markets: "Markets",
  dashboard: "Dashboard",
  profile: "Profile",
  trips: "Trip planner",
  community: "Community",
  feedback: "Feedback",
  other: "Other",
};

const FEATURE_LABELS: Record<string, string> = {
  route_planner: "Route planner",
  directory_search: "Directory search",
  nearby_places: "Nearby places",
  metro_route: "Metro route search",
  trip_planner: "Trip planner",
  save_favorite: "Save favorite",
  review: "Reviews",
  community: "Community",
};

function reportRows(report: AdminAnalyticsReport): (string | number)[][] {
  return [
    ["Metric", "Value"],
    ["Registered accounts", report.metrics.registeredUsers],
    ["Unique visitors in selected range", report.metrics.visitors],
    ["Visitors today", report.metrics.todayVisitors],
    ["Visitors in last 7 days", report.metrics.weekVisitors],
    ["Visitors in last 30 days", report.metrics.monthVisitors],
    ["Sessions", report.metrics.sessions],
    ["Average session duration", formatDuration(report.metrics.averageSessionSeconds)],
    ["Page views", report.metrics.pageViews],
    ["New registrations", report.metrics.newRegistrations],
    ["Returning visitors", report.metrics.returningVisitors],
    ["Bounce rate", `${report.metrics.bounceRate}%`],
    [],
    ["Top pages", "Views"],
    ...report.topPages.map((item) => [PAGE_LABELS[item.key] ?? item.key, item.count]),
    [],
    ["Page performance"],
    ["Page", "Views", "Landing sessions", "Exit sessions", "Average time"],
    ...report.pagePerformance.map((item) => [
      PAGE_LABELS[item.key] ?? item.key,
      item.views,
      item.landingSessions,
      item.exitSessions,
      formatDuration(item.averageSeconds),
    ]),
    [],
    ["Top features", "Uses"],
    ...report.topFeatures.map((item) => [FEATURE_LABELS[item.key] ?? item.key, item.count]),
    [],
    ["Date", "Visitors", "Sessions", "Page views", "Registrations"],
    ...report.daily.map((item) => [item.day, item.visitors, item.sessions, item.pageViews, item.registrations]),
  ] as (string | number)[][];
}

function downloadReport(report: AdminAnalyticsReport): void {
  const rows = reportRows(report);
  const csv = rows.map((row) => row.map((cell) => {
    const text = String(cell ?? "");
    return `"${text.replaceAll('"', '""')}"`;
  }).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-transit-guide-analytics-${report.range}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function downloadExcelReport(report: AdminAnalyticsReport): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bangkok Transit Guide";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Analytics");
  const rows = reportRows(report);
  sheet.addRows(rows);
  sheet.columns.forEach((column, index) => {
    const widths = sheet.getColumn(index + 1).values.map((value) => String(value ?? "").length + 2);
    column.width = Math.min(32, Math.max(14, ...widths));
  });
  const headerRows = [1, rows.findIndex((row) => row[0] === "Top pages") + 1, rows.findIndex((row) => row[0] === "Page performance") + 1, rows.findIndex((row) => row[0] === "Top features") + 1]
    .filter((row) => row > 0);
  for (const rowNumber of headerRows) {
    const row = sheet.getRow(rowNumber);
    row.font = { bold: true, color: { argb: "FF17365D" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FA" } };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-transit-guide-analytics-${report.range}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CountList({
  title,
  items,
  labelMap,
}: {
  title: string;
  items: { key: string; count: number }[];
  labelMap?: Record<string, string>;
}) {
  return (
    <section className="admin-analytics-card">
      <div className="admin-analytics-card-heading"><h3>{title}</h3></div>
      {items.length ? (
        <ul className="admin-analytics-count-list">
          {items.map((item) => (
            <li key={item.key}>
              <span>{labelMap?.[item.key] ?? item.key}</span>
              <strong>{item.count.toLocaleString()}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="admin-analytics-empty">No consented data for this period yet.</p>}
    </section>
  );
}

export default function AdminAnalyticsPanel() {
  const [range, setRange] = useState<Range>("30d");
  const [startDate, setStartDate] = useState(bangkokTodayKey());
  const [endDate, setEndDate] = useState(bangkokTodayKey());
  const [excelExporting, setExcelExporting] = useState(false);
  const [excelExportError, setExcelExportError] = useState("");
  const [widgets, setWidgets] = useState<Record<WidgetId, boolean>>(() => {
    const defaults = Object.fromEntries(DASHBOARD_WIDGETS.map(({ id }) => [id, true])) as Record<WidgetId, boolean>;
    try {
      const saved = JSON.parse(window.localStorage.getItem("admin-analytics-widgets-v1") ?? "{}") as Partial<Record<WidgetId, boolean>>;
      for (const { id } of DASHBOARD_WIDGETS) {
        if (typeof saved[id] === "boolean") defaults[id] = saved[id];
      }
    } catch {
      // Ignore malformed local dashboard preferences and use the defaults.
    }
    return defaults;
  });
  const customSpan = dateSpan(startDate, endDate);
  const customDatesValid = range !== "custom" || (
    Boolean(startDate && endDate)
    && startDate <= endDate
    && endDate <= bangkokTodayKey()
    && customSpan <= 90
  );
  const report = useQuery({
    queryKey: ["admin-analytics", range, startDate, endDate],
    queryFn: () => requestAnalytics(range, startDate, endDate),
    enabled: customDatesValid,
    staleTime: 5 * 60 * 1000,
  });
  function toggleWidget(id: WidgetId, visible: boolean) {
    setWidgets((current) => {
      const next = { ...current, [id]: visible };
      window.localStorage.setItem("admin-analytics-widgets-v1", JSON.stringify(next));
      return next;
    });
  }

  if (!customDatesValid) {
    return (
      <section className="admin-section admin-analytics" aria-label="Site analytics">
        <div className="admin-analytics-toolbar">
          <div><span className="mini-label">CONSENTED, PSEUDONYMOUS DATA</span><h2>Traffic &amp; engagement</h2></div>
          <div className="admin-analytics-controls">
            <select aria-label="Analytics date range" value={range} onChange={(event) => setRange(event.target.value as Range)}>
              <option value="today">Today</option><option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option><option value="90d">Last 90 days</option>
              <option value="custom">Custom range</option>
            </select>
            {range === "custom" && <>
              <label>From <input type="date" max={bangkokTodayKey()} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
              <label>To <input type="date" max={bangkokTodayKey()} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
            </>}
          </div>
        </div>
        <p className="admin-analytics-note" role="status">Choose valid dates within the last 90 days. Analytics history is retained for 90 days.</p>
      </section>
    );
  }

  if (report.isLoading) return <LoadingPanel label="Loading site analytics" />;
  if (report.isError || !report.data) {
    return <ErrorPanel message={analyticsErrorMessage(report.error)} retry={() => void report.refetch()} />;
  }

  const data = report.data;
  const metrics = [
    { label: "Unique visitors · selected period", value: data.metrics.visitors.toLocaleString(), Icon: Users },
    { label: "Visitors today", value: data.metrics.todayVisitors.toLocaleString(), Icon: Activity },
    { label: "Visitors · last 7 days", value: data.metrics.weekVisitors.toLocaleString(), Icon: Users },
    { label: "Visitors · last 30 days", value: data.metrics.monthVisitors.toLocaleString(), Icon: Users },
    { label: "Page views", value: data.metrics.pageViews.toLocaleString(), Icon: Eye },
    { label: "Average session", value: formatDuration(data.metrics.averageSessionSeconds), Icon: Timer },
    { label: "Pages / session", value: data.metrics.sessions ? (data.metrics.pageViews / data.metrics.sessions).toFixed(2) : "0.00", Icon: Eye },
    { label: "New registrations", value: data.metrics.newRegistrations.toLocaleString(), Icon: Users },
    { label: "Returning visitors", value: data.metrics.returningVisitors.toLocaleString(), Icon: Users },
    { label: "Bounce rate", value: `${data.metrics.bounceRate.toFixed(1)}%`, Icon: Activity },
    { label: "Live sessions", value: data.metrics.activeSessions.toLocaleString(), Icon: Activity },
  ];

  return (
    <section className="admin-section admin-analytics" aria-label="Site analytics">
      <div className="admin-analytics-toolbar">
        <div>
          <span className="mini-label">CONSENTED, PSEUDONYMOUS DATA</span>
          <h2>Traffic &amp; engagement</h2>
          <p>Analytics excludes visitors who decline or have not chosen. Admin pages and account identifiers are not included.</p>
        </div>
        <div className="admin-analytics-controls">
          <label>
            <span className="sr-only">Analytics date range</span>
            <select value={range} onChange={(event) => setRange(event.target.value as Range)}>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
          {range === "custom" && <>
            <label>From <input type="date" max={bangkokTodayKey()} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
            <label>To <input type="date" max={bangkokTodayKey()} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          </>}
          <button type="button" onClick={() => void report.refetch()} aria-label="Refresh analytics" title="Refresh analytics">
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" onClick={() => downloadReport(data)}>
            <Download size={15} /> Export CSV
          </button>
          <button type="button" disabled={excelExporting} onClick={() => {
            setExcelExportError("");
            setExcelExporting(true);
            void downloadExcelReport(data).catch((error: unknown) => {
              setExcelExportError(error instanceof Error ? error.message : "Excel export failed.");
            }).finally(() => setExcelExporting(false));
          }}>
            <FileSpreadsheet size={15} /> {excelExporting ? "Preparing…" : "Export Excel"}
          </button>
            <button type="button" onClick={() => window.print()}>
              <Printer size={15} /> Print / PDF
            </button>
            <details className="admin-analytics-customize">
              <summary>Widgets</summary>
              <div className="admin-analytics-widget-menu">
                {DASHBOARD_WIDGETS.map(({ id, label }) => (
                  <label key={id}><input type="checkbox" checked={widgets[id]} onChange={(event) => toggleWidget(id, event.target.checked)} />{label}</label>
                ))}
              </div>
            </details>
        </div>
      </div>
      {excelExportError && <p className="admin-analytics-note" role="alert">{excelExportError}</p>}

      {widgets.summary && <div className="admin-analytics-kpis">
        {metrics.map(({ label, value, Icon }) => (
          <article className="admin-analytics-kpi" key={label}>
            <span><Icon size={16} aria-hidden="true" />{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>}

      <div className="admin-analytics-chart-grid">
        {widgets.trend && <section className="admin-analytics-card admin-analytics-trend">
          <div className="admin-analytics-card-heading">
            <div><h3>Visitors and activity over time</h3><p>Daily visitors, sessions, page views and registrations</p></div>
          </div>
          <div className="admin-analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#e8edf3" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={22} tick={{ fill: "#667085", fontSize: 11 }} />
                <YAxis allowDecimals={false} width={38} tick={{ fill: "#667085", fontSize: 11 }} />
                <Tooltip labelFormatter={(label) => formatDay(String(label))} />
                <Area type="monotone" dataKey="visitors" name="Visitors" stroke="#1d4ed8" fill="#1d4ed8" fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#159779" fill="#159779" fillOpacity={0.08} strokeWidth={2} />
                <Area type="monotone" dataKey="pageViews" name="Page views" stroke="#d28a16" fill="#d28a16" fillOpacity={0.06} strokeWidth={2} />
                <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#a3488f" fill="#a3488f" fillOpacity={0.04} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {!data.registrationsComplete && <p className="admin-analytics-note">Registration chart is capped at the latest 25,000 accounts for this range.</p>}
        </section>}

        {widgets.pages && <section className="admin-analytics-card">
          <div className="admin-analytics-card-heading"><div><h3>Most visited pages</h3><p>Page views from opted-in sessions</p></div></div>
          {data.topPages.length ? (
            <div className="admin-analytics-chart admin-analytics-ranking">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...data.topPages].reverse()} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#e8edf3" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "#667085", fontSize: 10 }} />
                  <YAxis type="category" dataKey="key" width={102} tickFormatter={(key) => PAGE_LABELS[String(key)] ?? String(key)} tick={{ fill: "#44516a", fontSize: 11 }} />
                  <Tooltip formatter={(value) => [value, "Views"]} />
                  <Bar dataKey="count" name="Views" fill="#1d4ed8" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="admin-analytics-empty">No consented page views yet.</p>}
          {data.pagePerformance.length > 0 && (
            <div className="admin-analytics-page-table-scroll">
              <table className="admin-analytics-page-table">
                <thead><tr><th>Page</th><th>Views</th><th>Landings</th><th>Exits</th><th>Avg. time</th></tr></thead>
                <tbody>
                  {data.pagePerformance.map((item) => (
                    <tr key={item.key}>
                      <th scope="row">{PAGE_LABELS[item.key] ?? item.key}</th>
                      <td>{item.views.toLocaleString()}</td>
                      <td>{item.landingSessions.toLocaleString()}</td>
                      <td>{item.exitSessions.toLocaleString()}</td>
                      <td>{formatDuration(item.averageSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>}
      </div>

      {widgets.breakdowns && <div className="admin-analytics-secondary-grid">
        <CountList title="Most used features" items={data.topFeatures} labelMap={FEATURE_LABELS} />
        <CountList title="Traffic sources" items={data.sources} />
        <CountList title="Device types" items={data.devices} />
        <CountList title="Browsers" items={data.browsers} />
      </div>}

      <div className="admin-analytics-lower-grid">
        {widgets.live && <section className="admin-analytics-card">
          <div className="admin-analytics-card-heading"><h3>Live activity</h3><span>Sessions seen in the last 5 minutes</span></div>
          {data.activePages.length ? (
            <ul className="admin-analytics-count-list">
              {data.activePages.map((item) => (
                <li key={item.pageKey}>
                  <span>{PAGE_LABELS[item.pageKey] ?? item.pageKey}</span>
                  <strong>{item.activeSessions} active</strong>
                </li>
              ))}
            </ul>
          ) : <p className="admin-analytics-empty">No opted-in active sessions right now.</p>}
        </section>}

        <section className="admin-analytics-card">
          <div className="admin-analytics-card-heading"><h3>Account and data status</h3></div>
          <ul className="admin-analytics-status-list">
            <li><span>Registered accounts</span><strong>{data.metrics.registeredUsers.toLocaleString()}</strong></li>
            <li><span>Returning visitors</span><strong>{data.metrics.returningVisitors.toLocaleString()}</strong></li>
            <li><span>Bounce rate</span><strong>{data.metrics.bounceRate.toFixed(1)}%</strong></li>
            <li><span>Subscriptions</span><strong>Not configured</strong></li>
            <li><span>Sign-in event totals</span><strong>Not collected</strong></li>
            <li><span>Password values</span><strong>Never stored</strong></li>
          </ul>
          <p className="admin-analytics-note"><ShieldCheck size={14} /> Passwords stay with the sign-in provider. No password values or password history are available here. User accounts still show their latest sign-in date in the Users tab.</p>
        </section>
      </div>

      {widgets.activity && <section className="admin-analytics-card">
        <div className="admin-analytics-card-heading">
          <div><h3>Recent anonymous activity</h3><p>Page names and fixed feature events only; no account details or search content</p></div>
        </div>
        {data.recentEvents.length ? (
          <ul className="admin-analytics-event-list">
            {data.recentEvents.map((event, index) => (
              <li key={`${event.createdAt}-${event.eventType}-${index}`}>
                <span className="admin-analytics-event-type">
                  {event.eventType === "feature_use"
                    ? FEATURE_LABELS[event.featureKey ?? ""] ?? "Feature use"
                    : event.eventType === "page_view" ? "Page view" : "Session started"}
                </span>
                <span>{event.pageKey ? PAGE_LABELS[event.pageKey] ?? event.pageKey : "—"}</span>
                <time dateTime={event.createdAt}>{formatEventTime(event.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : <p className="admin-analytics-empty">No consented activity recorded yet.</p>}
      </section>}

      <p className="admin-analytics-footnote">
        Metrics start after the next publish and cannot be backfilled. Counts exclude visitors who decline analytics; location-level data and account-linked browsing history are not collected. The retention period is 90 days.
      </p>
    </section>
  );
}
