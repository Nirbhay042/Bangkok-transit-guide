import { useMemo, useState } from "react";
import { useAuth } from "../lib/auth-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Clock3, ExternalLink } from "lucide-react";
import { Link } from "wouter";
import { AppShell, LoadingPanel } from "../components/AppShell";
import { getSafeErrorMessage } from "../lib/connectionStatus";
import { authenticatedFetch } from "../lib/authenticated-fetch";
import "./Notifications.css";

type Notification = {
  id: number;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
};
type NotificationList = { items: Notification[]; unreadCount: number };

async function getNotifications(): Promise<NotificationList> {
  const response = await authenticatedFetch("/api/notifications", { headers: { Accept: "application/json" } });
  if (!response.ok) {
    const error = new Error("Notifications could not be loaded.");
    Object.assign(error, { status: response.status });
    throw error;
  }
  return response.json() as Promise<NotificationList>;
}

export default function NotificationsPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const query = useQuery({
    queryKey: ["my-notifications"],
    queryFn: getNotifications,
    enabled: Boolean(isLoaded && isSignedIn),
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: async (id: number) => {
      const response = await authenticatedFetch(`/api/notifications/${id}/read`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("This notification could not be marked as read.");
      return id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-notifications"] }),
  });
  const items = useMemo(() => (query.data?.items ?? []).filter((item) => filter === "all" || !item.readAt), [query.data?.items, filter]);

  if (!isLoaded) return <AppShell eyebrow="Your account" title="Notifications"><LoadingPanel label="Checking sign-in status" /></AppShell>;
  if (!isSignedIn) return <AppShell eyebrow="Your account" title="Sign in to view notifications"><p className="notification-empty">Notifications are available after you sign in.</p><Link className="button-primary" href="/sign-in">Sign in</Link></AppShell>;

  return (
    <AppShell eyebrow="Your account" title="Notifications" intro="Updates from Bangkok Transit Guide.">
      <section className="notification-page" aria-label="Your notifications">
        <div className="notification-toolbar">
          <span><Bell size={17} />{query.data?.unreadCount ?? 0} unread</span>
          <label>Show
            <select value={filter} onChange={(event) => setFilter(event.target.value as "all" | "unread")}>
              <option value="all">All notifications</option>
              <option value="unread">Unread only</option>
            </select>
          </label>
        </div>
        {query.isLoading ? <LoadingPanel label="Loading notifications" /> : query.isError ? (
          <div className="notification-empty" role="alert">{getSafeErrorMessage(query.error, "Notifications could not be loaded. Please try again.")}<button type="button" onClick={() => void query.refetch()}>Try again</button></div>
        ) : items.length ? (
          <div className="notification-list">
            {items.map((item) => (
              <article className={`notification-card${item.readAt ? " is-read" : " is-unread"}`} key={item.id}>
                <div className="notification-card__head">
                  <h2>{item.title}</h2>
                  {!item.readAt && <span className="notification-unread">New</span>}
                </div>
                <p>{item.body}</p>
                <div className="notification-card__footer">
                  <span><Clock3 size={14} />{new Date(item.createdAt).toLocaleString()}</span>
                  {!item.readAt && <button type="button" disabled={markRead.isPending} onClick={() => markRead.mutate(item.id)}><Check size={14} />Mark read</button>}
                </div>
              </article>
            ))}
          </div>
        ) : <div className="notification-empty"><Bell size={22} /><strong>{filter === "unread" ? "No unread notifications." : "You're all caught up."}</strong><p>New updates will appear here.</p><Link href="/">Back to the guide <ExternalLink size={14} /></Link></div>}
        {markRead.isError && <p className="notification-error" role="alert">{getSafeErrorMessage(markRead.error, "This notification could not be updated. Please try again.")}</p>}
      </section>
    </AppShell>
  );
}
