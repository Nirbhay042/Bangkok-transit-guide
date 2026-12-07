import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity, AlertTriangle, Check, CircleHelp, Cloud, Database, HardDrive,
  Pause, RefreshCw, ShieldCheck, ShieldAlert, UploadCloud,
} from "lucide-react";
import {
  getGetAdminStorageManagementQueryKey,
  getPauseAdminStorageUploadsMutationKey,
  getResumeAdminStorageUploadsMutationKey,
  getSyncAdminStorageManagementMutationKey,
  getUpdateAdminStorageManagementSettingsMutationKey,
  useGetAdminStorageManagement,
  usePauseAdminStorageUploads,
  useResumeAdminStorageUploads,
  useSyncAdminStorageManagement,
  useUpdateAdminStorageManagementSettings,
} from "@workspace/api-client-react";
import type { AdminStorageManagement, AdminStorageSettingsInput } from "@workspace/api-client-react";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminStorageManagement.css";

const formatBytes = (bytes: number | null | undefined) => {
  if (bytes == null) return "—";
  if (bytes < 1_000_000) return `${(bytes / 1_000).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 })} MB`;
  return `${(bytes / 1_000_000_000).toLocaleString(undefined, { maximumFractionDigits: 3 })} GB`;
};

const formatGigabytes = (bytes: number | null | undefined) => bytes == null
  ? "Unavailable"
  : `${(bytes / 1_000_000_000).toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} GB`;

const formatNumber = (value: number | null | undefined) => value == null ? "—" : value.toLocaleString();
const formatDate = (value: string | null | undefined) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not recorded";

function errorText(error: unknown, fallback: string) {
  return adminErrorMessage(error, fallback);
}

function isFresh(data: AdminStorageManagement) {
  if (data.monitorStatus !== "healthy" || !data.lastSuccessfulSyncAt) return false;
  const age = Date.now() - new Date(data.lastSuccessfulSyncAt).getTime();
  return age >= 0 && age <= Math.max(data.settings.monitoringFrequencyMinutes * 2.5 * 60_000, 30 * 60_000);
}

function Metric({ label, value, detail, icon: Icon, testId }: {
  label: string; value: string; detail: string; icon: typeof HardDrive; testId: string;
}) {
  return <article className="storage-metric" data-testid={testId}>
    <span className="storage-metric__label"><Icon size={15} aria-hidden="true" />{label}</span>
    <strong>{value}</strong><small>{detail}</small>
  </article>;
}

export default function AdminStorageManagement() {
  const client = useQueryClient();
  const query = useGetAdminStorageManagement({ query: { queryKey: getGetAdminStorageManagementQueryKey(), refetchOnWindowFocus: true } });
  const sync = useSyncAdminStorageManagement({ mutation: { mutationKey: getSyncAdminStorageManagementMutationKey() } });
  const update = useUpdateAdminStorageManagementSettings({ mutation: { mutationKey: getUpdateAdminStorageManagementSettingsMutationKey() } });
  const pause = usePauseAdminStorageUploads({ mutation: { mutationKey: getPauseAdminStorageUploadsMutationKey() } });
  const resume = useResumeAdminStorageUploads({ mutation: { mutationKey: getResumeAdminStorageUploadsMutationKey() } });
  const data = query.data;
  const [form, setForm] = useState<AdminStorageSettingsInput>({
    warningPercent: 70, criticalPercent: 82, blockPercent: 92, fullPercent: 98,
    notificationEmail: "", monitoringFrequencyMinutes: 15,
    automaticProtectionEnabled: true,
  });
  const [pauseReason, setPauseReason] = useState("");
  const [paidReason, setPaidReason] = useState("");
  const [paidAcknowledged, setPaidAcknowledged] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = sync.isPending || update.isPending || pause.isPending || resume.isPending;

  useEffect(() => {
    if (!data) return;
    setForm({
      warningPercent: data.settings.warningPercent,
      criticalPercent: data.settings.criticalPercent,
      blockPercent: data.settings.blockPercent,
      fullPercent: data.settings.fullPercent,
      notificationEmail: data.settings.notificationEmail ?? "",
      monitoringFrequencyMinutes: data.settings.monitoringFrequencyMinutes,
      automaticProtectionEnabled: data.settings.automaticProtectionEnabled,
    });
  }, [data]);

  const currentIsFresh = data ? isFresh(data) : false;
  const safeResumeIssue = useMemo(() => {
    if (!data) return "Storage status is unavailable. Refresh the metrics before resuming safely.";
    if (!currentIsFresh || data.currentBytes == null) return "The latest metrics are stale or unavailable. Sync successfully before resuming in safe mode.";
    if (data.currentBytes >= data.settings.allowanceGbMonth * 1_000_000_000 * data.settings.blockPercent / 100) {
      return "Current stored bytes are at or above the automatic pause threshold.";
    }
    if (data.currentBytes >= data.settings.allowanceGbMonth * 1_000_000_000) return "Current stored bytes are at or above the configured allowance.";
    if (data.projectedGbMonthEstimate == null) return "Projected GB-month usage is not available yet.";
    if (data.projectedGbMonthEstimate >= data.settings.allowanceGbMonth) return "Projected GB-month usage is at or above the configured free allowance.";
    return "";
  }, [currentIsFresh, data]);
  const currentNumbersAvailable = Boolean(data && currentIsFresh);
  const hasRecordedMetrics = Boolean(data && data.currentBytes != null);
  const latestSampleAt = data?.history.at(-1)?.sampledAt ?? null;
  const storagePhase = data && currentNumbersAvailable && data.currentStoragePercent != null
    ? data.currentStoragePercent >= data.settings.fullPercent ? 4
      : data.currentStoragePercent >= data.settings.blockPercent ? 3
        : data.currentStoragePercent >= data.settings.criticalPercent ? 2
          : data.currentStoragePercent >= data.settings.warningPercent ? 1
            : 0
    : 0;
  const storagePhaseMessage = !data ? "" : storagePhase === 4
    ? "The free storage allowance has been exhausted. Uploads remain blocked until an administrator takes action."
    : storagePhase === 3
      ? data.settings.automaticProtectionEnabled
        ? "Uploads have been automatically paused to prevent unexpected storage charges."
        : "Storage has reached the configured upload-pause threshold, but automatic protection is turned off."
      : storagePhase === 2
        ? `Storage usage has reached ${data.settings.criticalPercent}%. ${100 - data.settings.criticalPercent}% of the configured allowance remains.`
        : storagePhase === 1
          ? `Storage usage has reached ${data.settings.warningPercent}%. Please review your storage.`
          : "";
  const classAUsagePercent = data && currentNumbersAvailable && data.classAOperations != null
    ? data.classAOperations / 1_000_000 * 100
    : null;
  const classBUsagePercent = data && currentNumbersAvailable && data.classBOperations != null
    ? data.classBOperations / 10_000_000 * 100
    : null;
  const chartPoints = useMemo(() => {
    const dailyPeaks = new Map<string, NonNullable<typeof data>["history"][number]>();
    for (const point of data?.history ?? []) {
      const day = new Date(point.sampledAt).toISOString().slice(0, 10);
      const prior = dailyPeaks.get(day);
      if (!prior || point.storedBytes > prior.storedBytes) dailyPeaks.set(day, point);
    }
    return [...dailyPeaks.values()].slice(-12);
  }, [data?.history]);
  const chartMax = Math.max(1, ...chartPoints.map((point) => point.storedBytes));

  const afterMutation = async (message: string) => {
    setNotice(message);
    await client.invalidateQueries({ queryKey: getGetAdminStorageManagementQueryKey() });
  };

  const submitSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("");
    const { warningPercent = 0, criticalPercent = 0, blockPercent = 0, fullPercent = 0 } = form;
    if (!(warningPercent < criticalPercent && criticalPercent < blockPercent && blockPercent < fullPercent)) {
      setNotice("Thresholds must increase in order: warning, critical, pause, full.");
      return;
    }
    update.mutate({ data: {
      ...form,
      notificationEmail: form.notificationEmail?.trim() || null,
      monitoringFrequencyMinutes: Number(form.monitoringFrequencyMinutes),
    } }, { onSuccess: () => void afterMutation("Storage settings saved.") });
  };

  const statusLabel = !data?.configured ? "Not configured"
    : data.monitorStatus === "healthy" && currentIsFresh ? "Monitoring healthy"
      : data.monitorStatus === "failed" ? "Monitoring failed"
        : data.monitorStatus === "stale" || (data.monitorStatus === "healthy" && !currentIsFresh) ? "Metrics stale"
          : "Monitoring unavailable";

  if (query.isLoading) return <section className="storage-panel" aria-label="Storage management">
    <div className="storage-skeleton" aria-label="Loading storage management" data-testid="storage-loading">
      <i /><i /><i /><div /><div /><div />
    </div>
  </section>;

  if (query.isError || !data) return <section className="storage-panel" aria-label="Storage management">
    <div className="storage-error" role="alert" data-testid="storage-load-error">
      <ShieldAlert size={22} /><div><strong>Storage data could not be loaded</strong>
        <p>{errorText(query.error, "The storage-management service is unavailable.")}</p></div>
      <button type="button" className="storage-button" onClick={() => void query.refetch()} data-testid="button-retry-storage">Retry</button>
    </div>
  </section>;

  return <section className="storage-panel" aria-label="Cloudflare R2 storage management">
    <header className="storage-header">
      <div className="storage-header__copy">
        <span className="storage-kicker"><Cloud size={14} /> MEDIA INFRASTRUCTURE / R2</span>
        <h2>Storage management</h2>
        <p>Live capacity, safeguards, and monitoring for site media.</p>
      </div>
      <button type="button" className="storage-button storage-button--sync" onClick={() => {
        setNotice("");
         sync.mutate(undefined, { onSuccess: (result) => void afterMutation(
           result.monitorStatus === "healthy"
             ? "Metrics synchronized successfully."
             : `Sync finished with status: ${result.monitorStatus}. Upload protection remains in effect.`,
         ) });
      }} disabled={busy} data-testid="button-sync-storage">
        <RefreshCw size={15} className={sync.isPending ? "storage-spinning" : ""} />
        {sync.isPending ? "Synchronizing…" : "Sync metrics"}
      </button>
    </header>

    <div className={`storage-health ${statusLabel === "Monitoring healthy" ? "is-good" : "is-alert"}`} role="status" data-testid="status-storage-monitoring">
      <span className="storage-health__icon">{statusLabel === "Monitoring healthy" ? <Check size={17} /> : <AlertTriangle size={17} />}</span>
      <div><strong>{statusLabel}</strong><p>
        {statusLabel === "Monitoring healthy"
          ? `Last successful sync ${formatDate(data.lastSuccessfulSyncAt)}.`
          : `${data.lastFailureMessage || "No current reading is being presented."} Last successful sync: ${formatDate(data.lastSuccessfulSyncAt)}.`}
      </p></div>
      <span className="storage-health__config">{data.cloudflareApiConfigured ? "Cloudflare API ready" : "Cloudflare API not configured"} · {data.emailConfigured ? "Email ready" : "Email unavailable"}</span>
    </div>
    {hasRecordedMetrics && !currentNumbersAvailable && <div className="storage-stale-note" role="status" data-testid="status-storage-last-reading">
      Showing the last recorded sample from {formatDate(latestSampleAt)} for reference only. Cloudflare has not supplied a fresh sample yet; safe upload resumption remains disabled.
    </div>}

    {data.protection.uploadsBlocked && <div className="storage-paused-banner" role="alert" data-testid="status-uploads-paused">
      <Pause size={17} /><div><strong>New uploads are paused</strong><p>{data.protection.reason || "Uploads are currently blocked by storage protection."} <span>Mode: {data.protection.mode.replaceAll("_", " ")}.</span></p></div>
    </div>}
    {storagePhase > 0 && <div className={`storage-threshold-banner storage-threshold-banner--phase-${storagePhase}`} role="status" data-testid={`status-storage-phase-${storagePhase}`}>
      <AlertTriangle size={17} /><div><strong>Storage alert · {storagePhase === 1 ? "Warning" : storagePhase === 2 ? "Critical" : storagePhase === 3 ? "Upload pause threshold" : "Allowance exhausted"}</strong><p>{storagePhaseMessage}</p></div>
    </div>}
    {currentNumbersAvailable && Math.max(classAUsagePercent ?? 0, classBUsagePercent ?? 0) >= data.settings.warningPercent && <div className="storage-threshold-banner storage-threshold-banner--operations" role="status" data-testid="status-storage-operation-phase">
      <Activity size={17} /><div><strong>Operation allowance alert</strong><p>
        {classAUsagePercent != null && classAUsagePercent >= data.settings.warningPercent ? `Class A usage is at ${classAUsagePercent.toFixed(1)}% of its monthly free allowance. ` : ""}
        {classBUsagePercent != null && classBUsagePercent >= data.settings.warningPercent ? `Class B usage is at ${classBUsagePercent.toFixed(1)}% of its monthly free allowance.` : ""}
      </p></div>
    </div>}

    {notice && <p className="storage-notice" role="status" data-testid="status-storage-feedback">{notice}</p>}
    {[sync, update, pause, resume].some((mutation) => mutation.isError) && <div className="storage-mutation-error" role="alert" data-testid="storage-mutation-error">
      {sync.isError && errorText(sync.error, "Metrics could not be synchronized.")}
      {update.isError && errorText(update.error, "Settings could not be saved.")}
      {pause.isError && errorText(pause.error, "Uploads could not be paused.")}
      {resume.isError && errorText(resume.error, "Uploads could not be resumed.")}
    </div>}

    <div className="storage-metrics">
      <Metric label={currentNumbersAvailable ? "Current storage used" : "Last recorded storage"} value={hasRecordedMetrics ? formatGigabytes(data.currentBytes) : "Unavailable"} detail={currentNumbersAvailable ? `${formatBytes(data.currentMetadataBytes)} metadata · ${formatNumber(data.objectCount)} objects` : hasRecordedMetrics ? `${formatBytes(data.currentMetadataBytes)} metadata · ${formatNumber(data.objectCount)} objects · stale` : "Requires a fresh successful sync"} icon={HardDrive} testId="metric-storage-current-bytes" />
      <Metric label="Observed GB-month estimate" value={data.observedGbMonthEstimate != null ? `${data.observedGbMonthEstimate.toLocaleString(undefined, { maximumFractionDigits: 2 })} GB` : "Unavailable"} detail={currentNumbersAvailable ? "Average of observed daily peaks so far" : "Historical estimate · not a current reading"} icon={Activity} testId="metric-storage-gb-month" />
      <Metric label="Projected remaining allowance" value={currentNumbersAvailable && data.projectedGbMonthEstimate != null ? `${Math.max(0, data.allowanceGbMonth - data.projectedGbMonthEstimate).toFixed(2)} GB` : "Unavailable"} detail="Assumes today's storage level persists" icon={Database} testId="metric-storage-remaining-estimate" />
      <Metric label={currentNumbersAvailable ? "Current bytes vs allowance" : "Last sample vs allowance"} value={data.currentStoragePercent != null ? `${data.currentStoragePercent.toFixed(1)}%` : "Unavailable"} detail={currentNumbersAvailable ? "Point-in-time capacity, not billing usage" : hasRecordedMetrics ? `Historical only · ${formatDate(latestSampleAt)}` : "No storage sample recorded"} icon={HardDrive} testId="metric-storage-percent" />
      <Metric label="Recorded upload count" value={hasRecordedMetrics ? formatNumber(data.pendingMultipartUploads) : "Unavailable"} detail={data.bucketName ? `Cloudflare storage sample · ${currentNumbersAvailable ? "latest" : "historical"}` : "Bucket not configured"} icon={UploadCloud} testId="metric-storage-multipart" />
    </div>
    <p className="storage-explainer" data-testid="text-storage-estimate-note"><CircleHelp size={15} /> Stored bytes are the latest point-in-time volume. Observed GB-month is the average of daily peaks seen so far; the level-held projection assumes today's volume persists. Neither is a forecast of future changes or an invoice. Cloudflare analytics may be delayed, so uploads fail closed when readings are missing or stale.</p>

    <div className="storage-detail-grid">
      <section className="storage-card storage-chart-card" aria-label="Storage history">
        <div className="storage-card__heading"><div><span className="storage-overline">OBSERVED HISTORY</span><h3>Stored bytes</h3></div><span className="storage-card__meta">{chartPoints.length} samples</span></div>
        {chartPoints.length ? <div className="storage-chart" data-testid="chart-storage-history" role="img" aria-label="Stored bytes across recent observed samples">
          <div className="storage-chart__bars">{chartPoints.map((point, index) => <div className="storage-chart__column" key={`${point.sampledAt}-${index}`} data-testid={`storage-history-point-${index}`}>
            <span className="storage-chart__bar" style={{ height: `${Math.max(5, point.storedBytes / chartMax * 100)}%` }} title={`${formatBytes(point.storedBytes)} · ${formatDate(point.sampledAt)}`} />
            <small>{new Date(point.sampledAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small>
          </div>)}</div>
          <div className="storage-chart__caption"><span>Historical samples only</span><span>Latest {formatDate(chartPoints.at(-1)?.sampledAt)}</span></div>
        </div> : <div className="storage-empty" data-testid="storage-history-empty"><Activity size={19} /><p>No storage samples yet. Sync metrics to begin the history.</p></div>}
        <div className="storage-operations">
          <span><b>Class A · 1M free monthly</b>{formatNumber(data.classAOperations)}</span>
          <span><b>Class B · 10M free monthly</b>{formatNumber(data.classBOperations)}</span>
          <span><b>Uploaded</b>{formatBytes(data.bytesUploaded)}</span>
          <span><b>Downloaded</b>{formatBytes(data.bytesDownloaded)}</span>
        </div>
        <p className="storage-operations-note" data-testid="text-storage-bandwidth-limit">{currentNumbersAvailable ? "" : "Last recorded totals only. "}Cloudflare bandwidth analytics omit transfers smaller than 100 KiB; operation and bandwidth totals are not invoice amounts.</p>
      </section>
      <section className="storage-card" aria-label="Storage protection controls">
        <div className="storage-card__heading"><div><span className="storage-overline">UPLOAD SAFEGUARDS</span><h3>Protection state</h3></div><ShieldCheck size={19} /></div>
        <div className="storage-protection-state" data-testid="status-storage-protection">
          <span className={data.protection.uploadsBlocked ? "is-blocked" : "is-open"}>{data.protection.uploadsBlocked ? "Blocked" : "Accepting uploads"}</span>
          <small>{data.protection.mode.replaceAll("_", " ")}</small>
        </div>
        {!data.protection.uploadsBlocked ? <form className="storage-action-form" onSubmit={(event) => {
          event.preventDefault();
          if (pauseReason.trim().length < 3) return;
          pause.mutate({ data: { reason: pauseReason.trim() } }, { onSuccess: () => { setPauseReason(""); void afterMutation("Uploads paused. The protection state has been refreshed."); } });
        }}>
          <label htmlFor="storage-pause-reason">Pause new uploads</label>
          <textarea id="storage-pause-reason" value={pauseReason} maxLength={500} minLength={3} required onChange={(event) => setPauseReason(event.target.value)} placeholder="Why are uploads being paused?" data-testid="input-storage-pause-reason" />
          <button type="submit" className="storage-button storage-button--danger" disabled={busy || pauseReason.trim().length < 3} data-testid="button-pause-storage"><Pause size={14} />{pause.isPending ? "Pausing…" : "Pause uploads"}</button>
        </form> : <div className="storage-resume-actions">
          <div className="storage-safe-note" data-testid="status-safe-resume-readiness">
            {safeResumeIssue ? <><AlertTriangle size={15} /><span>{safeResumeIssue}</span></> : <><Check size={15} /><span>Fresh metrics are below the configured storage allowance.</span></>}
          </div>
          <button type="button" className="storage-button" disabled={busy || Boolean(safeResumeIssue)} data-testid="button-resume-safe" onClick={() => {
            if (!safeResumeIssue && window.confirm(
              `Resume uploads in safe mode?\n\nCurrent storage: ${formatBytes(data.currentBytes)}\nFree allowance: ${data.allowanceGbMonth} GB-month\nProjected level-held estimate: ${data.projectedGbMonthEstimate?.toFixed(2) ?? "Unavailable"} GB-month\n95% pause threshold: ${data.currentStoragePercent?.toFixed(1) ?? "Unavailable"}% used\nPaid usage currently approved: ${data.settings.paidUsageApproved ? "Yes" : "No"}\nEstimated additional charges: unavailable; analytics are not an invoice.\n\nAutomatic protection will be enabled and the server will re-check Cloudflare metrics before resuming.`,
            )) {
              resume.mutate({ data: { mode: "safe", confirmation: true } }, { onSuccess: () => void afterMutation("Uploads resumed in safe mode.") });
            }
          }}>Resume in safe mode</button>
          <label htmlFor="storage-paid-reason">Paid-use reason <span>Required</span></label>
          <textarea id="storage-paid-reason" value={paidReason} minLength={8} maxLength={500} onChange={(event) => setPaidReason(event.target.value)} placeholder="Document why paid usage is approved." data-testid="input-storage-paid-reason" />
          <label className="storage-check"><input type="checkbox" checked={paidAcknowledged} onChange={(event) => setPaidAcknowledged(event.target.checked)} data-testid="checkbox-paid-use-acknowledgement" /><span>I understand the paid-use risk described below and authorize uploads to resume in paid mode.</span></label>
          <button type="button" className="storage-button storage-button--danger" disabled={busy || !currentIsFresh || !paidAcknowledged || paidReason.trim().length < 8} data-testid="button-resume-paid" onClick={() => {
            if (!currentIsFresh || !paidAcknowledged || paidReason.trim().length < 8) return;
            if (window.confirm(
              `Final confirmation: resume uploads in paid mode?\n\nCurrent storage: ${formatBytes(data.currentBytes)}\nFree allowance: ${data.allowanceGbMonth} GB-month\nProjected level-held estimate: ${data.projectedGbMonthEstimate?.toFixed(2) ?? "Unavailable"} GB-month\nCurrent storage threshold: ${data.currentStoragePercent?.toFixed(1) ?? "Unavailable"}% used\nPaid usage currently approved: ${data.settings.paidUsageApproved ? "Yes" : "No"}\nEstimated additional charges: unavailable; analytics are not an invoice.\n\nCloudflare may charge. No verified hard spending cap is enforced.`,
            )) {
              resume.mutate({ data: { mode: "paid", reason: paidReason.trim(), confirmation: true } }, { onSuccess: () => { setPaidReason(""); setPaidAcknowledged(false); void afterMutation("Uploads resumed in paid mode. The approval is recorded in the protection history."); } });
            }
          }}>{resume.isPending ? "Resuming…" : "Confirm paid-mode resume"}</button>
          <div className="storage-paid-warning" data-testid="warning-storage-paid-usage"><strong>Paid usage carries financial risk</strong><p>Cloudflare may charge for usage beyond included allowances. No reliable charge estimate is available here; analytics are not an invoice, and no verified hard Cloudflare spending cap is enforced. A fresh successful metrics sync is required before either resume mode.</p></div>
        </div>}
      </section>
    </div>

    <form className="storage-card storage-settings" onSubmit={submitSettings} aria-label="Storage settings">
      <div className="storage-card__heading"><div><span className="storage-overline">POLICY & NOTIFICATIONS</span><h3>Monitoring settings</h3></div><span className="storage-card__meta">Saved to site policy</span></div>
      <div className="storage-settings__grid">
        {([
          ["warningPercent", "Warning threshold", 1, 99],
          ["criticalPercent", "Critical threshold", 2, 99],
          ["blockPercent", "Pause threshold", 3, 99],
          ["fullPercent", "Full threshold", 4, 100],
        ] as const).map(([key, label, min, max]) => <label key={key}>{label}<span className="storage-input-suffix"><input type="number" min={min} max={max} required value={form[key] ?? ""} onChange={(event) => setForm((prior) => ({ ...prior, [key]: Number(event.target.value) }))} data-testid={`input-storage-${key}`} /><b>%</b></span></label>)}
        <label>Monitoring frequency <span className="storage-input-suffix"><input type="number" min={15} max={1440} step={15} required value={form.monitoringFrequencyMinutes ?? ""} onChange={(event) => setForm((prior) => ({ ...prior, monitoringFrequencyMinutes: Number(event.target.value) }))} data-testid="input-storage-frequency" /><b>minutes</b></span></label>
        <label className="storage-settings__email">Admin notification email <input type="email" maxLength={254} value={form.notificationEmail ?? ""} onChange={(event) => setForm((prior) => ({ ...prior, notificationEmail: event.target.value }))} placeholder="Allowlisted admin address" data-testid="input-storage-notification-email" /><small>Only addresses on the configured administrator allowlist can be saved.</small></label>
        <label className="storage-toggle"><input type="checkbox" checked={Boolean(form.automaticProtectionEnabled)} onChange={(event) => setForm((prior) => ({ ...prior, automaticProtectionEnabled: event.target.checked }))} data-testid="checkbox-storage-automatic-protection" /><span><b>Automatic upload protection</b><small>Pause uploads when configured protection thresholds are reached.</small></span></label>
      </div>
      <div className="storage-settings__footer"><p>Thresholds must increase in order: warning, critical, pause, full.</p><button type="submit" className="storage-button storage-button--primary" disabled={busy} data-testid="button-save-storage-settings">{update.isPending ? "Saving settings…" : "Save settings"}</button></div>
    </form>

    <div className="storage-detail-grid storage-detail-grid--lower">
      <section className="storage-card" aria-label="Recent storage alerts">
        <div className="storage-card__heading"><div><span className="storage-overline">NOTIFICATIONS</span><h3>Recent alerts</h3></div><span className="storage-card__meta">{data.alerts.length} recorded</span></div>
        {data.alerts.length ? <div className="storage-list">{data.alerts.slice(0, 8).map((alert) => <article key={alert.id} data-testid={`storage-alert-${alert.id}`}>
          <span className="storage-list__mark"><AlertTriangle size={14} /></span><div><strong>{alert.metric.replace("_", " ")} · {alert.thresholdPercent}% threshold</strong><small>Observed {alert.observedValue.toLocaleString()} · {formatDate(alert.createdAt)}</small></div><span className={`storage-email-status is-${alert.emailStatus}`}>{alert.emailStatus}</span>
        </article>)}</div> : <div className="storage-empty" data-testid="storage-alerts-empty"><Check size={18} /><p>No storage alerts recorded.</p></div>}
      </section>
      <section className="storage-card" aria-label="Protection event history">
        <div className="storage-card__heading"><div><span className="storage-overline">AUDIT TRAIL</span><h3>Protection events</h3></div><ShieldCheck size={19} /></div>
        {data.protectionEvents.length ? <div className="storage-list">{data.protectionEvents.slice(0, 8).map((event) => <article key={event.id} data-testid={`storage-protection-event-${event.id}`}>
          <span className="storage-list__mark"><ShieldCheck size={14} /></span><div><strong>{event.action.replaceAll(".", " ").replaceAll("_", " ")}</strong><small>{event.reason || "No reason supplied"} · {formatDate(event.createdAt)}</small></div><span className="storage-email-status">{event.mode ?? "system"}</span>
        </article>)}</div> : <div className="storage-empty" data-testid="storage-events-empty"><ShieldCheck size={18} /><p>No protection events recorded.</p></div>}
      </section>
    </div>
    <footer className="storage-footnote"><span>Bucket {data.bucketName || "not configured"}</span><span>Last failure {formatDate(data.lastFailureAt)}</span><span>Operation window {formatDate(data.operationWindowStart)} — {formatDate(data.operationWindowEnd)}</span></footer>
  </section>;
}
