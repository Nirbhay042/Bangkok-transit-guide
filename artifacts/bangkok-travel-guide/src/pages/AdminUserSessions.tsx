import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, RefreshCw, X } from "lucide-react";
import {
  getListAdminUserSessionsQueryKey,
  useListAdminUserSessions,
  useRevokeAdminUserSession,
} from "@workspace/api-client-react";
import type { AdminSession } from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";

function fmt(value: number | null | undefined): string {
  if (!value) return "Not reported";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function AdminUserSessions({ userId, label, onClose }: { userId: string; label: string; onClose: () => void }) {
  const cache = useQueryClient();
  const [pending, setPending] = useState<AdminSession | null>(null);
  const [message, setMessage] = useState("");
  const sessions = useListAdminUserSessions(userId, {
    query: {
      enabled: !!userId,
      queryKey: getListAdminUserSessionsQueryKey(userId),
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
    },
  });
  const revoke = useRevokeAdminUserSession();
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: getListAdminUserSessionsQueryKey(userId) });
    void cache.invalidateQueries({ queryKey: ["admin-audit"] });
  };

  const confirmRevoke = () => {
    if (!pending) return;
    const target = pending;
    revoke.mutate({ userId, sessionId: target.id, data: { confirm: true } }, {
      onSuccess: () => { setMessage("Session ended. That device is signed out."); setPending(null); refresh(); },
      onError: () => { setPending(null); refresh(); },
    });
  };

  const list = sessions.data?.sessions ?? [];

  return (
    <section className="admin-sessions" aria-label={`Active sessions for ${label}`} data-testid="panel-user-sessions">
      <div className="admin-section-heading">
        <div><span className="mini-label">ACTIVE SESSIONS</span><h3>{label}</h3></div>
        <div className="admin-sessions-tools">
          <button type="button" className="admin-action" onClick={refresh} disabled={sessions.isFetching} data-testid="button-sessions-refresh"><RefreshCw size={14} aria-hidden="true" />{sessions.isFetching ? "Refreshing…" : "Refresh"}</button>
          <button type="button" className="admin-action" onClick={onClose} data-testid="button-sessions-close"><X size={14} aria-hidden="true" />Close</button>
        </div>
      </div>
      <p className="admin-sessions-note">Up to 100 active sessions reported by the identity provider. IP address, device, login location and sign-in history are not collected.</p>
      {message && <p className="admin-feedback" role="status">{message}</p>}
      {revoke.isError && <p className="admin-error" role="alert">{adminErrorMessage(revoke.error, "The session could not be ended.")} The list has been refreshed; the session may already have ended.</p>}
      {sessions.data?.providerNote && <p className="admin-sessions-note" role="status">{sessions.data.providerNote}</p>}
      {sessions.isLoading ? <LoadingPanel label="Loading active sessions" /> : sessions.isError ? (
        <ErrorPanel message={adminErrorMessage(sessions.error, "Active sessions could not be loaded.")} retry={() => sessions.refetch()} />
      ) : list.length === 0 ? <p className="admin-empty">{sessions.data?.providerNote ? "Per-device session data is unavailable from this identity provider." : "No active sessions for this account."}</p> : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th scope="col">Session</th><th scope="col">Started</th><th scope="col">Last active</th><th scope="col">Expires</th><th scope="col">Action</th></tr></thead>
            <tbody>{list.map((session) => (
              <tr key={session.id}>
                <td><code>{session.id}</code><span className={`admin-status ${session.status === "active" ? "is-healthy" : "is-unavailable"}`}>{session.isCurrent ? "your current session" : session.status}</span></td>
                <td>{fmt(session.createdAt)}</td>
                <td>{fmt(session.lastActiveAt)}</td>
                <td>{fmt(session.expiresAt)}</td>
                <td>
                  <button type="button" className="admin-action is-danger" disabled={session.isCurrent || revoke.isPending}
                    title={session.isCurrent ? "Your own current session cannot be ended here" : undefined}
                    onClick={() => { setMessage(""); setPending(session); }} data-testid={`button-revoke-session-${session.id}`}>
                    <LogOut size={14} aria-hidden="true" />End session
                  </button>
                </td>
              </tr>
            ))}</tbody>
          </table>
          {(sessions.data?.total ?? 0) > list.length && <p className="admin-sessions-note">Showing {list.length} of {sessions.data?.total} sessions.</p>}
        </div>
      )}
      {pending && (
        <div className="admin-confirm" role="alertdialog" aria-modal="false" aria-labelledby="session-confirm-title" aria-describedby="session-confirm-body">
          <strong id="session-confirm-title">End this session?</strong>
          <p id="session-confirm-body">This immediately signs the device using session <code>{pending.id}</code> out of {label}'s account. The traveler can sign in again. This action is recorded in the admin audit trail.</p>
          <div>
            <button type="button" className="admin-action is-danger" onClick={confirmRevoke} disabled={revoke.isPending} data-testid="button-confirm-revoke">{revoke.isPending ? "Ending…" : "Sign this device out"}</button>
            <button type="button" className="admin-action" onClick={() => setPending(null)} disabled={revoke.isPending} data-testid="button-cancel-revoke">Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
