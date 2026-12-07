import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, FileClock, Send, Trash2 } from "lucide-react";
import { LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { adminFetch } from "../lib/admin-fetch";
import "./AdminNotificationsWorkspace.css";

type NoticeStatus = "draft" | "published" | "archived";
type AdminNotification = {
  id: number;
  title: string;
  body: string;
  status: NoticeStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  expiresAt: string | null;
  readCount: number;
};
type AdminNotificationList = { items: AdminNotification[] };
type Draft = { title: string; body: string; status: NoticeStatus; expiresAt: string };

const blankDraft: Draft = { title: "", body: "", status: "draft", expiresAt: "" };

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await adminFetch(url, {
    ...init,
    credentials: "include",
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function toInput(draft: Draft) {
  return {
    title: draft.title.trim(),
    body: draft.body.trim(),
    status: draft.status,
    expiresAt: draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
  };
}

export default function AdminNotificationsWorkspace() {
  const cache = useQueryClient();
  const [draft, setDraft] = useState<Draft>({ ...blankDraft });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const query = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: () => requestJson<AdminNotificationList>("/api/admin/notifications"),
    refetchInterval: 30_000,
  });
  const save = useMutation({
    mutationFn: () => requestJson<AdminNotification>(
      editingId === null ? "/api/admin/notifications" : `/api/admin/notifications/${editingId}`,
      {
        method: editingId === null ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toInput(draft)),
      },
    ),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["admin-notifications"] });
      await cache.invalidateQueries({ queryKey: ["my-notifications"] });
      setDraft({ ...blankDraft });
      setEditingId(null);
      setNotice("Notification saved.");
    },
  });
  const archive = useMutation({
    mutationFn: (id: number) => requestJson<void>(`/api/admin/notifications/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["admin-notifications"] });
      await cache.invalidateQueries({ queryKey: ["my-notifications"] });
      setNotice("Notification archived.");
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("");
    save.mutate();
  };

  return (
    <section className="admin-notifications" aria-label="Notification management">
      <div className="admin-notifications__intro">
        <div><span className="mini-label">IN-APP DELIVERY</span><h2>Notifications</h2><p>Draft and publish updates for signed-in travelers. Read totals are aggregated; individual reading activity is not exposed.</p></div>
        <span className="admin-notifications__channel"><Bell size={15} />In-app active · Email and push not configured</span>
      </div>
      <div className="admin-notifications__grid">
        <form className="admin-notifications__form" onSubmit={submit}>
          <h3>{editingId === null ? "Create notification" : "Edit notification"}</h3>
          <label>Title<input required maxLength={160} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></label>
          <label>Message<textarea required maxLength={4000} rows={6} value={draft.body} onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))} /></label>
          <div className="admin-notifications__controls">
            <label>Status<select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as NoticeStatus }))}><option value="draft">Draft</option><option value="published">Publish to all signed-in users</option></select></label>
            <label>Optional expiry<input type="datetime-local" value={draft.expiresAt} onChange={(event) => setDraft((current) => ({ ...current, expiresAt: event.target.value }))} /></label>
          </div>
          <p className="admin-notifications__hint">Publishing makes it visible in the in-app notification center. Email and push delivery require separate verified provider setup.</p>
          <div className="admin-notifications__actions">
            {editingId !== null && <button type="button" className="admin-action" onClick={() => { setEditingId(null); setDraft({ ...blankDraft }); }}>Cancel</button>}
            <button className="admin-action admin-action--primary" type="submit" disabled={save.isPending}><Send size={14} />{save.isPending ? "Saving…" : draft.status === "published" ? "Publish" : "Save draft"}</button>
          </div>
          {notice && <p role="status" className="admin-notifications__notice"><Check size={15} />{notice}</p>}
          {save.isError && <p role="alert" className="admin-notifications__error">{adminErrorMessage(save.error, "The notification could not be saved.")}</p>}
          {archive.isError && <p role="alert" className="admin-notifications__error">{adminErrorMessage(archive.error, "The notification could not be archived.")}</p>}
        </form>
        <section className="admin-notifications__history">
          <div className="admin-notifications__history-head"><div><h3>History</h3><p>Latest 200 items</p></div><FileClock size={18} /></div>
          {query.isLoading ? <LoadingPanel label="Loading notification history" /> : query.isError ? (
          <div role="alert" className="admin-notifications__error">{adminErrorMessage(query.error, "Notification history could not be loaded.")}<button type="button" className="admin-action" onClick={() => void query.refetch()}>Try again</button></div>
          ) : query.data?.items.length ? (
            <div className="admin-notifications__list">
              {query.data.items.map((item) => {
                const expired = item.status === "published" && item.expiresAt !== null && new Date(item.expiresAt).getTime() <= Date.now();
                const statusLabel = expired ? "expired" : item.status;
                return (
                  <article className="admin-notification-card" key={item.id}>
                  <div className="admin-notification-card__heading"><span className={`admin-status ${item.status === "published" && !expired ? "is-healthy" : "is-unavailable"}`}>{statusLabel}</span><small>{item.readCount} {item.readCount === 1 ? "read" : "reads"}</small></div>
                  <h4>{item.title}</h4><p>{item.body}</p>
                  <small>{item.publishedAt ? `Published ${new Date(item.publishedAt).toLocaleString()}` : `Draft saved ${new Date(item.updatedAt).toLocaleString()}`}{item.expiresAt ? ` · Expires ${new Date(item.expiresAt).toLocaleString()}` : ""}</small>
                  <div className="admin-notifications__actions">
                    {item.status !== "archived" && <button type="button" className="admin-action" onClick={() => {
                      setEditingId(item.id);
                      setDraft({
                        title: item.title,
                        body: item.body,
                        status: item.status,
                        expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "",
                      });
                      setNotice("");
                    }}>Edit</button>}
                    {item.status !== "archived" && <button type="button" className="admin-action is-danger" disabled={archive.isPending} onClick={() => {
                      if (window.confirm("Archive this notification? It will no longer appear to users.")) archive.mutate(item.id);
                    }}><Trash2 size={14} />Archive</button>}
                  </div>
                  </article>
                );
              })}
            </div>
          ) : <p className="admin-notifications__empty">No notifications yet.</p>}
        </section>
      </div>
    </section>
  );
}
