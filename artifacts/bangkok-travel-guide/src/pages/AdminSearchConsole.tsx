import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Link2, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { adminFetch } from "../lib/admin-fetch";

type SearchConsoleStatus = {
  configured: boolean;
  productionRuntime: boolean;
  connected: boolean;
  propertyUrl: string | null;
  connectedAt: string | null;
  redirectUri: string;
  scope: string;
};

type SearchConsoleRow = {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

type SearchConsoleReport = {
  propertyUrl: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    averagePosition: number | null;
  };
  daily: Array<{ date: string; clicks: number; impressions: number }>;
  topPages: Array<SearchConsoleRow & { page: string }>;
  topQueries: Array<SearchConsoleRow & { query: string }>;
  note: string;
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

function formatCtr(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function shortPage(value: string): string {
  try {
    const url = new URL(value);
    return `${url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

export default function AdminSearchConsole() {
  const queryClient = useQueryClient();
  const [refreshNotice, setRefreshNotice] = useState("");
  const status = useQuery({
    queryKey: ["admin-search-console-status"],
    queryFn: () => requestJson<SearchConsoleStatus>("/api/admin/search-console/status"),
    staleTime: 60_000,
    retry: false,
  });
  const report = useQuery({
    queryKey: ["admin-search-console-report"],
    queryFn: () => requestJson<SearchConsoleReport>("/api/admin/search-console/report"),
    enabled: status.data?.connected === true,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const refreshReport = async () => {
    setRefreshNotice("");
    const result = await report.refetch();
    if (result.isSuccess) {
      setRefreshNotice(`Report refreshed at ${new Date(result.dataUpdatedAt).toLocaleTimeString()}.`);
    }
  };
  const connect = useMutation({
    mutationFn: () => requestJson<{ authorizationUrl: string }>("/api/admin/search-console/connect", {
      method: "POST",
      body: JSON.stringify({}),
    }),
    onSuccess: ({ authorizationUrl }) => window.location.assign(authorizationUrl),
  });
  const disconnect = useMutation({
    mutationFn: () => requestJson<{ disconnected: boolean }>("/api/admin/search-console/disconnect", {
      method: "POST",
      body: JSON.stringify({}),
    }),
    onSuccess: () => {
      queryClient.setQueryData(["admin-search-console-status"], (current: SearchConsoleStatus | undefined) => ({
        configured: current?.configured ?? false,
        productionRuntime: current?.productionRuntime ?? false,
        connected: false,
        propertyUrl: null,
        connectedAt: null,
        redirectUri: current?.redirectUri ?? "",
        scope: current?.scope ?? "",
      }));
      queryClient.removeQueries({ queryKey: ["admin-search-console-report"] });
    },
  });

  const searchConsoleResult = new URLSearchParams(window.location.search).get("searchConsole");
  const data = report.data;
  const maxImpressions = Math.max(1, ...(data?.daily.map((day) => day.impressions) ?? []));

  return (
    <section className="admin-gsc" aria-labelledby="admin-gsc-title">
      <header className="admin-gsc-heading">
        <div>
          <strong id="admin-gsc-title">Google Search Console</strong>
          <span>Private, read-only search performance for the verified Bangkok Transit Guide property.</span>
        </div>
        <span className="admin-intelligence-safety"><ShieldCheck size={13} /> Admin-only · read-only</span>
      </header>

      {searchConsoleResult === "connected" && status.data?.connected && (
        <p className="admin-gsc-notice is-success" role="status">
          {report.isLoading ? "Google Search Console connected. Loading your report…" : "Google Search Console connected."}
        </p>
      )}
      {searchConsoleResult === "property-missing" && <p className="admin-gsc-notice is-error" role="alert">The connected Google account does not have access to the Bangkok Transit Guide property.</p>}
      {searchConsoleResult === "error" && <p className="admin-gsc-notice is-error" role="alert">Google authorization did not finish. Check the OAuth setup and try again.</p>}

      {status.isLoading && <p className="admin-intelligence-inline-note">Checking Search Console connection…</p>}
      {status.isError && <p className="admin-gsc-notice is-error" role="alert">{adminErrorMessage(status.error, "Connection status could not be checked. Refresh this section to retry.")}</p>}

      {status.data && !status.data.connected && (
        <div className="admin-gsc-setup">
          {status.data.configured && status.data.productionRuntime ? (
            <>
              <p>Google OAuth is configured. Connect the verified Google account to load aggregate Search Console data.</p>
              <button type="button" onClick={() => connect.mutate()} disabled={connect.isPending}>
                <Link2 size={14} />{connect.isPending ? "Opening Google…" : "Connect Google Search Console"}
              </button>
            </>
          ) : status.data.configured ? (
            <p>OAuth credentials are set. For safety, connect the Google account from the published production admin page, not Preview.</p>
          ) : (
            <>
              <p>One-time Google Cloud setup is still needed. Create a separate Web application OAuth client and enable the Search Console API. Do not reuse the Firebase sign-in client.</p>
              <div><span>Authorized redirect URI</span><code>{status.data.redirectUri}</code></div>
              <div><span>Read-only scope</span><code>{status.data.scope}</code></div>
              <small>Save the client ID and client secret as server-side Replit Secrets. Never put them in frontend code or send them in chat.</small>
            </>
          )}
        </div>
      )}

      {status.data?.connected && (
        <>
          <div className="admin-gsc-toolbar">
            <span>Connected property: <strong>{status.data.propertyUrl}</strong></span>
            <div>
              <button type="button" onClick={() => void refreshReport()} disabled={report.isFetching}><RefreshCw size={13} />{report.isFetching ? "Refreshing…" : "Refresh report"}</button>
              {report.isError && <button type="button" onClick={() => connect.mutate()} disabled={connect.isPending}><Link2 size={13} />Reconnect Google</button>}
              <button type="button" className="is-secondary" onClick={() => {
                if (window.confirm("Disconnect Google Search Console and revoke this app’s saved authorization?")) disconnect.mutate();
              }} disabled={disconnect.isPending}><Unplug size={13} />Disconnect</button>
            </div>
          </div>
          {refreshNotice && <p className="admin-gsc-notice is-success" role="status">{refreshNotice}</p>}
          {disconnect.isError && <p className="admin-gsc-notice is-error" role="alert">{adminErrorMessage(disconnect.error, "Google Search Console could not be disconnected.")}</p>}
          {report.isLoading && <p className="admin-intelligence-inline-note">Loading Search Console’s latest complete data…</p>}
          {report.isError && <p className="admin-gsc-notice is-error" role="alert">{adminErrorMessage(report.error, "Search Console report could not be loaded.")}</p>}
          {data && (
            <>
              <div className="admin-gsc-period">Last 28 complete days · {data.startDate} to {data.endDate} · updated {new Date(data.generatedAt).toLocaleString()}</div>
              <div className="admin-gsc-kpis">
                <article><span>Clicks</span><strong>{data.totals.clicks.toLocaleString()}</strong></article>
                <article><span>Impressions</span><strong>{data.totals.impressions.toLocaleString()}</strong></article>
                <article><span>Average CTR</span><strong>{formatCtr(data.totals.ctr)}</strong></article>
                <article><span>Average position</span><strong>{data.totals.averagePosition == null ? "—" : data.totals.averagePosition.toFixed(1)}</strong></article>
              </div>
              <div className="admin-gsc-daily" role="img" aria-label="Daily search impressions for the last 28 complete days">
                {data.daily.map((day) => (
                  <span key={day.date} title={`${day.date}: ${day.impressions} impressions, ${day.clicks} clicks`} style={{ height: `${day.impressions ? Math.max(5, (day.impressions / maxImpressions) * 100) : 2}%` }} />
                ))}
              </div>
              <div className="admin-gsc-lists">
                <section>
                  <h3>Top pages</h3>
                  {data.topPages.length ? <ul>{data.topPages.map((row) => <li key={row.page}><span title={row.page}>{shortPage(row.page)}</span><strong>{row.clicks} clicks · {row.impressions} impressions</strong></li>)}</ul> : <p>No page data in this period yet.</p>}
                </section>
                <section>
                  <h3>Top search queries</h3>
                  {data.topQueries.length ? <ul>{data.topQueries.map((row) => <li key={row.query}><span>{row.query}</span><strong>{row.clicks} clicks · {row.impressions} impressions</strong></li>)}</ul> : <p>No query data in this period yet. Google may omit anonymized or low-volume queries.</p>}
                </section>
              </div>
              <small className="admin-gsc-caveat">{data.note} <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Open Search Console <ExternalLink size={11} /></a></small>
            </>
          )}
        </>
      )}
      {connect.isError && <p className="admin-gsc-notice is-error" role="alert">{adminErrorMessage(connect.error, "Google Search Console could not be connected.")}</p>}
      {status.data?.connectedAt && <small className="admin-gsc-connected-at">Connected {new Date(status.data.connectedAt).toLocaleString()}.</small>}
    </section>
  );
}
