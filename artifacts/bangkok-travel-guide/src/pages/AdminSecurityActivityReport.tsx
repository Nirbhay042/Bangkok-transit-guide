import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetAdminSecurityActivityReportQueryKey,
  useConfirmAdminSecurityIncident,
  useGetAdminSecurityActivityReport,
  useReviewAdminSecurityAlert,
} from "@workspace/api-client-react";
import type {
  AdminSecurityActivityReportRange,
  GetAdminSecurityActivityReportParams,
} from "@workspace/api-client-react";
import { AlertTriangle, Check, Clock3, ShieldAlert, ShieldCheck } from "lucide-react";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminSecurityActivityReport.css";

const RANGE_OPTIONS: Array<{ value: AdminSecurityActivityReportRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "custom", label: "Custom dates" },
];

function when(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function count(value: number): string {
  return value.toLocaleString();
}

function categoryLabel(category: string): string {
  if (category === "auth_denial") return "Authorization response";
  if (category === "rate_limited") return "Rate limited";
  if (category === "not_found") return "Not found";
  return "Server error";
}

function reviewLabel(status: string): string {
  if (status === "confirmed_incident") return "Confirmed incident";
  if (status === "reviewed_signal") return "Reviewed signal only";
  return "Needs review";
}

export default function AdminSecurityActivityReport() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<AdminSecurityActivityReportRange>("7d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const customRangeReady = range !== "custom" || Boolean(startDate && endDate && startDate <= endDate);
  const params: GetAdminSecurityActivityReportParams = {
    range,
    ...(range === "custom" && startDate && endDate ? { startDate, endDate } : {}),
  };
  const report = useGetAdminSecurityActivityReport(params, {
    query: {
      queryKey: getGetAdminSecurityActivityReportQueryKey(params),
      enabled: customRangeReady,
      refetchInterval: 60_000,
      staleTime: 30_000,
    },
  });

  const refreshReport = () => {
    void queryClient.invalidateQueries({
      queryKey: getGetAdminSecurityActivityReportQueryKey(params),
    });
  };
  const reviewAlert = useReviewAdminSecurityAlert({
    mutation: { onSuccess: refreshReport },
  });
  const confirmIncident = useConfirmAdminSecurityIncident({
    mutation: { onSuccess: refreshReport },
  });

  const confirmed = report.data?.alerts.filter((alert) => alert.reviewStatus === "confirmed_incident") ?? [];
  const busy = reviewAlert.isPending || confirmIncident.isPending;

  return (
    <section className="admin-phase3-card admin-security-report" aria-label="Security activity report">
      <header>
        <div className="admin-phase3-card-icon is-security"><ShieldAlert size={17} /></div>
        <div>
          <h3>Security activity report</h3>
          <p>Aggregate API signals and administrator-reviewed incidents. Metrics do not identify people or prove an attack.</p>
        </div>
      </header>

      <div className="admin-security-report__filters">
        <label>
          Date range
          <select
            value={range}
            onChange={(event) => setRange(event.target.value as AdminSecurityActivityReportRange)}
            data-testid="security-report-range"
          >
            {RANGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        {range === "custom" && (
          <>
            <label>
              From
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} data-testid="security-report-start-date" />
            </label>
            <label>
              Through
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} data-testid="security-report-end-date" />
            </label>
          </>
        )}
        {report.data && (
          <span className="admin-security-report__sampled"><Clock3 size={14} /> Updated {when(report.data.sampledAt)}</span>
        )}
      </div>

      {range === "custom" && !customRangeReady && <p className="admin-phase3-note">Choose a valid start and end date.</p>}
      {report.isLoading && <p className="admin-phase3-note">Loading aggregate security activity…</p>}
      {report.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(report.error, "Security activity could not be loaded.")}</p>}
      {report.data && (
        <>
          <p className="admin-phase3-note">
            Reporting period: {report.data.startDate} through {report.data.endDate} · Bangkok local calendar · maximum 90 days.
          </p>
          <div className="admin-security-report__metrics">
            <article><span>API requests</span><strong>{count(report.data.metrics.requests)}</strong></article>
            <article><span>HTTP 401 / 403</span><strong>{count(report.data.metrics.authDenials)}</strong><small>Authorization responses, not login-failure counts</small></article>
            <article><span>HTTP 429</span><strong>{count(report.data.metrics.rateLimited)}</strong><small>Rate-limited requests</small></article>
            <article><span>HTTP 404</span><strong>{count(report.data.metrics.notFound)}</strong><small>May be old or mistyped links</small></article>
            <article><span>HTTP 5xx</span><strong>{count(report.data.metrics.serverErrors)}</strong><small>Application errors, not proof of attack</small></article>
            <article><span>Admin-route 401 / 403</span><strong>{count(report.data.metrics.adminRouteDenials)}</strong><small>Authorization outcomes on admin APIs</small></article>
            <article className="is-confirmed"><span>Confirmed incidents</span><strong>{count(report.data.metrics.confirmedIncidents)}</strong><small>Manually classified by an administrator</small></article>
          </div>

          <section className="admin-security-report__section" aria-label="Daily security activity">
            <div className="admin-security-report__section-heading"><h4>Daily activity</h4><span>Bangkok local dates</span></div>
            {report.data.daily.length === 0 ? <p className="admin-phase3-note">No API activity was recorded for this period.</p> : (
              <div className="admin-security-report__table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Requests</th><th>401 / 403</th><th>429</th><th>404</th><th>5xx</th></tr></thead>
                  <tbody>{report.data.daily.map((day) => (
                    <tr key={day.day}>
                      <td>{day.day}</td><td>{count(day.requests)}</td><td>{count(day.authDenials)}</td>
                      <td>{count(day.rateLimited)}</td><td>{count(day.notFound)}</td><td>{count(day.serverErrors)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-security-report__section" aria-label="Aggregated route signals">
            <div className="admin-security-report__section-heading"><h4>Routes with security-relevant responses</h4><span>{report.data.routes.length} groups · max 50</span></div>
            {report.data.routes.length === 0 ? <p className="admin-phase3-note">No 401, 403, 404, 429, or 5xx API responses were recorded in this period.</p> : (
              <div className="admin-security-report__table-wrap">
                <table>
                  <thead><tr><th>Route template</th><th>Method</th><th>Response</th><th>Count</th><th>Last observed</th></tr></thead>
                  <tbody>{report.data.routes.map((route, index) => (
                    <tr key={`${route.method}-${route.route}-${route.statusCode}-${index}`}>
                      <td><code>{route.route}</code></td>
                      <td>{route.method}</td>
                      <td><span className={`admin-security-report__status is-${route.category}`}>HTTP {route.statusCode} · {categoryLabel(route.category)}</span></td>
                      <td>{count(route.requests)}</td><td>{when(route.lastObservedAt)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-security-report__section" aria-label="Recorded server error references">
            <div className="admin-security-report__section-heading"><h4>Recorded server-error references</h4><span>5xx events only · max 25</span></div>
            <p className="admin-phase3-note">These are operational error records. They do not establish malicious activity. Other response categories are stored as aggregates, not individual requests.</p>
            {report.data.serverErrors.length === 0 ? <p className="admin-phase3-note">No recorded 5xx events in this period.</p> : (
              <div className="admin-security-report__table-wrap">
                <table>
                  <thead><tr><th>Event</th><th>UUID-shaped request reference</th><th>Route</th><th>Status</th><th>Occurrences</th><th>First / last seen</th></tr></thead>
                  <tbody>{report.data.serverErrors.map((error) => (
                    <tr key={error.eventReference}>
                      <td>{error.eventReference}</td>
                      <td>{error.requestReference ?? "Not available"}</td>
                      <td><code>{error.route}</code></td>
                      <td>HTTP {error.statusCode}</td>
                      <td>{count(error.occurrences)}</td>
                      <td>{when(error.firstSeenAt)}<br />{when(error.lastSeenAt)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-security-report__section" aria-label="Incident review">
            <div className="admin-security-report__section-heading">
              <h4><ShieldCheck size={16} /> Incident review</h4>
              <span>{confirmed.length} confirmed · {report.data.alerts.length} signals in range</span>
            </div>
            {report.data.alerts.length === 0 ? <p className="admin-phase3-note">No rule-based security signals were recorded in this date range.</p> : (
              <div className="admin-phase3-alert-list">
                {report.data.alerts.map((alert) => (
                  <article key={alert.id} className={`is-${alert.state}`}>
                    <span className={`admin-phase3-alert-mark is-${alert.severity}`}>
                      {alert.reviewStatus === "confirmed_incident" ? <Check size={14} /> : <AlertTriangle size={14} />}
                    </span>
                    <div className="admin-phase3-alert-copy">
                      <strong>{alert.title}</strong>
                      <p>{alert.summary}</p>
                      <small>{alert.state} · first seen {when(alert.firstTriggeredAt)} · last seen {when(alert.lastSeenAt)}</small>
                      <span className={`admin-security-report__review-state is-${alert.reviewStatus}`}>{reviewLabel(alert.reviewStatus)}</span>
                    </div>
                    <div className="admin-phase3-alert-actions">
                      {alert.reviewStatus === "needs_review" && (
                        <button type="button" data-testid={`review-security-alert-${alert.id}`} disabled={busy} onClick={() => reviewAlert.mutate({ alertId: alert.id })}>
                          Mark reviewed · signal only
                        </button>
                      )}
                      {alert.reviewStatus !== "confirmed_incident" && (
                        <button
                          type="button"
                          data-testid={`confirm-security-incident-${alert.id}`}
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("Record this as a confirmed incident? This saves your classification; it does not prove a platform-verified attack or block traffic.")) {
                              confirmIncident.mutate({ alertId: alert.id, data: { confirm: true } });
                            }
                          }}
                        >
                          Confirm incident
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {reviewAlert.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(reviewAlert.error, "The signal review state could not be saved.")}</p>}
            {confirmIncident.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(confirmIncident.error, "The incident classification could not be saved.")}</p>}
          </section>

          <section className="admin-security-report__scan" aria-label="Vulnerability scan results">
            <div className="admin-security-report__section-heading"><h4><ShieldAlert size={16} /> Vulnerability scan results</h4></div>
            <strong>Scan results are not connected to this report</strong>
            <p>{report.data.vulnerabilityScan.note}</p>
          </section>

          <details className="admin-security-report__caveats">
            <summary>How to interpret these results</summary>
            <ul>{report.data.caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}</ul>
          </details>
        </>
      )}
    </section>
  );
}
