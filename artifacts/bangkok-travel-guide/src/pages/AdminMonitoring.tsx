import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Printer, RefreshCw } from "lucide-react";
import {
  getGetAdminMonitoringSnapshotQueryKey,
  useGetAdminMonitoringSnapshot,
} from "@workspace/api-client-react";
import type { AdminMonitoringSnapshot } from "@workspace/api-client-react";
import { ErrorPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminMonitoring.css";

const NA = "Not reported";

function bytes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NA;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let n = value;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i += 1; }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function num(value: number | null | undefined): string {
  return value === null || value === undefined ? NA : value.toLocaleString();
}
function ms(value: number | null | undefined): string {
  return value === null || value === undefined ? NA : `${value.toFixed(1)} ms`;
}
function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? NA : `${value.toFixed(1)}%`;
}
function duration(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m`;
}
function when(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}
function yesNo(value: boolean): string { return value ? "Configured" : "Not configured"; }

function Value({ text }: { text: string }) {
  return text === NA ? <span className="admin-monitor-unavailable">{NA}</span> : <>{text}</>;
}
function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <div><dt>{label}</dt><dd><Value text={value} />{hint && <small>{hint}</small>}</dd></div>;
}
function Group({ id, eyebrow, title, aside, note, children }: { id: string; eyebrow: string; title: string; aside?: string; note?: string; children: ReactNode }) {
  return (
    <section className="admin-monitor-group" aria-labelledby={`mon-${id}`}>
      <header><div><span className="mini-label">{eyebrow}</span><h3 id={`mon-${id}`}>{title}</h3></div>{aside && <span>{aside}</span>}</header>
      {note && <p className="admin-monitor-note">{note}</p>}
      {children}
    </section>
  );
}

const CAVEATS = [
  "Aggregates may lag up to 15 seconds; row counts marked as estimates come from database statistics.",
  "Bytes are HTTP Content-Length counts, not whole-deployment bandwidth.",
  "CPU and memory describe one runtime instance, not total published deployment capacity. Runtime disk is ephemeral and is not App Storage.",
  "Runtime status means this monitoring request completed; it is not a capacity or availability guarantee.",
  "A 401 or 403 API response is not a failed-password login. Content Security Policy is currently report-only, not enforced.",
  "No IP addresses, account identifiers, query strings, request bodies or raw user-agents are collected.",
  "Index counters are since the last PostgreSQL stats reset; low scans alone are not a reason to drop an index. Slow-query aggregates require pg_stat_statements.",
  "Replit Cloud → Monitoring shows deployment health and request metrics; platform monitoring history is separate from this panel.",
  "Replit-managed scheduled backups and point-in-time recovery are controlled in Database → Production → Settings → Advanced; this panel does not perform restores.",
  "Not covered by this endpoint: provider quotas, MFA or session policy, SSL expiry, or a tested staging restore.",
];

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(s: AdminMonitoringSnapshot): string {
  const rows: unknown[][] = [["section", "metric", "value"]];
  const add = (section: string, metric: string, value: unknown) => rows.push([section, metric, value ?? "not reported"]);
  add("snapshot", "sampledAt", s.sampledAt);
  add("snapshot", "retentionDays", s.retentionDays);
  const sv = s.service;
  add("service", "status", sv.status); add("service", "processUptimeSeconds", sv.processUptimeSeconds);
  add("service", "nodeVersion", sv.nodeVersion); add("service", "environment", sv.environment);
  add("service", "cpuPercentOfHostCores", sv.cpuPercent); add("service", "cpuQuotaCores", sv.cpuQuotaCores);
  add("service", "cpuHostCoreCount", sv.cpuHostCoreCount);
  add("service", "eventLoopDelayMs", sv.eventLoopDelayMs > 0 ? sv.eventLoopDelayMs : "not reported");
  Object.entries(sv.memory).forEach(([k, v]) => add("service.memory", k, v));
  add("service.filesystem", "totalBytes", sv.filesystem?.totalBytes); add("service.filesystem", "usedBytes", sv.filesystem?.usedBytes);
  add("service.filesystem", "freeBytes", sv.filesystem?.freeBytes); add("service.filesystem", "note", sv.filesystemNote);
  const db = s.database;
  add("database", "status", db.status); add("database", "probeLatencyMs", db.probeLatencyMs); add("database", "sizeBytes", db.sizeBytes);
  add("database", "tableCount", db.tableCount); add("database", "estimatedRows", db.estimatedRows); add("database", "activeConnections", db.activeConnections);
  add("database.pool", "total", db.pool.total); add("database.pool", "idle", db.pool.idle); add("database.pool", "waiting", db.pool.waiting);
  db.topTables.forEach((t) => { add("database.table", `${t.table}.bytes`, t.bytes); add("database.table", `${t.table}.estimatedRows`, t.estimatedRows); });
  add("database.diagnostics", "indexStatsAvailable", db.diagnostics.indexStatsAvailable);
  add("database.diagnostics", "lockWaitsAvailable", db.diagnostics.lockWaits.available);
  add("database.diagnostics", "lockWaitCount", db.diagnostics.lockWaits.waitingCount);
  add("database.diagnostics", "longestLockWaitSeconds", db.diagnostics.lockWaits.longestWaitSeconds);
  add("database.diagnostics", "slowQueryStatsAvailable", db.diagnostics.slowQueries.available);
  db.diagnostics.indexes.forEach((i) => add("database.index", `${i.table}.${i.index}`, `bytes=${i.sizeBytes}; scans=${i.scans}; tuplesRead=${i.tuplesRead}; tuplesFetched=${i.tuplesFetched}`));
  db.diagnostics.slowQueries.entries.forEach((q) => add("database.slowQueryAggregate", q.queryId, `calls=${q.calls}; meanMs=${q.meanMs}; maxMs=${q.maxMs}; totalMs=${q.totalMs}`));
  const a = s.api;
  (["requests24h", "requests30d", "errors24h", "rateLimited24h", "unauthorizedResponses24h", "forbiddenResponses24h", "requestBytes24h", "responseBytes24h"] as const)
    .forEach((k) => add("api", k, a[k]));
  add("api", "averageLatencyMs24h", a.requests24h > 0 ? a.averageLatencyMs24h : "not reported");
  a.routes.forEach((r) => add("api.route", `${r.method} ${r.route}`, `requests=${r.requests}; errors=${r.errors}; avgMs=${r.averageLatencyMs}; maxMs=${r.maxLatencyMs}`));
  a.daily.forEach((d) => add("api.daily", d.day, `requests=${d.requests}; errors=${d.errors}`));
  Object.entries(s.security).forEach(([k, v]) => add("security (configured controls)", k, v));
  s.integrations.forEach((i) => add("integration (configuration only)", i.name, `${i.configured ? "configured" : "not configured"}; ${i.status}`));
  s.restarts.forEach((r) => add("process start", String(r.id), `${r.startedAt}; ${r.nodeVersion}; ${r.environment}`));
  s.notes.forEach((n, idx) => add("note", String(idx + 1), n));
  CAVEATS.forEach((c, idx) => add("caveat", String(idx + 1), c));
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

function downloadCsv(s: AdminMonitoringSnapshot) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + buildCsv(s)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-transit-guide-monitoring-${s.sampledAt.replace(/[:.]/g, "-")}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminMonitoring() {
  const cache = useQueryClient();
  const snapshot = useGetAdminMonitoringSnapshot({
    query: {
      queryKey: getGetAdminMonitoringSnapshotQueryKey(),
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
    },
  });
  const refresh = () => void cache.invalidateQueries({ queryKey: getGetAdminMonitoringSnapshotQueryKey() });
  const s = snapshot.data;

  return (
    <section className="admin-section admin-monitor" aria-label="Operational monitoring">
      <div className="admin-section-heading">
        <div><span className="mini-label">PRIVATE OPERATIONS</span><h2>Monitoring</h2></div>
        <span>Refreshes every 30 seconds while this tab is visible</span>
      </div>

      {snapshot.isLoading ? (
        <div className="admin-monitor-skeleton" role="status" aria-label="Loading monitoring snapshot">
          <span /><span /><span /><span />
        </div>
      ) : snapshot.isError || !s ? (
        <ErrorPanel message={adminErrorMessage(snapshot.error, "The monitoring snapshot could not be loaded.")} retry={() => snapshot.refetch()} />
      ) : (
        <>
          <div className="admin-monitor-toolbar">
            <p>Snapshot sampled <time dateTime={s.sampledAt}>{when(s.sampledAt)}</time>. Request aggregates are retained for {s.retentionDays} days.</p>
            <div className="admin-monitor-actions">
              <button type="button" className="admin-action" onClick={refresh} disabled={snapshot.isFetching} data-testid="button-monitoring-refresh">
                <RefreshCw size={15} aria-hidden="true" />{snapshot.isFetching ? "Refreshing…" : "Refresh"}
              </button>
              <button type="button" className="admin-action" onClick={() => downloadCsv(s)} data-testid="button-monitoring-csv">
                <Download size={15} aria-hidden="true" />Snapshot CSV
              </button>
              <button type="button" className="admin-action" onClick={() => window.print()} data-testid="button-monitoring-print">
                <Printer size={15} aria-hidden="true" />Print / save PDF
              </button>
            </div>
          </div>

          <ul className="admin-monitor-caveats" aria-label="How to read these figures">
            {CAVEATS.map((c) => <li key={c}>{c}</li>)}
          </ul>

          <div className="admin-monitor-summary" aria-label="Snapshot summary">
            <article><span>API runtime</span><strong>{s.service.status}</strong><small>Up {duration(s.service.processUptimeSeconds)} on this instance</small></article>
            <article><span>Database probe (SELECT 1)</span><strong>{s.database.status}</strong><small>{ms(s.database.probeLatencyMs)} round trip</small></article>
            <article><span>API requests, 24h</span><strong>{num(s.api.requests24h)}</strong><small>{num(s.api.errors24h)} 4xx/5xx responses</small></article>
            <article><span>Average latency, 24h</span><strong>{s.api.requests24h > 0 ? ms(s.api.averageLatencyMs24h) : NA}</strong><small>{num(s.api.requests30d)} requests in 30 days</small></article>
          </div>

          <Group id="service" eyebrow="SERVICE" title="This runtime instance" aside={`${s.service.environment} · Node ${s.service.nodeVersion}`}
            note="One process only. Values do not describe total published deployment capacity.">
            <dl className="admin-monitor-dl">
              <Fact label="Process uptime" value={duration(s.service.processUptimeSeconds)} />
              <Fact label="CPU usage" value={pct(s.service.cpuPercent)} hint={`Normalized to ${s.service.cpuHostCoreCount} host cores`} />
              <Fact label="CPU quota" value={s.service.cpuQuotaCores === null ? NA : `${s.service.cpuQuotaCores} cores`} hint="From cgroup, when exposed" />
              <Fact label="Event loop delay" value={s.service.eventLoopDelayMs > 0 ? ms(s.service.eventLoopDelayMs) : NA} />
              <Fact label="Resident memory (RSS)" value={bytes(s.service.memory.rssBytes)} />
              <Fact label="Heap used / total" value={`${bytes(s.service.memory.heapUsedBytes)} / ${bytes(s.service.memory.heapTotalBytes)}`} />
              <Fact label="Memory limit (cgroup)" value={bytes(s.service.memory.cgroupLimitBytes)} />
              <Fact label="Host-reported memory" value={`${bytes(s.service.memory.hostReportedFreeBytes)} free of ${bytes(s.service.memory.hostReportedTotalBytes)}`} hint="Host figure, may exceed this runtime's allowance" />
              <Fact label="Ephemeral disk used" value={s.service.filesystem ? `${bytes(s.service.filesystem.usedBytes)} of ${bytes(s.service.filesystem.totalBytes)}` : NA} hint={s.service.filesystem ? `${bytes(s.service.filesystem.freeBytes)} free` : undefined} />
            </dl>
            <p className="admin-monitor-note">{s.service.filesystemNote}</p>
          </Group>

          <Group id="database" eyebrow="DATABASE" title="PostgreSQL" aside={`Probe ${ms(s.database.probeLatencyMs)}`}>
            <dl className="admin-monitor-dl">
              <Fact label="Probe status" value={s.database.status} />
              <Fact label="Database size" value={bytes(s.database.sizeBytes)} />
              <Fact label="Tables" value={num(s.database.tableCount)} />
              <Fact label="Rows (estimate)" value={num(s.database.estimatedRows)} />
              <Fact label="Active connections" value={num(s.database.activeConnections)} hint="All clients on this database" />
              <Fact label="This process pool" value={`${s.database.pool.total} total · ${s.database.pool.idle} idle`} hint={`${s.database.pool.waiting} waiting`} />
            </dl>
            {s.database.topTables.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Largest tables by size</caption>
                  <thead><tr><th scope="col">Table</th><th scope="col" className="admin-monitor-num">Size</th><th scope="col" className="admin-monitor-num">Rows (estimate)</th></tr></thead>
                  <tbody>{s.database.topTables.map((t) => (
                    <tr key={t.table}><td><code>{t.table}</code></td><td className="admin-monitor-num">{bytes(t.bytes)}</td><td className="admin-monitor-num">{num(t.estimatedRows)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="admin-empty">No table size data was returned.</p>}
            <h4 className="admin-monitor-subheading">Database diagnostics</h4>
            <dl className="admin-monitor-dl">
              <Fact
                label="Lock waits"
                value={s.database.diagnostics.lockWaits.available
                  ? `${num(s.database.diagnostics.lockWaits.waitingCount)} waiting`
                  : NA}
                hint={s.database.diagnostics.lockWaits.available
                  ? `Longest current wait: ${s.database.diagnostics.lockWaits.longestWaitSeconds.toFixed(1)} seconds`
                  : "PostgreSQL lock statistics were unavailable"}
              />
              <Fact
                label="Slow-query aggregates"
                value={s.database.diagnostics.slowQueries.available ? "Available" : "Not enabled"}
                hint={s.database.diagnostics.slowQueries.available
                  ? "Query text and parameter values are intentionally hidden"
                  : s.database.diagnostics.slowQueries.reason}
              />
            </dl>
            {s.database.diagnostics.indexes.length > 0 && (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Largest PostgreSQL indexes and their accumulated usage counters</caption>
                  <thead><tr><th scope="col">Table</th><th scope="col">Index</th><th scope="col" className="admin-monitor-num">Size</th><th scope="col" className="admin-monitor-num">Scans</th><th scope="col" className="admin-monitor-num">Tuples read / fetched</th></tr></thead>
                  <tbody>{s.database.diagnostics.indexes.map((index) => (
                    <tr key={`${index.table}.${index.index}`}>
                      <td><code>{index.table}</code></td>
                      <td><code>{index.index}</code></td>
                      <td className="admin-monitor-num">{bytes(index.sizeBytes)}</td>
                      <td className="admin-monitor-num">{num(index.scans)}</td>
                      <td className="admin-monitor-num">{num(index.tuplesRead)} / {num(index.tuplesFetched)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {s.database.diagnostics.slowQueries.available && s.database.diagnostics.slowQueries.entries.length > 0 && (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Slow-query aggregates without SQL text</caption>
                  <thead><tr><th scope="col">Query fingerprint</th><th scope="col" className="admin-monitor-num">Calls</th><th scope="col" className="admin-monitor-num">Mean</th><th scope="col" className="admin-monitor-num">Maximum</th><th scope="col" className="admin-monitor-num">Total</th></tr></thead>
                  <tbody>{s.database.diagnostics.slowQueries.entries.map((query) => (
                    <tr key={query.queryId}>
                      <td><code>{query.queryId}</code></td>
                      <td className="admin-monitor-num">{num(query.calls)}</td>
                      <td className="admin-monitor-num">{ms(query.meanMs)}</td>
                      <td className="admin-monitor-num">{ms(query.maxMs)}</td>
                      <td className="admin-monitor-num">{ms(query.totalMs)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Group>

          <Group id="api" eyebrow="API TRAFFIC" title="Requests and responses, last 24 hours"
            note="401 and 403 counts are API authorization responses, not failed-password logins. Byte figures are HTTP Content-Length totals only.">
            <dl className="admin-monitor-dl">
              <Fact label="Requests, 24h" value={num(s.api.requests24h)} />
              <Fact label="Requests, 30d" value={num(s.api.requests30d)} />
              <Fact label="4xx/5xx responses" value={num(s.api.errors24h)} />
              <Fact label="401 Unauthorized" value={num(s.api.unauthorizedResponses24h)} />
              <Fact label="403 Forbidden" value={num(s.api.forbiddenResponses24h)} />
              <Fact label="429 Rate limited" value={num(s.api.rateLimited24h)} />
              <Fact label="Average latency" value={s.api.requests24h > 0 ? ms(s.api.averageLatencyMs24h) : NA} />
              <Fact label="Request bytes" value={bytes(s.api.requestBytes24h)} />
              <Fact label="Response bytes" value={bytes(s.api.responseBytes24h)} />
            </dl>
            {s.api.routes.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Per-route aggregates</caption>
                  <thead><tr><th scope="col">Route</th><th scope="col" className="admin-monitor-num">Requests</th><th scope="col" className="admin-monitor-num">Errors</th><th scope="col" className="admin-monitor-num">Avg</th><th scope="col" className="admin-monitor-num">Max</th></tr></thead>
                  <tbody>{s.api.routes.map((r) => (
                    <tr key={`${r.method} ${r.route}`}>
                      <td><code>{r.method} {r.route}</code></td>
                      <td className="admin-monitor-num">{num(r.requests)}</td>
                      <td className="admin-monitor-num">{num(r.errors)}</td>
                      <td className="admin-monitor-num">{ms(r.averageLatencyMs)}</td>
                      <td className="admin-monitor-num">{ms(r.maxLatencyMs)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="admin-empty">No API requests have been aggregated in this window yet.</p>}
            {s.api.daily.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Daily request totals</caption>
                  <thead><tr><th scope="col">Day</th><th scope="col" className="admin-monitor-num">Requests</th><th scope="col" className="admin-monitor-num">4xx/5xx</th></tr></thead>
                  <tbody>{s.api.daily.map((d) => (
                    <tr key={d.day}><td>{d.day}</td><td className="admin-monitor-num">{num(d.requests)}</td><td className="admin-monitor-num">{num(d.errors)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="admin-empty">No daily aggregates recorded yet.</p>}
          </Group>

          <div className="admin-monitor-split">
            <Group id="security" eyebrow="SECURITY CONTROLS" title="Configured controls"
              note="Lists how the app is configured. This is not an independent security scan or audit.">
              <dl className="admin-monitor-dl">
                <Fact label="Authentication" value={s.security.authentication} />
                <Fact label="Configured administrators" value={num(s.security.configuredAdminCount)} />
                <Fact label="Same-origin write guard" value={yesNo(s.security.sameOriginWriteGuard)} />
                <Fact label="API write rate limit" value={yesNo(s.security.apiWriteRateLimit)} />
                <Fact label="Helmet security headers" value={yesNo(s.security.helmetHeaders)} />
                <Fact label="HSTS in production" value={yesNo(s.security.hstsEnabledInProduction)} />
                <Fact label="Content Security Policy" value={s.security.contentSecurityPolicy} />
                <Fact label="Failed login history" value={s.security.failedLoginHistory} />
                <Fact label="IP and device tracking" value={s.security.ipAndDeviceTracking} />
              </dl>
            </Group>

            <Group id="integrations" eyebrow="INTEGRATIONS" title="Configuration presence"
              note="Shows whether settings exist. Credentials are never shown, and provider health or quotas are not checked.">
              {s.integrations.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th scope="col">Integration</th><th scope="col">Configuration</th><th scope="col">Detail</th></tr></thead>
                    <tbody>{s.integrations.map((i) => (
                      <tr key={i.name}>
                        <td><strong>{i.name}</strong></td>
                        <td><span className={`admin-status ${i.configured ? "is-healthy" : "is-unavailable"}`}>{i.configured ? "present" : "absent"}</span></td>
                        <td>{i.status}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <p className="admin-empty">No integrations are reported.</p>}
            </Group>
          </div>

          <Group id="restarts" eyebrow="PROCESS STARTS" title="Recorded process starts"
            note="Each row is a process start (deploys, scaling, restarts). It does not confirm an outage.">
            {s.restarts.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th scope="col">Started</th><th scope="col">Node</th><th scope="col">Environment</th></tr></thead>
                  <tbody>{s.restarts.map((r) => (
                    <tr key={r.id}><td>{when(r.startedAt)}</td><td><code>{r.nodeVersion}</code></td><td>{r.environment}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="admin-empty">No process starts are recorded in the retention window.</p>}
          </Group>

          {s.notes.length > 0 && (
            <Group id="notes" eyebrow="SERVER NOTES" title="Notes from the monitoring endpoint">
              <ul className="admin-monitor-caveats">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </Group>
          )}
        </>
      )}
    </section>
  );
}
