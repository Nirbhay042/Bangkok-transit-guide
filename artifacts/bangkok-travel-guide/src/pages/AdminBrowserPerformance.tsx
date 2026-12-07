import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw } from "lucide-react";
import {
  getGetAdminBrowserPerformanceQueryKey,
  useGetAdminBrowserPerformance,
} from "@workspace/api-client-react";
import type { AdminBrowserPerformance as Report, GetAdminBrowserPerformanceDays } from "@workspace/api-client-react";
import { ErrorPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminBrowserPerformance.css";

/** Display convention only: fewer samples than this are flagged as limited. Not a quality threshold. */
const LIMITED_SAMPLES = 20;

const METRIC_INFO: Record<string, { name: string; unit: "ms" | "unitless" }> = {
  FCP: { name: "First Contentful Paint", unit: "ms" },
  LCP: { name: "Largest Contentful Paint", unit: "ms" },
  INP: { name: "Interaction to Next Paint", unit: "ms" },
  TTFB: { name: "Time to First Byte", unit: "ms" },
  CLS: { name: "Cumulative Layout Shift", unit: "unitless" },
};
const RELIABILITY_INFO: Record<string, string> = {
  JS_ERROR: "Uncaught script error",
  REJECTION: "Unhandled promise rejection",
  IMAGE_ERROR: "Image failed to load",
};

function unitOf(metric: string) { return METRIC_INFO[metric]?.unit ?? "ms"; }
function value(metric: string, n: number): string {
  return unitOf(metric) === "unitless" ? n.toFixed(3) : `${Math.round(n).toLocaleString()} ms`;
}
function when(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
function cell(v: unknown) {
  const t = String(v ?? "");
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function downloadCsv(r: Report) {
  const rows: unknown[][] = [
    ["# Bangkok Transit Guide browser performance aggregates (not per-request logs)"],
    [`# Range: last ${r.days} days; sample rate ${r.sampleRate} of opted-in initial document loads; browser-reported, not a lab audit`],
    ["section", "pageKey", "device", "metric", "unit", "samples", "p75", "maximum", "limitedSample"],
    ...r.metrics.map((m) => ["performance", m.pageKey, m.device, m.metric, unitOf(m.metric) === "ms" ? "milliseconds" : "unitless", m.samples, m.p75, m.maximum, m.samples < LIMITED_SAMPLES ? "yes" : "no"]),
    [],
    ["section", "pageKey", "type", "documentsWithOccurrence", "lastSeenAt"],
    ...r.reliability.map((x) => ["reliability", x.pageKey, x.metric, x.occurrences, x.lastSeenAt]),
  ];
  const csv = "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `bangkok-transit-guide-browser-performance-${r.days}d-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminBrowserPerformance() {
  const cache = useQueryClient();
  const [days, setDays] = useState<GetAdminBrowserPerformanceDays>(30);
  const [metric, setMetric] = useState("all");
  const [device, setDevice] = useState("all");
  const params = { days };
  const report = useGetAdminBrowserPerformance(params, {
    query: {
      queryKey: getGetAdminBrowserPerformanceQueryKey(params),
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
      placeholderData: (prev) => prev,
    },
  });
  const r = report.data;
  const metricOptions = useMemo(() => Array.from(new Set(r?.metrics.map((m) => m.metric) ?? [])).sort(), [r]);
  const deviceOptions = useMemo(() => Array.from(new Set(r?.metrics.map((m) => m.device) ?? [])).sort(), [r]);
  const rows = useMemo(() => (r?.metrics ?? []).filter((m) => (metric === "all" || m.metric === metric) && (device === "all" || m.device === device)), [r, metric, device]);
  const pct = r ? `${Math.round(r.sampleRate * 1000) / 10}%` : null;

  return (
    <section className="admin-monitor-group admin-bperf" aria-labelledby="bperf-title">
      <header>
        <div><span className="mini-label">BROWSER PERFORMANCE</span><h3 id="bperf-title">Historical performance samples</h3></div>
        <div className="admin-bperf-tools">
          <label className="admin-user-filter">Range
            <select value={days} onChange={(e) => setDays(Number(e.target.value) as GetAdminBrowserPerformanceDays)} data-testid="select-bperf-days">
              <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
            </select>
          </label>
          <button type="button" className="admin-action" disabled={report.isFetching} onClick={() => void cache.invalidateQueries({ queryKey: getGetAdminBrowserPerformanceQueryKey() })} data-testid="button-bperf-refresh">
            <RefreshCw size={14} aria-hidden="true" />{report.isFetching ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" className="admin-action" disabled={!r} onClick={() => r && downloadCsv(r)} data-testid="button-bperf-csv">
            <Download size={14} aria-hidden="true" />Aggregates CSV
          </button>
        </div>
      </header>

      <ul className="admin-monitor-caveats" aria-label="How this data is collected">
        <li>New browser performance samples are no longer collected. Existing samples were collected only from visitors who previously enabled the separate performance option and will expire under the 90-day retention limit.</li>
        <li>{pct
          ? `Historical sample rate was ${pct} of opted-in initial document loads. Single-page navigations after the first load were not measured.`
          : "Historical samples measured the initial document only; single-page navigations after the first load were not measured."}</li>
        <li>No visitor, session or account identifiers, full URLs, raw error messages, stacks or device details are stored. Only an approved page key and a coarse device class are kept. Admin, profile, sign-in and other private routes send nothing.</li>
        <li>Browser support varies. INP appears only after an interaction, and some metrics are finalized when the page is hidden. This is browser-reported field data, not an independent lab audit. Data is retained for 90 days.</li>
        <li>An empty table means no qualifying samples yet, not zero problems.</li>
      </ul>

      {report.isLoading ? (
        <div className="admin-monitor-skeleton" role="status" aria-label="Loading browser performance"><span /><span /></div>
      ) : report.isError || !r ? (
        <ErrorPanel message={adminErrorMessage(report.error, "Browser performance data could not be loaded.")} retry={() => report.refetch()} />
      ) : (
        <>
          <div className="admin-bperf-subhead">
            <h4>Page load metrics, last {r.days} days</h4>
            {r.metrics.length > 0 && (
              <div className="admin-bperf-filters">
                <label className="admin-user-filter">Metric
                  <select value={metric} onChange={(e) => setMetric(e.target.value)} data-testid="select-bperf-metric">
                    <option value="all">All metrics</option>
                    {metricOptions.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
                <label className="admin-user-filter">Device
                  <select value={device} onChange={(e) => setDevice(e.target.value)} data-testid="select-bperf-device">
                    <option value="all">All devices</option>
                    {deviceOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
              </div>
            )}
          </div>
          <p className="admin-monitor-note">FCP, LCP, INP and TTFB are in milliseconds. CLS is a unitless layout-shift score. Rows with fewer than {LIMITED_SAMPLES} samples are marked limited and should not be read as stable conclusions.</p>
          {rows.length === 0 ? (
            <p className="admin-empty">{r.metrics.length === 0 ? "No qualifying samples in this range yet." : "No rows match these filters."}</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">Browser performance by page, device and metric</caption>
                <thead><tr><th scope="col">Page</th><th scope="col">Device</th><th scope="col">Metric</th><th scope="col" className="admin-monitor-num">Samples</th><th scope="col" className="admin-monitor-num">p75</th><th scope="col" className="admin-monitor-num">Max</th></tr></thead>
                <tbody>{rows.map((m) => (
                  <tr key={`${m.pageKey}-${m.device}-${m.metric}`}>
                    <td><code>{m.pageKey}</code></td>
                    <td>{m.device}</td>
                    <td><strong>{m.metric}</strong><span>{METRIC_INFO[m.metric]?.name ?? "Browser metric"} · {unitOf(m.metric) === "ms" ? "milliseconds" : "unitless"}</span></td>
                    <td className="admin-monitor-num">{m.samples.toLocaleString()}{m.samples < LIMITED_SAMPLES && <span className="admin-bperf-limited">limited sample</span>}</td>
                    <td className="admin-monitor-num">{value(m.metric, m.p75)}</td>
                    <td className="admin-monitor-num">{value(m.metric, m.maximum)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}

          <div className="admin-bperf-subhead"><h4>Reliability signals, last {r.days} days</h4></div>
          <p className="admin-monitor-note">Each type is counted at most once per sampled document. These are not totals of all errors and not crash rates.</p>
          {r.reliability.length === 0 ? <p className="admin-empty">No reliability signals from sampled documents in this range.</p> : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">Reliability signals by page</caption>
                <thead><tr><th scope="col">Page</th><th scope="col">Type</th><th scope="col" className="admin-monitor-num">Sampled documents</th><th scope="col">Last seen</th></tr></thead>
                <tbody>{r.reliability.map((x) => (
                  <tr key={`${x.pageKey}-${x.metric}`}>
                    <td><code>{x.pageKey}</code></td>
                    <td><strong>{x.metric}</strong><span>{RELIABILITY_INFO[x.metric] ?? "Generic browser signal"}</span></td>
                    <td className="admin-monitor-num">{x.occurrences.toLocaleString()}</td>
                    <td>{when(x.lastSeenAt)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
