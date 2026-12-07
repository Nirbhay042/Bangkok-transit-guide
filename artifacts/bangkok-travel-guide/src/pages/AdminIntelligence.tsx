import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowUpRight, Bot, Database, Gauge, Play, Plus, Send, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import type {
  AdminAutomationList,
  AdminAlertThresholds,
  AdminAlertThresholdsResponse,
  AdminIntelligenceAnswer,
  AdminIntelligenceHealthSnapshot,
  AdminSeoReviewContentList,
  AdminSeoReviewResponse,
} from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { adminFetch } from "../lib/admin-fetch";
import AdminPhase3Operations from "./AdminPhase3Operations";
import AdminSearchConsole from "./AdminSearchConsole";
import "./AdminIntelligence.css";

type HealthSnapshot = AdminIntelligenceHealthSnapshot;
type AssistantAnswer = AdminIntelligenceAnswer;

const defaultAlertThresholds: AdminAlertThresholds = {
  enabled: false,
  apiErrorRatePercent: 5,
  averageApiLatencyMs: 1500,
  trafficSpikeMultiplier: 3,
  rateLimitedRequests: 100,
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

const suggestedQuestions = [
  "Aaj ke page views aur feature uses ka summary do.",
  "Last 30 days mein popular countries, pages aur features kaunse hain?",
  "Pichhle 24 ghante mein API errors aur response time kaise rahe?",
  "Users panel mein kisi account ko suspend kaise karun?",
  "Notification publish karne ke baad kisko dikhegi?",
  "Website issue aaye to pehle kya check karun?",
];

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(value: number): string {
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminIntelligencePanel() {
  const [question, setQuestion] = useState("");
  const [seoSlug, setSeoSlug] = useState("");
  const [automationName, setAutomationName] = useState("");
  const [automationTask, setAutomationTask] = useState<"health_snapshot" | "seo_metadata_audit" | "analytics_report">("health_snapshot");
  const [automationFrequency, setAutomationFrequency] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [alertDraft, setAlertDraft] = useState<AdminAlertThresholds>(defaultAlertThresholds);
  const queryClient = useQueryClient();
  const snapshot = useQuery({
    queryKey: ["admin-intelligence-health"],
    queryFn: () => requestJson<HealthSnapshot>("/api/admin/intelligence/health"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const thresholdSettings = useQuery({
    queryKey: ["admin-intelligence-alert-thresholds"],
    queryFn: () => requestJson<AdminAlertThresholdsResponse>("/api/admin/intelligence/alert-thresholds"),
    staleTime: 5 * 60_000,
  });
  const seoContent = useQuery({
    queryKey: ["admin-intelligence-seo-content"],
    queryFn: () => requestJson<AdminSeoReviewContentList>("/api/admin/intelligence/seo-content"),
    staleTime: 60_000,
  });
  const automations = useQuery({
    queryKey: ["admin-intelligence-automations"],
    queryFn: () => requestJson<AdminAutomationList>("/api/admin/intelligence/automations"),
    staleTime: 30_000,
  });
  const automationMutation = useMutation({
    mutationFn: ({ url, method, body }: { url: string; method: string; body?: unknown }) => requestJson<AdminAutomationList>(url, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    onSuccess: (result) => {
      queryClient.setQueryData(["admin-intelligence-automations"], result);
      void queryClient.invalidateQueries({ queryKey: ["admin-intelligence-automations"] });
    },
  });
  useEffect(() => {
    if (!seoSlug && seoContent.data?.items.length) setSeoSlug(seoContent.data.items[0].slug);
  }, [seoContent.data, seoSlug]);
  useEffect(() => {
    if (thresholdSettings.data) setAlertDraft(thresholdSettings.data.settings);
  }, [thresholdSettings.data]);
  const saveThresholds = useMutation({
    mutationFn: (settings: AdminAlertThresholds) => requestJson<AdminAlertThresholdsResponse>("/api/admin/intelligence/alert-thresholds", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),
    onSuccess: (result) => {
      setAlertDraft(result.settings);
      void queryClient.invalidateQueries({ queryKey: ["admin-intelligence-health"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-intelligence-alert-thresholds"] });
    },
  });
  const ask = useMutation({
    mutationFn: (value: string) => requestJson<AssistantAnswer>("/api/admin/intelligence/ask", {
      method: "POST",
      body: JSON.stringify({ question: value }),
    }),
  });
  const seoReview = useMutation({
    mutationFn: (slug: string) => requestJson<AdminSeoReviewResponse>("/api/admin/intelligence/seo-review", {
      method: "POST",
      body: JSON.stringify({ slug }),
    }),
  });

  const submit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || ask.isPending) return;
    ask.reset();
    ask.mutate(trimmed);
  };
  const data = snapshot.data;
  const maxDailyPageViews = Math.max(1, ...(data?.dailyPageViewSeries.map((item) => item.pageViews) ?? []));
  const canEditThresholds = Boolean(thresholdSettings.data) && !saveThresholds.isPending;
  const updateThreshold = <K extends keyof AdminAlertThresholds>(key: K, value: AdminAlertThresholds[K]) => {
    setAlertDraft((current) => ({ ...current, [key]: value }));
  };
  const createAutomation = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = automationName.trim();
    if (!name) return;
    automationMutation.mutate({
      url: "/api/admin/intelligence/automations",
      method: "POST",
      body: { name, taskType: automationTask, frequency: automationFrequency },
    }, { onSuccess: () => setAutomationName("") });
  };
  const automationTaskLabel = (taskType: string) => taskType === "health_snapshot"
    ? "Health snapshot + alert check"
    : taskType === "seo_metadata_audit"
      ? "SEO metadata audit"
      : "Anonymous analytics report";

  return (
    <section className="admin-section admin-intelligence" aria-label="AI admin assistant and health analysis">
      <header className="admin-intelligence-header">
        <div className="admin-intelligence-title">
          <span className="admin-intelligence-mark"><Sparkles size={19} aria-hidden="true" /></span>
          <div>
            <span className="mini-label">SITE INTELLIGENCE</span>
            <h2>Admin assistant</h2>
            <p>Ask about website features, Admin controls, step-by-step procedures, current health signals and recorded incidents. AI requests use Replit credits.</p>
          </div>
        </div>
        <span className="admin-intelligence-safety"><ShieldCheck size={14} /> Read-only · admin-only</span>
      </header>

      {snapshot.isLoading ? <LoadingPanel label="Checking current health signals" /> : snapshot.isError ? (
        <ErrorPanel message={adminErrorMessage(snapshot.error, "The health snapshot could not be loaded.")} retry={() => void snapshot.refetch()} />
      ) : data && (
        <div className="admin-intelligence-health">
          <div className="admin-intelligence-score">
            <span>Operational signal score</span>
            <strong>{data.health.score}<small>/100</small></strong>
            <span className={`admin-intelligence-status is-${data.health.status}`}>{data.health.status}</span>
            <p>Rule-based snapshot, refreshed {new Date(data.generatedAt).toLocaleTimeString()}.</p>
          </div>
          <div className="admin-intelligence-signals">
            <article><Database size={16} /><span>Database</span><strong>{data.signals.database.connected ? "Connected" : "Unavailable"}</strong><small>{data.signals.database.probeMs == null ? "No probe" : `${data.signals.database.probeMs} ms probe`} · {data.signals.database.sizeBytes == null ? "size unavailable" : formatBytes(data.signals.database.sizeBytes)}</small></article>
            <article><Gauge size={16} /><span>API · 24 hours</span><strong>{data.signals.api.apiRequests24h.toLocaleString()} requests</strong><small>{data.signals.api.apiErrors24h.toLocaleString()} server errors · {data.signals.api.averageApiMs24h == null ? "no latency data" : `${Math.round(data.signals.api.averageApiMs24h)} ms average`}</small></article>
            <article><AlertTriangle size={16} /><span>Open incidents</span><strong>{data.signals.api.openIncidents}</strong><small>Unresolved, seen in the last 7 days</small></article>
            <article><Activity size={16} /><span>Current process</span><strong>{formatDuration(data.signals.runtime.uptimeSeconds)}</strong><small>{formatBytes(data.signals.runtime.heapUsedBytes)} heap currently used</small></article>
          </div>
          <div className="admin-intelligence-components">
            {data.health.components.map((component) => (
              <article key={component.name}>
                <span className={`admin-intelligence-dot is-${component.status}`} />
                <div><strong>{component.name}</strong><p>{component.summary}</p></div>
              </article>
            ))}
          </div>
          <section className="admin-intelligence-traffic" aria-label="Aggregate page-view trend">
            <div className="admin-intelligence-traffic-heading">
              <div><strong>Page-view trend</strong><span>Last 30 days · aggregate counts, not unique visitors</span></div>
              <span className={`admin-intelligence-status is-${data.pageViewTrend.available ? "attention" : "no-data"}`}>
                {data.pageViewTrend.available ? `${data.pageViewTrend.confidence} confidence` : "not enough data"}
              </span>
            </div>
            <div className="admin-intelligence-bars" role="img" aria-label="Daily aggregate page views over the last 30 days">
              {data.dailyPageViewSeries.map((point) => {
                const height = point.pageViews ? Math.max(7, (point.pageViews / maxDailyPageViews) * 100) : 3;
                return <span key={point.day} title={`${point.day}: ${point.pageViews} page views`} style={{ height: `${height}%` }} />;
              })}
            </div>
            <div className="admin-intelligence-forecast">
              {data.pageViewTrend.available ? (
                <>
                  <strong>{data.pageViewTrend.projectedPageViewsNext7Days?.toLocaleString()} projected page views</strong>
                  <span>Next 7 days · previous 7 days: {data.pageViewTrend.previous7DayPageViews.toLocaleString()} · {data.pageViewTrend.direction}</span>
                </>
              ) : <strong>Trend estimate hidden until there are enough active page-view days.</strong>}
              <small>{data.pageViewTrend.reason} This is a basic estimate, not a visitor count or guarantee.</small>
            </div>
          </section>
          <section className="admin-intelligence-vitals" aria-label="Core Web Vitals analysis">
            <div><strong>Frontend · Core Web Vitals</strong><span>Historical samples only. New browser performance collection is disabled.</span></div>
            {(["LCP", "INP", "CLS"] as const).map((metric) => {
              const value = data.signals.frontend.coreWebVitals30Days.p75[metric];
              const samples = data.signals.frontend.coreWebVitals30Days.samples[metric] ?? 0;
              return (
                <article key={metric}>
                  <span>{metric}</span>
                  <strong>{value == null ? "No data" : metric === "CLS" ? value.toFixed(3) : `${Math.round(value)} ms`}</strong>
                  <small>{samples.toLocaleString()} historical samples · target {data.signals.frontend.coreWebVitals30Days.thresholds[metric]}</small>
                </article>
              );
            })}
          </section>
          <section className="admin-intelligence-anomalies" aria-label="Traffic and API anomaly signals">
            <div>
              <strong>Change signals</strong>
              <span>Compare the latest 24 hours with the previous 24 hours. These are indicators, not security verdicts.</span>
            </div>
            <div className="admin-intelligence-anomaly-list">
              {data.anomalies.map((item) => {
                const severity = item.status === "spike" ? "critical"
                  : item.status === "drop" ? "attention"
                    : item.status === "normal" ? "healthy" : "no-data";
                return (
                  <article key={item.metric}>
                    <span className={`admin-intelligence-dot is-${severity}`} />
                    <div>
                      <strong>{item.metric}</strong>
                      <p>{item.status === "insufficient-data"
                        ? `Not enough previous-period volume to compare (${item.previous} baseline).`
                        : `${item.status}: ${item.current.toLocaleString()} now vs ${item.previous.toLocaleString()} before${item.changePercent == null ? "" : ` (${item.changePercent > 0 ? "+" : ""}${item.changePercent}%)`}.`}</p>
                    </div>
                  </article>
                );
              })}
            </div>
            <small>HTTP 429 counts are aggregate rate-limit responses only; they do not identify a person or prove an attack.</small>
          </section>
          <section className="admin-intelligence-rules" aria-label="Configurable monitoring thresholds">
            <div className="admin-intelligence-rules-heading">
              <div><strong>Monitoring thresholds</strong><span>Evaluated on dashboard refresh only. This does not send email, push, SMS, or webhook alerts.</span></div>
              {thresholdSettings.data && (
                <label className="admin-intelligence-toggle">
                  <input type="checkbox" checked={alertDraft.enabled} disabled={!canEditThresholds} onChange={(event) => updateThreshold("enabled", event.target.checked)} />
                  <span>Enable</span>
                </label>
              )}
            </div>
            {thresholdSettings.data ? (
              <div className="admin-intelligence-rule-fields">
                <label>API server errors (%)<input type="number" min={0.5} max={50} step={0.5} value={alertDraft.apiErrorRatePercent} disabled={!canEditThresholds} onChange={(event) => updateThreshold("apiErrorRatePercent", Number(event.target.value))} /></label>
                <label>Average API latency (ms)<input type="number" min={100} max={60000} step={100} value={alertDraft.averageApiLatencyMs} disabled={!canEditThresholds} onChange={(event) => updateThreshold("averageApiLatencyMs", Number(event.target.value))} /></label>
                <label>Page-view spike multiplier<input type="number" min={1.5} max={10} step={0.5} value={alertDraft.trafficSpikeMultiplier} disabled={!canEditThresholds} onChange={(event) => updateThreshold("trafficSpikeMultiplier", Number(event.target.value))} /></label>
                <label>HTTP 429 requests<input type="number" min={10} max={100000} step={10} value={alertDraft.rateLimitedRequests} disabled={!canEditThresholds} onChange={(event) => updateThreshold("rateLimitedRequests", Number(event.target.value))} /></label>
              </div>
            ) : (
              <p className="admin-intelligence-inline-note" role={thresholdSettings.isError ? "alert" : "status"}>
                {thresholdSettings.isLoading
                  ? "Loading saved thresholds…"
                  : adminErrorMessage(thresholdSettings.error, "Saved thresholds are unavailable; editing is disabled until they load.")}
              </p>
            )}
            <div className="admin-intelligence-rule-results">
              {data.thresholdAlerts.map((rule) => (
                <article key={rule.key}>
                  <span className={`admin-intelligence-dot is-${rule.state === "triggered" ? "critical" : rule.state === "normal" ? "healthy" : "no-data"}`} />
                  <span>{rule.label}</span>
                  <strong>{rule.state === "disabled" ? "Disabled" : rule.currentValue === null ? "No data" : `${rule.currentValue}${rule.unit}`}</strong>
                  <small>Threshold: {rule.threshold}{rule.unit}</small>
                </article>
              ))}
            </div>
            <div className="admin-intelligence-rule-actions">
              {thresholdSettings.isError && thresholdSettings.data && <span role="alert">{adminErrorMessage(thresholdSettings.error, "Could not refresh saved thresholds.")}</span>}
              {saveThresholds.isError && <span role="alert">{adminErrorMessage(saveThresholds.error, "Thresholds could not be saved.")}</span>}
              {saveThresholds.isSuccess && <span>Thresholds saved. They are not background notifications.</span>}
              <button type="button" onClick={() => saveThresholds.mutate(alertDraft)} disabled={!canEditThresholds}>
                {saveThresholds.isPending ? "Saving…" : "Save thresholds"}
              </button>
            </div>
          </section>
          <section className="admin-intelligence-seo" aria-label="AI SEO content review">
            <div>
              <strong>AI SEO draft review</strong>
              <span>Reviews published content only. Suggestions are not saved automatically and do not use Search Console or keyword-volume data.</span>
            </div>
            <form onSubmit={(event) => { event.preventDefault(); if (seoSlug) seoReview.mutate(seoSlug); }}>
              <label htmlFor="admin-seo-content">Published content page</label>
              <div>
                <select id="admin-seo-content" value={seoSlug} onChange={(event) => setSeoSlug(event.target.value)} disabled={seoContent.isLoading || !seoContent.data?.items.length}>
                  {seoContent.data?.items.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
                </select>
                <button type="submit" disabled={!seoSlug || seoReview.isPending}>{seoReview.isPending ? "Reviewing…" : "Review SEO"}</button>
              </div>
            </form>
            {seoContent.isError && <p className="admin-intelligence-inline-error" role="alert">Published content list could not be loaded.</p>}
            {seoContent.data && seoContent.data.items.length === 0 && <p className="admin-intelligence-inline-note">No published content pages are available for this review.</p>}
            {seoReview.isError && <p className="admin-intelligence-inline-error" role="alert">{adminErrorMessage(seoReview.error, "SEO review could not be generated.")}</p>}
            {seoReview.data && (
              <article className="admin-intelligence-seo-result">
                <strong>{seoReview.data.title}</strong>
                <label>Suggested title <span>{seoReview.data.draft.seoTitle.length}/70</span></label>
                <p>{seoReview.data.draft.seoTitle}</p>
                <label>Suggested meta description <span>{seoReview.data.draft.metaDescription.length}/160</span></label>
                <p>{seoReview.data.draft.metaDescription}</p>
                <label>Readability · {seoReview.data.draft.readabilityScore}/100</label>
                <p>{seoReview.data.draft.readabilityNotes}</p>
                {seoReview.data.draft.suggestedAltText && <><label>Image alt-text idea</label><p>{seoReview.data.draft.suggestedAltText}</p></>}
                {seoReview.data.draft.keywordIdeas.length > 0 && <p><strong>Topic ideas:</strong> {seoReview.data.draft.keywordIdeas.join(" · ")}</p>}
                {seoReview.data.draft.internalLinkSuggestions.length > 0 && <p><strong>Internal-link ideas:</strong> {seoReview.data.draft.internalLinkSuggestions.join(" · ")}</p>}
                <small>{seoReview.data.disclaimer}</small>
              </article>
            )}
          </section>
          <AdminSearchConsole />
          <section className="admin-intelligence-automations" aria-label="Admin automation schedules">
            <div className="admin-intelligence-automation-heading">
              <div>
                <strong>Admin automations</strong>
                <span>Health snapshots also update durable alert history and can email admins when a new production alert is detected. SEO audits do not change content.</span>
              </div>
              <span className="admin-intelligence-safety"><ShieldCheck size={13} /> Admin-only</span>
            </div>
            <form className="admin-intelligence-automation-form" onSubmit={createAutomation}>
              <label>Schedule name<input value={automationName} onChange={(event) => setAutomationName(event.target.value.slice(0, 80))} minLength={2} maxLength={80} required placeholder="Weekly site health check" /></label>
              <label>Task<select value={automationTask} onChange={(event) => setAutomationTask(event.target.value as typeof automationTask)}><option value="health_snapshot">Health snapshot + alert check</option><option value="seo_metadata_audit">SEO metadata audit</option><option value="analytics_report">Anonymous analytics report</option></select></label>
              <label>Frequency<select value={automationFrequency} onChange={(event) => setAutomationFrequency(event.target.value as typeof automationFrequency)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly · every 30 days</option></select></label>
              <button type="submit" disabled={automationMutation.isPending || (automations.data?.automations.length ?? 0) >= 20}><Plus size={14} /> Add disabled schedule</button>
            </form>
            {automations.isLoading && <p className="admin-intelligence-inline-note">Loading saved schedules…</p>}
            {automations.isError && <p className="admin-intelligence-inline-error" role="alert">Saved automation schedules could not be loaded.</p>}
            {automationMutation.isError && <p className="admin-intelligence-inline-error" role="alert">{adminErrorMessage(automationMutation.error, "The automation action could not be completed.")}</p>}
            {automations.data?.automations.length ? (
              <div className="admin-intelligence-automation-list">
                {automations.data.automations.map((automation) => (
                  <article key={automation.id}>
                    <div className="admin-intelligence-automation-main">
                      <strong>{automation.name}</strong>
                      <span>{automationTaskLabel(automation.taskType)} · {automation.frequency} · {automation.enabled ? "enabled" : "disabled"}</span>
                      <small>{automation.lastRunAt ? `Last run ${new Date(automation.lastRunAt).toLocaleString()}` : "Not run yet"}{automation.nextDueAt ? ` · next due ${new Date(automation.nextDueAt).toLocaleString()}` : ""}</small>
                    </div>
                    <label className="admin-intelligence-automation-enabled"><input type="checkbox" checked={automation.enabled} onChange={(event) => {
                      const enabled = event.target.checked;
                      if (enabled && automation.taskType === "analytics_report" && !window.confirm("Enable this schedule? Each run emails an aggregate analytics summary to the configured admin inboxes.")) return;
                      automationMutation.mutate({ url: `/api/admin/intelligence/automations/${automation.id}`, method: "PATCH", body: { enabled } });
                    }} /> Enabled</label>
                    <button type="button" aria-label={`Run ${automation.name} now`} onClick={() => {
                      if (automation.taskType === "analytics_report" && !window.confirm("Run and email this aggregate analytics report to the configured admin inboxes now?")) return;
                      automationMutation.mutate({ url: `/api/admin/intelligence/automations/${automation.id}/run`, method: "POST" });
                    }} disabled={automationMutation.isPending}><Play size={14} /> Run now</button>
                    <button type="button" className="admin-intelligence-automation-delete" aria-label={`Delete ${automation.name}`} onClick={() => { if (window.confirm(`Delete the schedule “${automation.name}”? Its saved run history will remain.`)) automationMutation.mutate({ url: `/api/admin/intelligence/automations/${automation.id}`, method: "DELETE" }); }} disabled={automationMutation.isPending}><Trash2 size={14} /> Delete</button>
                  </article>
                ))}
              </div>
            ) : automations.data && <p className="admin-intelligence-inline-note">No schedules saved. New schedules start disabled.</p>}
            {automations.data?.recentRuns.length ? (
              <div className="admin-intelligence-automation-runs">
                <strong>Recent runs</strong>
                {automations.data.recentRuns.slice(0, 8).map((run) => (
                  <article key={run.id}>
                    <span className={`admin-intelligence-dot is-${run.status === "success" ? "healthy" : "critical"}`} />
                    <time>{new Date(run.finishedAt).toLocaleString()}</time>
                    <strong>{automationTaskLabel(run.taskType)} · {run.status}</strong>
                    <p>{run.summary}</p>
                  </article>
                ))}
              </div>
            ) : null}
            {automations.data?.schedulingNote && <p className="admin-intelligence-inline-note">{automations.data.schedulingNote}</p>}
          </section>
          <p className="admin-intelligence-caveat">{data.caveat} {data.health.limitations[0]}</p>
        </div>
      )}

      <div className="admin-assistant">
        <div className="admin-assistant-heading">
          <Bot size={18} aria-hidden="true" />
          <div><h3>Ask about your site</h3><p>Answers combine the maintained site handbook with a fresh, privacy-limited snapshot. The assistant cannot run commands or change settings.</p></div>
        </div>
        <div className="admin-assistant-prompts" aria-label="Suggested questions">
          {suggestedQuestions.map((prompt) => (
            <button type="button" key={prompt} onClick={() => { setQuestion(prompt); submit(prompt); }} disabled={ask.isPending}>
              {prompt}<ArrowUpRight size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
        <form className="admin-assistant-form" onSubmit={(event) => { event.preventDefault(); submit(question); }}>
          <label htmlFor="admin-assistant-question">Your question</label>
          <textarea
            id="admin-assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value.slice(0, 500))}
            placeholder="For example: Why did the API error count increase?"
            rows={3}
            maxLength={500}
          />
          <div className="admin-assistant-submit">
            <small>{question.length}/500 · AI response may be incomplete; verify before acting.</small>
            <button type="submit" disabled={ask.isPending || question.trim().length < 2}>
              <Send size={14} />{ask.isPending ? "Analyzing…" : "Ask assistant"}
            </button>
          </div>
        </form>
        {ask.isError && <p className="admin-assistant-error" role="alert">{adminErrorMessage(ask.error, "The assistant could not answer this question.")}</p>}
        {ask.data && (
          <article className="admin-assistant-answer" aria-live="polite">
            <div><Sparkles size={15} /><strong>Assistant response</strong><time>{new Date(ask.data.generatedAt).toLocaleString()}</time></div>
            <p>{ask.data.answer}</p>
            <small>{ask.data.disclaimer}</small>
          </article>
        )}
        <p className="admin-assistant-privacy"><ShieldCheck size={13} /> No passwords, email addresses, raw IPs, search text, or individual browsing histories are sent in the analytics snapshot.</p>
      </div>
      <AdminPhase3Operations />
    </section>
  );
}
