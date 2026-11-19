import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Download, FileSpreadsheet, FileText, LockKeyhole, MailWarning, Printer, ShieldAlert, Workflow } from "lucide-react";
import "./AdminPhase3Operations.css";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { adminFetch } from "../lib/admin-fetch";

type SecuritySnapshot = {
  sampledAt: string;
  privacy: string;
  securitySignals: Array<{
    key: string;
    label: string;
    current: number;
    previous: number;
    change: string;
    changePercent: number | null;
  }>;
  routeSignals: Array<{ route: string; statusCode: number; requests: number }>;
  note: string;
  alerts: Array<{
    id: string;
    key: string;
    category: string;
    title: string;
    severity: string;
    state: "active" | "resolved";
    summary: string;
    currentValue: number | null;
    threshold: number | null;
    unit: string;
    firstTriggeredAt: string;
    lastSeenAt: string;
    resolvedAt: string | null;
    acknowledgedAt: string | null;
    delivery: "pending" | "sent" | "failed" | "not_configured";
  }>;
  alertDelivery: string;
  emailConfigured: boolean;
};

type AlertThresholds = {
  enabled: boolean;
  apiErrorRatePercent: number;
  averageApiLatencyMs: number;
  trafficSpikeMultiplier: number;
  rateLimitedRequests: number;
};

type AlertThresholdsResponse = { settings: AlertThresholds };

type AiReport = {
  title: string;
  summary: string;
  findings: string[];
  recommendations: string[];
  caveats: string[];
  periodDays: number;
  generatedAt: string;
  snapshot: Record<string, unknown>;
  disclaimer: string;
};

type WorkflowList = {
  availableApprovalSteps: number;
  workflows: Array<{
    id: string;
    title: string;
    request: string;
    action: { type: "update_alert_thresholds"; thresholds: AlertThresholds } | null;
    appliedAt: string | null;
    requiredSteps: number;
    completedSteps: number;
    status: "pending" | "approved" | "rejected";
    createdAt: string;
    requesterIsViewer: boolean;
    canReview: boolean;
    decisions: Array<{ step: number; decision: "approved" | "rejected"; decidedAt: string; comment: string }>;
  }>;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await adminFetch(url, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

function localTime(value: string): string {
  return new Date(value).toLocaleString();
}

function downloadJson(report: AiReport): void {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-admin-report-${report.periodDays}d-${report.generatedAt.slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(report: AiReport): void {
  const rows: string[][] = [
    ["Report", report.title],
    ["Period (days)", String(report.periodDays)],
    ["Generated at", report.generatedAt],
    ["Summary", report.summary],
    ...report.findings.map((item) => ["Finding", item]),
    ...report.recommendations.map((item) => ["Recommendation", item]),
    ...report.caveats.map((item) => ["Limitation", item]),
    ["Disclaimer", report.disclaimer],
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-admin-report-${report.periodDays}d-${report.generatedAt.slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function downloadExcelReport(report: AiReport): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bangkok Transit Guide";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Admin report");
  sheet.addRows([
    ["Report", report.title],
    ["Period (days)", report.periodDays],
    ["Generated at", report.generatedAt],
    [],
    ["Summary", report.summary],
    [],
    ["Findings"],
    ...report.findings.map((item) => [item]),
    [],
    ["Recommendations"],
    ...report.recommendations.map((item) => [item]),
    [],
    ["Limitations"],
    ...report.caveats.map((item) => [item]),
    [],
    ["Disclaimer", report.disclaimer],
  ]);
  sheet.getColumn(1).width = 24;
  sheet.getColumn(2).width = 100;
  sheet.eachRow((row, rowNumber) => {
    row.alignment = { vertical: "top", wrapText: true };
    if (rowNumber === 1 || ["Summary", "Findings", "Recommendations", "Limitations", "Disclaimer"].includes(String(row.getCell(1).value ?? ""))) {
      row.font = { bold: true, color: { argb: "FF17365D" } };
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FA" } };
    }
  });

  const snapshotSheet = workbook.addWorksheet("Metric snapshot");
  snapshotSheet.addRows([
    ["Metric", "Value"],
    ...Object.entries(report.snapshot).map(([key, value]) => [
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    ]),
  ]);
  snapshotSheet.columns = [{ width: 32 }, { width: 100 }];
  snapshotSheet.getRow(1).font = { bold: true, color: { argb: "FF17365D" } };
  snapshotSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FA" } };
  snapshotSheet.eachRow((row) => {
    row.alignment = { vertical: "top", wrapText: true };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bangkok-admin-report-${report.periodDays}d-${report.generatedAt.slice(0, 10)}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminPhase3Operations() {
  const queryClient = useQueryClient();
  const [reportPrompt, setReportPrompt] = useState("");
  const [reportDays, setReportDays] = useState<7 | 30 | 90>(30);
  const [report, setReport] = useState<AiReport | null>(null);
  const [excelExporting, setExcelExporting] = useState(false);
  const [excelExportError, setExcelExportError] = useState("");
  const [workflowTitle, setWorkflowTitle] = useState("");
  const [workflowRequest, setWorkflowRequest] = useState("");
  const [applyThresholds, setApplyThresholds] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState<AlertThresholds | null>(null);
  const [approvalSteps, setApprovalSteps] = useState<1 | 2 | 3>(1);
  const [workflowComment, setWorkflowComment] = useState("");

  const security = useQuery({
    queryKey: ["admin-phase3-security"],
    queryFn: () => requestJson<SecuritySnapshot>("/api/admin/intelligence/phase3/security"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const workflows = useQuery({
    queryKey: ["admin-phase3-workflows"],
    queryFn: () => requestJson<WorkflowList>("/api/admin/intelligence/phase3/workflows"),
    staleTime: 30_000,
  });
  const thresholds = useQuery({
    queryKey: ["admin-intelligence-alert-thresholds"],
    queryFn: () => requestJson<AlertThresholdsResponse>("/api/admin/intelligence/alert-thresholds"),
    staleTime: 30_000,
  });
  useEffect(() => {
    if (thresholds.data && !thresholdDraft) setThresholdDraft(thresholds.data.settings);
  }, [thresholdDraft, thresholds.data]);
  const refreshPhase3 = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-phase3-security"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-phase3-workflows"] });
  };

  const alertAction = useMutation({
    mutationFn: ({ alertId, action }: { alertId: string; action: "acknowledge" | "retry-email" }) =>
      requestJson(`/api/admin/intelligence/phase3/alerts/${alertId}/${action}`, {
        method: action === "acknowledge" ? "PATCH" : "POST",
      }),
    onSuccess: refreshPhase3,
  });
  const reportMutation = useMutation({
    mutationFn: () => requestJson<AiReport>("/api/admin/intelligence/phase3/reports", {
      method: "POST",
      body: JSON.stringify({ days: reportDays, prompt: reportPrompt }),
    }),
    onSuccess: setReport,
  });
  const emailTestMutation = useMutation({
    mutationFn: () => requestJson<{ acceptedByProvider: boolean; note: string }>("/api/admin/intelligence/phase3/alerts/test-email", {
      method: "POST",
      body: JSON.stringify({ confirm: true }),
    }),
  });
  const workflowMutation = useMutation({
    mutationFn: ({ url, body }: { url: string; body: unknown }) => requestJson<WorkflowList>(url, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    onSuccess: (value) => {
      queryClient.setQueryData(["admin-phase3-workflows"], value);
      setWorkflowTitle("");
      setWorkflowRequest("");
      setWorkflowComment("");
      void queryClient.invalidateQueries({ queryKey: ["admin-phase3-workflows"] });
    },
  });

  const createWorkflow = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    workflowMutation.mutate({
      url: "/api/admin/intelligence/phase3/workflows",
      body: {
        title: workflowTitle,
        request: workflowRequest,
        requiredSteps: approvalSteps,
        action: applyThresholds && thresholds.data
          ? { type: "update_alert_thresholds", thresholds: thresholdDraft ?? thresholds.data.settings }
          : null,
      },
    });
  };

  return (
    <div className="admin-phase3-operations">
      <section className="admin-phase3-card" aria-label="Security signals and alert history">
        <header>
          <div className="admin-phase3-card-icon is-security"><ShieldAlert size={17} /></div>
          <div><h3>Security signals & alerts</h3><p>Aggregate traffic patterns for admin review; no IP or person-level tracking.</p></div>
        </header>
        {security.isLoading && <p className="admin-phase3-note">Checking aggregate security signals…</p>}
        {security.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(security.error, "Security signals could not be loaded.")}</p>}
        {security.data && (
          <>
            <div className="admin-phase3-signal-grid">
              {security.data.securitySignals.map((signal) => (
                <article key={signal.key}>
                  <span>{signal.label}</span>
                  <strong>{signal.current.toLocaleString()}</strong>
                  <small>{signal.change === "insufficient-data"
                    ? `Not enough baseline data · previous ${signal.previous.toLocaleString()}`
                    : `${signal.change} vs previous ${signal.previous.toLocaleString()}${signal.changePercent == null ? "" : ` · ${signal.changePercent > 0 ? "+" : ""}${signal.changePercent}%`}`}</small>
                </article>
              ))}
            </div>
            {security.data.routeSignals.length > 0 && (
              <details className="admin-phase3-routes">
                <summary>Show aggregated endpoint signals</summary>
                <ul>{security.data.routeSignals.map((route) => <li key={`${route.route}-${route.statusCode}`}><code>{route.route}</code><span>HTTP {route.statusCode} · {route.requests}</span></li>)}</ul>
              </details>
            )}
            <p className="admin-phase3-note">{security.data.note}</p>
            <p className="admin-phase3-note">{security.data.alertDelivery}</p>
            <div className="admin-phase3-alert-heading"><strong>Alert history</strong><span>{security.data.alerts.length} retained</span></div>
            <div className="admin-phase3-form-actions">
              <small>{emailTestMutation.data?.note ?? "Delivery test sends one message only to configured administrator addresses."}</small>
              <button
                type="button"
                disabled={!security.data.emailConfigured || emailTestMutation.isPending}
                onClick={() => {
                  if (window.confirm("Send one alert-email test to the configured administrator addresses?")) {
                    emailTestMutation.mutate();
                  }
                }}
              >
                {emailTestMutation.isPending ? "Sending…" : "Send test email"}
              </button>
            </div>
            {emailTestMutation.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(emailTestMutation.error, "The email test was not accepted.")}</p>}
            {security.data.alerts.length === 0 ? <p className="admin-phase3-note">No threshold or security alerts have been recorded.</p> : (
              <div className="admin-phase3-alert-list">
                {security.data.alerts.slice(0, 15).map((alert) => (
                  <article key={alert.id} className={`is-${alert.state}`}>
                    <span className={`admin-phase3-alert-mark is-${alert.severity}`}><AlertTriangle size={14} /></span>
                    <div className="admin-phase3-alert-copy">
                      <strong>{alert.title}</strong>
                      <p>{alert.summary}</p>
                      <small>{alert.category} · {alert.state} · first seen {localTime(alert.firstTriggeredAt)} · email {alert.delivery.replace("_", " ")}</small>
                    </div>
                    <div className="admin-phase3-alert-actions">
                      {!alert.acknowledgedAt && <button type="button" onClick={() => alertAction.mutate({ alertId: alert.id, action: "acknowledge" })} disabled={alertAction.isPending}>Acknowledge</button>}
                      {alert.delivery !== "sent" && <button type="button" onClick={() => alertAction.mutate({ alertId: alert.id, action: "retry-email" })} disabled={alertAction.isPending}>Retry email</button>}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {alertAction.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(alertAction.error, "The alert action could not be completed.")}</p>}
          </>
        )}
      </section>

      <section className="admin-phase3-card" aria-label="Custom AI analytics report">
        <header>
          <div className="admin-phase3-card-icon is-report"><FileText size={17} /></div>
          <div><h3>Custom AI report</h3><p>Generate a downloadable explanation from bounded, anonymous metrics only.</p></div>
        </header>
        <form className="admin-phase3-form" onSubmit={(event) => { event.preventDefault(); reportMutation.mutate(); }}>
          <label>Time period
            <select value={reportDays} onChange={(event) => setReportDays(Number(event.target.value) as 7 | 30 | 90)}>
              <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
            </select>
          </label>
          <label>What should the report focus on?
            <textarea value={reportPrompt} onChange={(event) => setReportPrompt(event.target.value.slice(0, 500))} maxLength={500} minLength={2} required placeholder="Summarize traffic and identify pages that need attention." />
          </label>
          <div className="admin-phase3-form-actions">
            <small>{reportPrompt.length}/500 · AI output is advisory and uses Replit credits.</small>
            <button type="submit" disabled={reportMutation.isPending || reportPrompt.trim().length < 2}>{reportMutation.isPending ? "Generating…" : "Generate report"}</button>
          </div>
        </form>
        {reportMutation.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(reportMutation.error, "The report could not be generated.")}</p>}
        {report && (
          <article className="admin-phase3-report-result" data-phase3-print-report>
            <div className="admin-phase3-report-title">
              <div><strong>{report.title}</strong><small>{report.periodDays}-day report · {localTime(report.generatedAt)}</small></div>
              <div>
                <button type="button" onClick={() => downloadCsv(report)}><Download size={14} /> Download CSV</button>
                <button type="button" onClick={() => downloadJson(report)}><Download size={14} /> Download JSON</button>
                <button type="button" disabled={excelExporting} onClick={() => {
                  setExcelExportError("");
                  setExcelExporting(true);
                  void downloadExcelReport(report).catch((error: unknown) => {
                    setExcelExportError(error instanceof Error ? error.message : "Excel export failed.");
                  }).finally(() => setExcelExporting(false));
                }}><FileSpreadsheet size={14} /> {excelExporting ? "Preparing…" : "Download Excel"}</button>
                <button type="button" onClick={() => window.print()}><Printer size={14} /> Print / PDF</button>
              </div>
            </div>
            {excelExportError && <p className="admin-phase3-error" role="alert">{excelExportError}</p>}
            <p>{report.summary}</p>
            {report.findings.length > 0 && <><strong>Findings</strong><ul>{report.findings.map((item, index) => <li key={`finding-${index}`}>{item}</li>)}</ul></>}
            {report.recommendations.length > 0 && <><strong>Recommendations</strong><ul>{report.recommendations.map((item, index) => <li key={`recommendation-${index}`}>{item}</li>)}</ul></>}
            {report.caveats.length > 0 && <><strong>Limitations</strong><ul>{report.caveats.map((item, index) => <li key={`caveat-${index}`}>{item}</li>)}</ul></>}
            <small>{report.disclaimer}</small>
          </article>
        )}
        <p className="admin-phase3-note"><LockKeyhole size={13} /> Reports exclude passwords, emails, raw IPs, and individual browsing history; they are not automatically shared.</p>
      </section>

      <section className="admin-phase3-card" aria-label="Admin approval workflows">
        <header>
          <div className="admin-phase3-card-icon is-workflow"><Workflow size={17} /></div>
          <div><h3>Admin approval workflow</h3><p>Threshold updates can be applied only after distinct admin approvals. Other requests remain review records.</p></div>
        </header>
        <form className="admin-phase3-form" onSubmit={createWorkflow}>
          <label>Request title<input value={workflowTitle} onChange={(event) => setWorkflowTitle(event.target.value.slice(0, 120))} minLength={4} maxLength={120} required placeholder="Review proposed site update" /></label>
          <label>What needs review?<textarea value={workflowRequest} onChange={(event) => setWorkflowRequest(event.target.value.slice(0, 1200))} minLength={10} maxLength={1200} required placeholder="Describe the proposed change and what reviewers should verify." /></label>
          <label className="admin-phase3-action-option">
            <input type="checkbox" checked={applyThresholds} onChange={(event) => setApplyThresholds(event.target.checked)} disabled={!thresholdDraft} />
            Apply proposed alert thresholds after all approvals
          </label>
          {applyThresholds && thresholdDraft && (
            <div className="admin-phase3-threshold-editor">
              <label><input type="checkbox" checked={thresholdDraft.enabled} onChange={(event) => setThresholdDraft({ ...thresholdDraft, enabled: event.target.checked })} /> Enable threshold alert checks</label>
              <label>API 5xx threshold (%)<input type="number" min="0.5" max="50" step="0.5" value={thresholdDraft.apiErrorRatePercent} onChange={(event) => setThresholdDraft({ ...thresholdDraft, apiErrorRatePercent: Number(event.target.value) })} /></label>
              <label>Average API latency (ms)<input type="number" min="100" max="60000" step="100" value={thresholdDraft.averageApiLatencyMs} onChange={(event) => setThresholdDraft({ ...thresholdDraft, averageApiLatencyMs: Number(event.target.value) })} /></label>
              <label>Visitor-spike multiplier<input type="number" min="1.5" max="10" step="0.5" value={thresholdDraft.trafficSpikeMultiplier} onChange={(event) => setThresholdDraft({ ...thresholdDraft, trafficSpikeMultiplier: Number(event.target.value) })} /></label>
              <label>HTTP 429 threshold<input type="number" min="10" max="100000" step="10" value={thresholdDraft.rateLimitedRequests} onChange={(event) => setThresholdDraft({ ...thresholdDraft, rateLimitedRequests: Number(event.target.value) })} /></label>
            </div>
          )}
          {thresholds.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(thresholds.error, "Current alert thresholds could not be loaded for the approval proposal.")}</p>}
          <div className="admin-phase3-form-actions">
            <label className="admin-phase3-step-select">Distinct admin reviewers
              <select value={approvalSteps} onChange={(event) => setApprovalSteps(Number(event.target.value) as 1 | 2 | 3)}>
                {Array.from({ length: workflows.data?.availableApprovalSteps ?? 0 }, (_, index) => index + 1)
                  .map((count) => <option key={count} value={count}>{count} {count === 1 ? "reviewer" : "reviewers"}</option>)}
              </select>
            </label>
            <button type="submit" disabled={workflowMutation.isPending || (workflows.data?.availableApprovalSteps ?? 0) < 1}>{workflowMutation.isPending ? "Creating…" : "Submit for review"}</button>
          </div>
        </form>
        <p className="admin-phase3-note"><MailWarning size={13} /> Each approval needs a different authorized admin account than the requester and prior reviewers. Available reviewer count is based on configured admin accounts. This ledger records decisions only; it does not publish or change settings.</p>
        {workflows.isLoading && <p className="admin-phase3-note">Loading approval requests…</p>}
        {workflows.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(workflows.error, "Approval requests could not be loaded.")}</p>}
        {workflowMutation.isError && <p className="admin-phase3-error" role="alert">{adminErrorMessage(workflowMutation.error, "The approval workflow action could not be completed.")}</p>}
        {workflows.data?.workflows.length ? (
          <div className="admin-phase3-workflow-list">
            {workflows.data.workflows.map((workflow) => (
              <article key={workflow.id}>
                <div className="admin-phase3-workflow-top"><strong>{workflow.title}</strong><span className={`is-${workflow.status}`}>{workflow.status}</span></div>
                <p>{workflow.request}</p>
                <small>{workflow.completedSteps}/{workflow.requiredSteps} approvals · submitted {localTime(workflow.createdAt)}{workflow.requesterIsViewer ? " · submitted by you" : ""}</small>
                {workflow.action && (
                  <small>
                    Approved action: alert thresholds · {workflow.action.thresholds.enabled ? "enabled" : "disabled"}
                    · API errors {workflow.action.thresholds.apiErrorRatePercent}%
                    · latency {workflow.action.thresholds.averageApiLatencyMs} ms
                    · visitor spike {workflow.action.thresholds.trafficSpikeMultiplier}×
                    · HTTP 429 {workflow.action.thresholds.rateLimitedRequests}
                    {workflow.appliedAt ? ` · applied ${localTime(workflow.appliedAt)}` : " · waiting for final approval"}
                  </small>
                )}
                {workflow.decisions.map((decision) => (
                  <small className="admin-phase3-decision" key={`${workflow.id}-${decision.step}`}>
                    Step {decision.step}: {decision.decision} · {localTime(decision.decidedAt)}{decision.comment ? ` · ${decision.comment}` : ""}
                  </small>
                ))}
                {workflow.canReview && (
                  <div className="admin-phase3-review-actions">
                    <input aria-label="Optional approval comment" value={workflowComment} onChange={(event) => setWorkflowComment(event.target.value.slice(0, 500))} placeholder="Optional review comment" />
                    <button type="button" onClick={() => workflowMutation.mutate({ url: `/api/admin/intelligence/phase3/workflows/${workflow.id}/decision`, body: { decision: "approve", comment: workflowComment } })} disabled={workflowMutation.isPending}><Check size={13} /> Approve step</button>
                    <button type="button" className="is-reject" onClick={() => workflowMutation.mutate({ url: `/api/admin/intelligence/phase3/workflows/${workflow.id}/decision`, body: { decision: "reject", comment: workflowComment } })} disabled={workflowMutation.isPending}>Reject</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : workflows.data && <p className="admin-phase3-note">No approval requests yet.</p>}
      </section>
    </div>
  );
}
