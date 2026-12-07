import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Eye, Globe2, MousePointer2, RefreshCw, ShieldCheck } from "lucide-react";
import type { AdminAggregateAnalyticsReport } from "@workspace/api-client-react";
import { adminFetch } from "../lib/admin-fetch";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminAggregateAnalytics.css";

type ReportDays = 7 | 30 | 90;

const PAGE_LABELS: Record<string, string> = {
  home: "Home",
  metro: "Metro guide",
  hotels: "Hotels",
  food: "Eat & drink",
  attractions: "Attractions",
  markets: "Markets",
  dashboard: "Dashboard",
  profile: "Profile",
  trips: "Trip planner",
  community: "Community",
  feedback: "Feedback",
  other: "Other public page",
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

async function loadAggregateAnalytics(days: ReportDays): Promise<AdminAggregateAnalyticsReport> {
  const response = await adminFetch(`/api/admin/analytics/aggregate?days=${days}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json() as Promise<AdminAggregateAnalyticsReport>;
}

function formatCountry(code: string): string {
  if (code === "ZZ") return "Country unavailable";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function AggregateBarList({
  rows,
  label,
  countLabel,
}: {
  rows: Array<{ label: string; count: number }>;
  label: string;
  countLabel: string;
}) {
  const maximum = Math.max(1, ...rows.map((row) => row.count));
  if (!rows.length) {
    return <div className="aggregate-empty">Not enough data to show a breakdown yet.</div>;
  }
  return (
    <ol className="aggregate-list" aria-label={label}>
      {rows.map((row) => (
        <li key={row.label}>
          <div className="aggregate-row-label">
            <span>{row.label}</span>
            <strong>{formatNumber(row.count)} {countLabel}</strong>
          </div>
          <span className="aggregate-track" aria-hidden="true">
            <span style={{ width: `${Math.max(4, (row.count / maximum) * 100)}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function AdminAnalytics() {
  const [days, setDays] = useState<ReportDays>(30);
  const report = useQuery({
    queryKey: ["admin-aggregate-analytics", days],
    queryFn: () => loadAggregateAnalytics(days),
    staleTime: 30_000,
  });

  const data = report.data;
  const countries = data?.countries.map((item) => ({
    label: formatCountry(item.countryCode),
    count: item.pageViews,
  })) ?? [];
  const pages = data?.pages.map((item) => ({
    label: PAGE_LABELS[item.pageKey] ?? "Other public page",
    count: item.views,
  })) ?? [];
  const features = data?.features.map((item) => ({
    label: `${FEATURE_LABELS[item.featureKey] ?? "Other feature"} · ${PAGE_LABELS[item.pageKey] ?? "Other page"}`,
    count: item.uses,
  })) ?? [];

  return (
    <section className="admin-section aggregate-analytics" aria-label="Aggregate website analytics">
      <header className="aggregate-header">
        <div>
          <div className="aggregate-eyebrow"><ShieldCheck size={15} /> AGGREGATE COUNTS ONLY</div>
          <h2>Website Analytics</h2>
          <p>See which countries, pages and features have the most activity—without visitor profiles.</p>
        </div>
        <button
          type="button"
          className="aggregate-refresh"
          onClick={() => void report.refetch()}
          disabled={report.isFetching}
        >
          <RefreshCw size={16} className={report.isFetching ? "aggregate-spin" : ""} />
          {report.isFetching ? "Refreshing" : "Refresh"}
        </button>
      </header>

      <div className="aggregate-period" role="group" aria-label="Report period">
        {([7, 30, 90] as const).map((option) => (
          <button
            key={option}
            type="button"
            className={days === option ? "is-active" : ""}
            aria-pressed={days === option}
            onClick={() => setDays(option)}
          >
            {option} days
          </button>
        ))}
        {data && <span>{data.fromDay} to {data.throughDay} · Bangkok dates</span>}
      </div>

      {report.isError && !data && (
        <div className="aggregate-error" role="alert">
          <strong>Analytics could not be loaded</strong>
          <p>{adminErrorMessage(report.error, "The aggregate report could not be loaded.")}</p>
          <button type="button" onClick={() => void report.refetch()}>Try again</button>
        </div>
      )}

      {report.isLoading && (
        <div className="aggregate-loading" aria-label="Loading analytics">
          <i /><i /><i />
        </div>
      )}

      {data && (
        <>
          {report.isError && <p className="aggregate-stale" role="status">Refresh failed; showing the last loaded report.</p>}
          <div className="aggregate-kpis">
            <article><span><Eye size={16} /> Page views</span><strong>{formatNumber(data.pageViews)}</strong><small>Not unique visitors</small></article>
            <article><span><MousePointer2 size={16} /> Feature uses</span><strong>{formatNumber(data.featureUses)}</strong><small>Approved feature categories</small></article>
            <article><span><Globe2 size={16} /> Countries shown</span><strong>{formatNumber(data.countries.length)}</strong><small>Groups with at least 5 page views</small></article>
          </div>

          <div className="aggregate-panels">
            <section className="aggregate-panel">
              <h3><Globe2 size={17} /> Countries</h3>
              <p>Country is based on the platform-provided country code. Small groups are hidden.</p>
              <AggregateBarList rows={countries} label="Page views by country" countLabel="views" />
            </section>
            <section className="aggregate-panel">
              <h3><Eye size={17} /> Popular pages</h3>
              <p>Page view totals; the app does not count or identify individual visitors.</p>
              <AggregateBarList rows={pages} label="Popular pages" countLabel="views" />
            </section>
            <section className="aggregate-panel aggregate-panel-wide">
              <h3><BarChart3 size={17} /> Popular features</h3>
              <p>Only allowlisted feature categories are counted; search text and form contents are not sent.</p>
              <AggregateBarList rows={features} label="Popular features" countLabel="uses" />
            </section>
          </div>
          <footer className="aggregate-footnote">
            No visitor/session IDs, account links, raw URLs or performance samples are used for this report.
            Counts below five are omitted from category breakdowns. Data is retained for up to 90 days.
          </footer>
        </>
      )}
    </section>
  );
}
