import { lazy, Suspense, useMemo, useState } from "react";
import { useAuth } from "../lib/auth-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Workbook } from "exceljs";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BrainCircuit,
  CheckCircle2,
  CreditCard,
  Cloud,
  Database,
  Download,
  Eye,
  FileText,
  FileClock,
  FileSpreadsheet,
  Gauge,
  Flag,
  Building2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  UserPlus,
  MapPinned,
} from "lucide-react";
import { Link } from "wouter";
import { AppShell, ErrorPanel, LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { adminFetch } from "../lib/admin-fetch";
import { getGetAdminBrowserPerformanceQueryKey, getGetAdminMonitoringSnapshotQueryKey, getListAdminBangkokAreaGuidesQueryKey, getListBangkokAreaGuidesQueryKey, getListAdminFeedbackQueryKey, getListAdminHotelCardOverridesQueryKey, getListPublicHotelCardOverridesQueryKey } from "@workspace/api-client-react";
import "./AdminFeedback.css";
import "./AdminErrorAlerts.css";
import "./AdminActivity.css";

const AdminAnalyticsPanel = lazy(() => import("./AdminAnalytics"));
const AdminContentWorkspace = lazy(() => import("./AdminContentWorkspace"));
const AdminNotificationsWorkspace = lazy(() => import("./AdminNotificationsWorkspace"));
const AdminMonitoring = lazy(() => import("./AdminMonitoring"));
const AdminBrowserPerformance = lazy(() => import("./AdminBrowserPerformance"));
const AdminFeedbackWorkspace = lazy(() => import("./AdminFeedbackWorkspace"));
const AdminIntelligencePanel = lazy(() => import("./AdminIntelligence"));
const AdminSubscriptions = lazy(() => import("./AdminSubscriptions"));
const AdminAreaGuides = lazy(() => import("./AdminAreaGuides"));
const AdminMapServices = lazy(() => import("./AdminMapServices"));
const AdminStorageManagement = lazy(() => import("./AdminStorageManagement"));
const AdminHotels = lazy(() => import("./AdminHotels"));

type AdminAccess = { canAdmin: boolean };
type AdminOverview = {
  users: number;
  travelerProfiles: number;
  tripPlans: number;
  publishedReviews: number;
  discussions: number;
  travelerPhotos: number;
  pendingReports: number;
  activeErrors: number;
  errorsLast24Hours: number;
  recentRegistrations: {
    id: string;
    name: string;
    email: string | null;
    createdAt: number;
  }[];
  system: {
    database: "healthy" | "unavailable";
    uptimeSeconds: number;
    heapUsedBytes: number;
    emailAlertsConfigured: boolean;
  };
};
type AdminUser = {
  id: string;
  email: string | null;
  name: string;
  firstName: string;
  lastName: string;
  createdAt: number;
  lastSignInAt: number | null;
  banned: boolean;
  emailVerified: boolean;
};
type UserList = { users: AdminUser[]; total: number; page: number; pageSize: number };
type UserStatusFilter = "all" | "active" | "suspended";
type UserSort = "-created_at" | "created_at" | "-last_sign_in_at" | "last_sign_in_at" | "first_name" | "-first_name";
type ErrorEvent = {
  id: number;
  method: string;
  route: string;
  statusCode: number;
  requestId: string | null;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastAlertAt: string | null;
  alertStatus: string;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
};
type AuditEvent = {
  id: number;
  actorUserId: string;
  action: string;
  subjectUserId: string | null;
  createdAt: string;
};
type ErrorList = { events: ErrorEvent[] };
type AuditList = { events: AuditEvent[] };
type AdminTab = "overview" | "analytics" | "subscriptions" | "intelligence" | "users" | "content" | "notifications" | "monitoring" | "alerts" | "audit" | "feedback" | "areas" | "hotels" | "maps" | "storage";

function emailAlertLabel(status: string): string {
  if (status === "off") return "Not configured";
  if (status === "pending") return "Pending";
  if (status === "sent") return "Sent";
  if (status === "failed") return "Failed";
  return "Status unavailable";
}

function auditActionLabel(action: string): string {
  const readable = action.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  return readable ? readable[0].toUpperCase() + readable.slice(1) : "Unknown action";
}

function initialAdminTab(): AdminTab {
  const requested = new URLSearchParams(window.location.search).get("tab");
  const validTabs: AdminTab[] = [
    "overview",
    "analytics",
    "subscriptions",
    "intelligence",
    "users",
    "content",
    "notifications",
    "monitoring",
    "alerts",
    "audit",
    "feedback",
    "areas",
    "hotels",
    "maps",
    "storage",
  ];
  return validTabs.includes(requested as AdminTab) ? requested as AdminTab : "overview";
}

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
  return response.json() as Promise<T>;
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const text = csv.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted && character === '"' && text[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else {
      field += character;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function downloadXlsx(workbook: Workbook, fileName: string): Promise<void> {
  return workbook.xlsx.writeBuffer().then((buffer) => {
    const objectUrl = URL.createObjectURL(new Blob([buffer as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  });
}

function formatDate(value: string | number | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatAdminCount(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString() : "—";
}

function formatHeapSize(bytes: number | undefined): string {
  return typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0
    ? `${Math.floor(bytes / 1024 / 1024)} MB`
    : "—";
}

export default function Admin() {
  const { isLoaded, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const [tab, setTab] = useState<AdminTab>(initialAdminTab);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [userStatus, setUserStatus] = useState<UserStatusFilter>("all");
  const [userSort, setUserSort] = useState<UserSort>("-created_at");
  const [inviteEmail, setInviteEmail] = useState("");
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [auditDays, setAuditDays] = useState("30");
  const [refreshing, setRefreshing] = useState(false);

  const access = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => requestJson<AdminAccess>("/api/admin/access"),
    enabled: Boolean(isLoaded && isSignedIn),
    retry: false,
    staleTime: 60_000,
  });
  const allowed = access.data?.canAdmin === true;
  const overview = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => requestJson<AdminOverview>("/api/admin/overview"),
    enabled: allowed && tab === "overview",
    refetchInterval: 30_000,
  });
  const users = useQuery({
    queryKey: ["admin-users", search, page, userStatus, userSort],
    queryFn: () => requestJson<UserList>(`/api/admin/users?page=${page}&q=${encodeURIComponent(search)}&status=${userStatus}&sort=${encodeURIComponent(userSort)}`),
    enabled: allowed && tab === "users",
    placeholderData: (previous) => previous,
  });
  const errorEvents = useQuery({
    queryKey: ["admin-errors"],
    queryFn: () => requestJson<ErrorList>("/api/admin/errors"),
    enabled: allowed && tab === "alerts",
    refetchInterval: 30_000,
  });
  const audit = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () => requestJson<AuditList>("/api/admin/audit"),
    enabled: allowed && tab === "audit",
  });

  const userAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "ban" | "unban" }) =>
      requestJson<{ success: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/${action}`, { method: "POST" }),
    onSuccess: (_result, variables) => {
      setFeedback(variables.action === "ban" ? "Account suspended." : "Account restored.");
      void cache.invalidateQueries({ queryKey: ["admin-users"] });
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
  });
  const inviteUser = useMutation({
    mutationFn: (email: string) => requestJson<{ id: string; email: string }>("/api/admin/users/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }),
    onSuccess: (invitation) => {
      setInviteEmail("");
      setFeedback(`Invitation sent to ${invitation.email}. The traveler will set their own sign-in credentials.`);
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
  });
  const editUserProfile = useMutation({
    mutationFn: ({ id, firstName, lastName }: { id: string; firstName: string; lastName: string }) =>
      requestJson<AdminUser>(`/api/admin/users/${encodeURIComponent(id)}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName }),
      }),
    onSuccess: () => {
      setEditUser(null);
      setFeedback("Traveler profile updated.");
      void cache.invalidateQueries({ queryKey: ["admin-users"] });
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
  });
  const deleteUser = useMutation({
    mutationFn: ({ id, confirmation }: { id: string; confirmation: string }) =>
      requestJson<{ success: boolean; publicContributionsAnonymized: boolean }>(
        `/api/admin/users/${encodeURIComponent(id)}/delete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmation }),
        },
      ),
    onSuccess: () => {
      setFeedback("Traveler account deleted; public contributions are now anonymous.");
      void cache.invalidateQueries({ queryKey: ["admin-users"] });
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
    onError: () => {
      void cache.invalidateQueries({ queryKey: ["admin-users"] });
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
  });
  const exportUsers = useMutation({
    mutationFn: async () => {
      const params = new URLSearchParams({ q: search, status: userStatus, sort: userSort });
      const response = await adminFetch(`/api/admin/users/export?${params}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error || "User export failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "bangkok-transit-guide-users.csv";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onSuccess: () => setFeedback("Filtered user directory downloaded as CSV."),
  });
  const exportUsersExcel = useMutation({
    mutationFn: async () => {
      const params = new URLSearchParams({ q: search, status: userStatus, sort: userSort });
      const response = await adminFetch(`/api/admin/users/export?${params}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error || "User export failed.");
      }
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Bangkok Transit Guide";
      const sheet = workbook.addWorksheet("Users");
      sheet.addRows(parseCsvRows(await response.text()));
      const header = sheet.getRow(1);
      header.font = { bold: true, color: { argb: "FF17365D" } };
      header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FA" } };
      sheet.columns.forEach((column) => { column.width = 20; });
      await downloadXlsx(workbook, "bangkok-transit-guide-users.xlsx");
    },
    onSuccess: () => setFeedback("Filtered user directory downloaded as an Excel workbook."),
  });
  const resolveEvent = useMutation({
    mutationFn: (id: number) =>
      requestJson<{ success: boolean }>(`/api/admin/errors/${id}/resolve`, { method: "POST" }),
    onSuccess: () => {
      setFeedback("Incident marked resolved.");
      void cache.invalidateQueries({ queryKey: ["admin-errors"] });
      void cache.invalidateQueries({ queryKey: ["admin-overview"] });
      void cache.invalidateQueries({ queryKey: ["admin-audit"] });
    },
  });

  const refreshAdminData = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["admin-overview"] }),
        cache.invalidateQueries({ queryKey: ["admin-errors"] }),
        cache.invalidateQueries({ queryKey: ["admin-users"] }),
        cache.invalidateQueries({ queryKey: getListAdminFeedbackQueryKey() }),
        cache.invalidateQueries({ queryKey: getListAdminBangkokAreaGuidesQueryKey() }),
        cache.invalidateQueries({ queryKey: getListBangkokAreaGuidesQueryKey() }),
        cache.invalidateQueries({ queryKey: getListAdminHotelCardOverridesQueryKey() }),
        cache.invalidateQueries({ queryKey: getListPublicHotelCardOverridesQueryKey() }),
        cache.invalidateQueries({ queryKey: ["admin-audit"] }),
        cache.invalidateQueries({ queryKey: ["admin-analytics"] }),
        cache.invalidateQueries({ queryKey: ["/api/admin/content"] }),
        cache.invalidateQueries({ queryKey: ["/api/admin/settings"] }),
        cache.invalidateQueries({ queryKey: ["/api/admin/seo"] }),
        cache.invalidateQueries({ queryKey: ["/api/admin/redirects"] }),
        cache.invalidateQueries({ queryKey: ["admin-notifications"] }),
        cache.invalidateQueries({ queryKey: getGetAdminMonitoringSnapshotQueryKey() }),
        cache.invalidateQueries({ queryKey: getGetAdminBrowserPerformanceQueryKey() }),
        cache.invalidateQueries({ queryKey: ["admin-intelligence-health"] }),
        cache.invalidateQueries({ queryKey: ["admin-intelligence-alert-thresholds"] }),
        cache.invalidateQueries({ queryKey: ["admin-intelligence-seo-content"] }),
        cache.invalidateQueries({ queryKey: ["admin-intelligence-automations"] }),
        cache.invalidateQueries({ queryKey: ["admin-search-console-status"] }),
        cache.invalidateQueries({ queryKey: ["admin-search-console-report"] }),
        cache.invalidateQueries({ queryKey: ["admin-phase3-security"] }),
        cache.invalidateQueries({ queryKey: ["admin-phase3-workflows"] }),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    setFeedback("");
    setPage(0);
    const url = new URL(window.location.href);
    if (nextTab === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", nextTab);
    window.history.replaceState(window.history.state, "", url);
  };

  const tabs = useMemo(() => [
    { id: "overview" as const, label: "Overview", Icon: Activity },
    { id: "analytics" as const, label: "Analytics", Icon: Eye },
    { id: "subscriptions" as const, label: "Subscriptions", Icon: CreditCard },
    { id: "intelligence" as const, label: "AI assistant", Icon: BrainCircuit },
    { id: "users" as const, label: "Users", Icon: Users },
    { id: "content" as const, label: "Content & site", Icon: FileText },
    { id: "notifications" as const, label: "Notifications", Icon: Bell },
    { id: "monitoring" as const, label: "Monitoring", Icon: Gauge },
    { id: "alerts" as const, label: "Errors & alerts", Icon: AlertTriangle },
    { id: "audit" as const, label: "Admin activity", Icon: FileClock },
    { id: "feedback" as const, label: "Feedback", Icon: MessageSquare },
    { id: "areas" as const, label: "Area guides", Icon: MapPinned },
    { id: "hotels" as const, label: "Hotels", Icon: Building2 },
    { id: "maps" as const, label: "Map services", Icon: MapPinned },
    { id: "storage" as const, label: "Storage", Icon: Cloud },
  ], []);

  if (!isLoaded || (isSignedIn && access.isLoading)) {
    return <AppShell eyebrow="Admin console" title="Checking access" className="admin-console-shell"><LoadingPanel label="Checking admin access" /></AppShell>;
  }
  if (!isSignedIn) {
    return <AppShell eyebrow="Admin console" title="Sign in to continue" className="admin-console-shell"><p className="admin-notice">Sign in with an authorized administrator account to open this console.</p><Link href="/sign-in">Sign in <ArrowRight size={15} /></Link></AppShell>;
  }
  if (access.isError) {
    return <AppShell eyebrow="Admin console" title="Access check unavailable" className="admin-console-shell"><ErrorPanel message={adminErrorMessage(access.error, "Admin permissions could not be checked.")} retry={() => access.refetch()} /></AppShell>;
  }
  if (!allowed) {
    return <AppShell eyebrow="Admin console" title="Administrator access required" className="admin-console-shell"><div className="admin-notice"><ShieldCheck size={20} /><p>This area is restricted to designated administrators.</p></div></AppShell>;
  }

  const summary = overview.data;
  const metrics = [
    { label: "Registered accounts", value: summary?.users, Icon: Users },
    { label: "Saved traveler profiles", value: summary?.travelerProfiles, Icon: ShieldCheck },
    { label: "Trip plans", value: summary?.tripPlans, Icon: Activity },
    { label: "Published reviews", value: summary?.publishedReviews, Icon: CheckCircle2 },
    { label: "Discussions", value: summary?.discussions, Icon: MessageSquare },
    { label: "Traveler photos", value: summary?.travelerPhotos, Icon: Eye },
    { label: "Open content reports", value: summary?.pendingReports, Icon: Flag },
    { label: "Open server incidents", value: summary?.activeErrors, Icon: AlertTriangle },
    { label: "Errors in 24 hours", value: summary?.errorsLast24Hours, Icon: FileClock },
  ];

  return (
    <AppShell eyebrow="Bangkok Transit Guide · Admin" title="Admin console" intro="Review site activity, manage accounts and monitor server incidents." className="admin-console-shell">
      <div className="admin-console">
        <section className="admin-navigation" aria-label="Admin console navigation">
          <div className="admin-navigation__heading">
            <span>CONSOLE SECTIONS</span>
            <button
              className="admin-refresh"
              type="button"
              onClick={() => void refreshAdminData()}
              disabled={refreshing}
              aria-label="Refresh admin data"
              title="Refresh"
              data-testid="button-refresh-admin-data"
            >
              <RefreshCw size={15} className={refreshing ? "is-spinning" : undefined} />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>
          <nav className="admin-tabs" aria-label="Admin sections">
            {tabs.map(({ id, label, Icon }) => (
              <button
                className={tab === id ? "is-active" : ""}
                type="button"
                key={id}
                onClick={() => selectTab(id)}
                aria-current={tab === id ? "page" : undefined}
                data-testid={`button-admin-tab-${id}`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </section>
        {feedback && <p className="admin-feedback" role="status">{feedback}</p>}

        {tab === "overview" && (
          <section className="admin-section admin-overview" aria-label="Site overview">
            {overview.isLoading ? <LoadingPanel label="Loading site activity" /> : overview.isError ? <ErrorPanel message={adminErrorMessage(overview.error, "The site overview could not be loaded.")} retry={() => overview.refetch()} /> : (
              <>
                <p className="admin-overview-meta">Database counts refresh every 30 seconds; account-directory counts may lag up to 60 seconds · Updated {formatDate(overview.dataUpdatedAt)}</p>
                <div className="admin-metrics">
                  {metrics.map(({ label, value, Icon }) => (
                    <article className="admin-metric" key={label} data-testid={`admin-overview-metric-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
                      <span><Icon size={17} aria-hidden="true" />{label}</span>
                      <strong>{formatAdminCount(value)}</strong>
                    </article>
                  ))}
                </div>
                <section className="admin-subscriptions-shortcut" aria-label="Subscription controls">
                  <div className="admin-subscriptions-shortcut__icon"><CreditCard size={19} aria-hidden="true" /></div>
                  <div>
                    <strong>Subscriptions and free limits</strong>
                    <p>Review paid Premium passes and control whether feature limits are active.</p>
                  </div>
                  <button className="admin-action" type="button" onClick={() => selectTab("subscriptions")}>Subscriptions</button>
                </section>
                <div className="admin-system-grid">
                  <article className="admin-system-card">
                    <span className="admin-system-icon"><Database size={18} /></span>
                    <div><strong>Database</strong><span className={`admin-status is-${summary?.system.database}`}>{summary?.system.database}</span></div>
                    <small>PostgreSQL connection health</small>
                  </article>
                  <article className="admin-system-card">
                    <span className="admin-system-icon"><Activity size={18} /></span>
                    <div><strong>Overview API</strong><span className={`admin-status ${overview.isSuccess ? "is-healthy" : "is-unavailable"}`}>{overview.isSuccess ? "responding" : "unavailable"}</span></div>
                    <small>Uptime {typeof summary?.system.uptimeSeconds === "number" ? formatDuration(summary.system.uptimeSeconds) : "—"} · Heap {formatHeapSize(summary?.system.heapUsedBytes)}</small>
                  </article>
                  <article className="admin-system-card">
                    <span className="admin-system-icon"><AlertTriangle size={18} /></span>
                    <div><strong>Email alert setup</strong><span className={`admin-status ${summary?.system.emailAlertsConfigured ? "is-healthy" : "is-unavailable"}`}>{summary?.system.emailAlertsConfigured ? "configured" : "not configured"}</span></div>
                    <small>{summary?.system.emailAlertsConfigured ? "Provider, sender, and admin recipient are configured; delivery is not tested here." : "Incidents are saved here; provider, sender, and admin recipient setup is required for email."}</small>
                  </article>
                </div>
                <section className="admin-section" aria-label="Recent registrations">
                  <div className="admin-section-heading">
                    <div><span className="mini-label">LATEST ACCOUNTS</span><h2>Recently registered</h2></div>
                    <button type="button" className="admin-action" onClick={() => selectTab("users")}>Open user management</button>
                  </div>
                  {summary?.recentRegistrations.length ? (
                    <div className="admin-table-wrap admin-overview-registrations">
                      <table className="admin-table">
                        <thead><tr><th>Traveler</th><th>Registered</th></tr></thead>
                        <tbody>{summary.recentRegistrations.map((user) => (
                          <tr key={user.id}>
                            <td><strong>{user.name === "Traveler" ? "Name not set" : user.name}</strong><span>{user.email ?? "No email address"}</span></td>
                            <td>{formatDate(user.createdAt)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : <p className="admin-empty">No registered accounts yet.</p>}
                </section>
                <div className="admin-shortcuts">
                  <Link href="/moderation"><Flag size={16} /> Open content moderation <ArrowRight size={15} /></Link>
                  <Link href="/guide/metro"><Activity size={16} /> View public guide <ArrowRight size={15} /></Link>
                </div>
              </>
            )}
          </section>
        )}

        <Suspense fallback={<LoadingPanel label="Loading admin section" />}>
          {tab === "analytics" && <AdminAnalyticsPanel />}
          {tab === "subscriptions" && <AdminSubscriptions />}
          {tab === "intelligence" && <AdminIntelligencePanel />}
          {tab === "content" && <AdminContentWorkspace />}
          {tab === "notifications" && <AdminNotificationsWorkspace />}
          {tab === "monitoring" && <><AdminMonitoring /><AdminBrowserPerformance /></>}
          {tab === "hotels" && <AdminHotels />}
        </Suspense>

        {tab === "users" && (
          <section className="admin-section" aria-label="User directory">
            <div className="admin-section-heading">
              <div><span className="mini-label">ACCOUNT MANAGEMENT</span><h2>Traveler accounts</h2></div>
              <span>{users.isLoading ? "Loading accounts…" : users.isError ? "Account count unavailable" : `${users.data?.total ?? 0} matching accounts`}</span>
            </div>
            <div className="admin-user-tools">
              <label className="admin-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search name, email, or user ID" aria-label="Search user accounts" /></label>
              <label className="admin-user-filter">Status
                <select value={userStatus} onChange={(event) => { setUserStatus(event.target.value as UserStatusFilter); setPage(0); }}>
                  <option value="all">All accounts</option><option value="active">Active</option><option value="suspended">Suspended</option>
                </select>
              </label>
              <label className="admin-user-filter">Sort
                <select value={userSort} onChange={(event) => { setUserSort(event.target.value as UserSort); setPage(0); }}>
                  <option value="-created_at">Newest joined</option><option value="created_at">Oldest joined</option>
                  <option value="-last_sign_in_at">Recent sign-in</option><option value="last_sign_in_at">Oldest sign-in</option>
                  <option value="first_name">Name A–Z</option><option value="-first_name">Name Z–A</option>
                </select>
              </label>
              <button className="admin-action" type="button" disabled={exportUsers.isPending} onClick={() => exportUsers.mutate()}>
                <Download size={15} /> {exportUsers.isPending ? "Preparing…" : "Export CSV"}
              </button>
              <button className="admin-action" type="button" disabled={exportUsersExcel.isPending} onClick={() => exportUsersExcel.mutate()}>
                <FileSpreadsheet size={15} /> {exportUsersExcel.isPending ? "Preparing…" : "Export Excel"}
              </button>
            </div>
            <form className="admin-invite-form" onSubmit={(event) => {
              event.preventDefault();
              if (inviteEmail.trim()) inviteUser.mutate(inviteEmail.trim());
            }}>
              <label htmlFor="admin-invite-email">Invite a traveler</label>
              <input id="admin-invite-email" type="email" required maxLength={254} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="traveler@example.com" />
              <button className="admin-action" type="submit" disabled={inviteUser.isPending}><UserPlus size={15} />{inviteUser.isPending ? "Sending…" : "Send invite"}</button>
              <p>Firebase sends account setup instructions; travelers choose their own password. Admins cannot view or set passwords.</p>
            </form>
            <p className="admin-user-capability-note">Firebase Auth does not provide per-device session details. Suspend an account to block sign-in across devices.</p>
            {editUser && (
              <form className="admin-edit-user" onSubmit={(event) => {
                event.preventDefault();
                editUserProfile.mutate({ id: editUser.id, firstName: editFirstName, lastName: editLastName });
              }}>
                <div className="admin-section-heading"><div><span className="mini-label">EDIT PROFILE</span><h3>{editUser.email ?? editUser.id}</h3></div></div>
                <label>First name<input maxLength={100} value={editFirstName} onChange={(event) => setEditFirstName(event.target.value)} /></label>
                <label>Last name<input maxLength={100} value={editLastName} onChange={(event) => setEditLastName(event.target.value)} /></label>
                <button className="admin-action" type="submit" disabled={editUserProfile.isPending}>{editUserProfile.isPending ? "Saving…" : "Save changes"}</button>
                <button className="admin-action" type="button" onClick={() => setEditUser(null)}>Cancel</button>
              </form>
            )}
            {users.isLoading ? <LoadingPanel label="Loading accounts" /> : users.isError ? <ErrorPanel message={adminErrorMessage(users.error, "User accounts could not be loaded.")} retry={() => users.refetch()} /> : (
              <>
                <p className="admin-user-mobile-hint">On a phone, swipe the account table sideways to reach all actions.</p>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Traveler</th><th>Joined</th><th>Last sign-in</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>{users.data?.users.map((user) => (
                      <tr key={user.id}>
                        <td><strong>{user.name}</strong><span>{user.id}</span></td>
                        <td>{user.createdAt ? formatDate(user.createdAt) : "Not reported"}</td>
                        <td>{formatDate(user.lastSignInAt)}</td>
                        <td><span>{user.email ?? "No email"}</span><span className={`admin-status ${user.emailVerified ? "is-healthy" : "is-unavailable"}`}>{user.emailVerified ? "verified" : "unverified"}</span></td>
                        <td><span className={`admin-status ${user.banned ? "is-unavailable" : "is-healthy"}`}>{user.banned ? "suspended" : "active"}</span></td>
                        <td className="admin-user-actions">
                          <button className="admin-action" type="button" onClick={() => {
                            setEditUser(user);
                            setEditFirstName(user.firstName);
                            setEditLastName(user.lastName);
                          }}><Pencil size={14} />Edit</button>
                          <button className={user.banned ? "admin-action" : "admin-action is-danger"} type="button" disabled={userAction.isPending} onClick={() => {
                          const action = user.banned ? "unban" : "ban";
                          const confirmed = window.confirm(user.banned ? "Restore this traveler account?" : "Suspend this traveler account? The traveler will lose sign-in access until restored.");
                          if (confirmed) userAction.mutate({ id: user.id, action });
                        }}>{user.banned ? "Restore" : "Suspend"}</button>
                          <button className="admin-action is-danger" type="button" disabled={deleteUser.isPending || !user.email} data-testid={`button-delete-user-${user.id}`} onClick={() => {
                            if (!user.email) return;
                            const confirmation = window.prompt(`Permanently delete ${user.email}? Type the full email address to continue.`);
                            if (confirmation === null) return;
                            if (confirmation.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
                              setFeedback("Deletion cancelled because the email confirmation did not match.");
                              return;
                            }
                            const confirmed = window.confirm("This permanently removes private profile data, trips, saved places, points, notification receipts, reports, and unused uploads. Public reviews, photos, posts, and comments stay visible with an anonymous author. This cannot be undone.");
                            if (confirmed) deleteUser.mutate({ id: user.id, confirmation: confirmation.trim() });
                          }}>Delete account</button>
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {users.data?.users.length === 0 && <p className="admin-empty">No accounts match that search.</p>}
                </div>
                <div className="admin-pagination">
                  <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
                  <span>Page {page + 1} of {Math.max(1, Math.ceil((users.data?.total ?? 0) / (users.data?.pageSize ?? 30)))}</span>
                  <button type="button" disabled={(page + 1) * (users.data?.pageSize ?? 30) >= (users.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Next</button>
                </div>
                {userAction.isError && <p className="admin-error" role="alert">{adminErrorMessage(userAction.error, "The account status could not be changed.")}</p>}
                {deleteUser.isError && <p className="admin-error" role="alert">{adminErrorMessage(deleteUser.error, "The account could not be deleted.")}</p>}
                {inviteUser.isError && <p className="admin-error" role="alert">{adminErrorMessage(inviteUser.error, "The invitation could not be sent.")}</p>}
                {editUserProfile.isError && <p className="admin-error" role="alert">{adminErrorMessage(editUserProfile.error, "The traveler profile could not be updated.")}</p>}
                {exportUsers.isError && <p className="admin-error" role="alert">{adminErrorMessage(exportUsers.error, "The user export could not be created.")}</p>}
                {exportUsersExcel.isError && <p className="admin-error" role="alert">{adminErrorMessage(exportUsersExcel.error, "The user export could not be created.")}</p>}
              </>
            )}
          </section>
        )}

        {tab === "alerts" && (
          <section className="admin-section" aria-label="Server errors and alerts">
            <div className="admin-section-heading"><div><span className="mini-label">SERVER MONITORING</span><h2>Error incidents</h2></div><span>Up to 100 grouped HTTP 5xx events · open first · refreshes every 30 seconds</span></div>
            {errorEvents.isLoading ? <LoadingPanel label="Loading server incidents" /> : errorEvents.isError ? <ErrorPanel message={adminErrorMessage(errorEvents.error, "Server incidents could not be loaded.")} retry={() => errorEvents.refetch()} /> : (errorEvents.data?.events.length ?? 0) === 0 ? (
              <div className="admin-empty"><CheckCircle2 size={20} />No server errors have been recorded.</div>
            ) : (
              <div className="admin-error-list">{errorEvents.data?.events.map((event) => (
                <article className={`admin-error-card${event.resolvedAt ? " is-resolved" : ""}`} key={event.id}>
                  <div className="admin-error-card-heading"><span className={`admin-status ${event.resolvedAt ? "is-healthy" : "is-unavailable"}`}>{event.resolvedAt ? "resolved" : "open"}</span><span>HTTP {event.statusCode} · {event.occurrenceCount} occurrence{event.occurrenceCount === 1 ? "" : "s"}</span><time>{formatDate(event.lastSeenAt)}</time></div>
                  <code>{event.method} {event.route}</code>
                  <div className="admin-error-meta"><span>First seen {formatDate(event.firstSeenAt)}</span><span>Email delivery: {emailAlertLabel(event.alertStatus)}</span>{event.requestId && <span>Request {event.requestId}</span>}</div>
                  {!event.resolvedAt && <button type="button" className="admin-action" disabled={resolveEvent.isPending} onClick={() => resolveEvent.mutate(event.id)}>Mark resolved</button>}
                </article>
              ))}</div>
            )}
            {resolveEvent.isError && <p className="admin-error" role="alert">{adminErrorMessage(resolveEvent.error, "The incident could not be resolved.")}</p>}
          </section>
        )}

        {tab === "audit" && (
          <section className="admin-section" aria-label="Admin activity audit">
            <div className="admin-section-heading"><div><span className="mini-label">AUDIT TRAIL</span><h2>Administrator actions</h2></div><span>Latest 100 events</span></div>
            <div className="admin-audit-export">
              <label className="admin-user-filter">Export period
                <select value={auditDays} onChange={(event) => setAuditDays(event.target.value)} data-testid="select-audit-days">
                  <option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
                </select>
              </label>
              <a className="admin-action" href={`/api/admin/audit/export?days=${auditDays}`} download data-testid="link-audit-export"><Download size={15} />Export CSV</a>
              <p className="admin-sessions-note">CSV for the selected period, up to 10,000 rows. Contains no IP, device or browsing history.</p>
            </div>
            {audit.isLoading ? <LoadingPanel label="Loading admin activity" /> : audit.isError ? <ErrorPanel message={adminErrorMessage(audit.error, "Admin activity could not be loaded.")} retry={() => audit.refetch()} /> : (audit.data?.events.length ?? 0) === 0 ? <p className="admin-empty">No administrator actions have been recorded.</p> : (
              <div className="admin-audit-list">{audit.data?.events.map((event) => (
                <article key={event.id}><span><strong title={event.action}>{auditActionLabel(event.action)}</strong><small>Admin ID: {event.actorUserId}</small></span><span>{event.subjectUserId ? `Target ${event.subjectUserId}` : "System event"}<time>{formatDate(event.createdAt)}</time></span></article>
              ))}</div>
            )}
          </section>
        )}

        <Suspense fallback={<LoadingPanel label="Loading admin section" />}>
          {tab === "feedback" && <AdminFeedbackWorkspace />}
          {tab === "areas" && <AdminAreaGuides />}
          {tab === "maps" && <AdminMapServices />}
          {tab === "storage" && <AdminStorageManagement />}
        </Suspense>
      </div>
    </AppShell>
  );
}
