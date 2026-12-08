import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  Check,
  Clock3,
  FileClock,
  FileText,
  Globe2,
  Image,
  LockKeyhole,
  Link2,
  Plus,
  Pencil,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import {
  getGetAdminSiteSettingsQueryKey,
  getGetPublicSiteSettingsQueryKey,
  getGetPublishedContentQueryKey,
  getGetAdminContentLinkAuditQueryKey,
  getListAdminContentQueryKey,
  getListAdminContentVersionsQueryKey,
  getListAdminSeoOverridesQueryKey,
  getListPublicAnnouncementsQueryKey,
  getListAdminRedirectsQueryKey,
  getListPublicRedirectsQueryKey,
  useCreateAdminContent,
  useCreateAdminRedirect,
  useCompleteAdminContentMediaUpload,
  useDeleteAdminContent,
  useGetAdminSiteSettings,
  useGetAdminContentLinkAudit,
  useListAdminRedirects,
  useListAdminContent,
  useListAdminContentVersions,
  useListAdminSeoOverrides,
  useUpdateAdminContent,
  useUpdateAdminRedirect,
  useUpdateAdminSeoOverride,
  useUpdateAdminSiteSettings,
  useRequestAdminContentMediaUpload,
  useDeleteAdminRedirect,
  type AdminContentInput,
  type AdminContentItem,
  type AdminContentMediaUploadInput,
  type AdminRedirectInput,
  type AdminRedirect,
  type AdminContentVersion,
  type ListAdminContentParams,
  type AdminSeoOverride,
  type AdminSeoOverrideInput,
  type SiteSettings,
  type SiteSettingsUpdate,
} from "@workspace/api-client-react";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminContentWorkspace.css";

type WorkspaceTab = "content" | "settings" | "seo" | "redirects";
type ContentStatus = AdminContentInput["status"];
type ContentType = AdminContentInput["contentType"];
type ContentDraft = {
  contentType: ContentType;
  title: string;
  slug: string;
  summary: string;
  body: string;
  category: string;
  tags: string;
  imageUrl: string;
  videoUrl: string;
  imageAlt: string;
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImageUrl: string;
  noIndex: boolean;
  status: ContentStatus;
  scheduledAt: string;
};
type SeoDraft = {
  title: string;
  description: string;
  canonicalUrl: string;
  socialImageUrl: string;
  noIndex: boolean;
  keywords: string;
};
type SettingsDraft = {
  siteName: string;
  description: string;
  contactEmail: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  secondaryColor: string;
  themeMode: SiteSettings["themeMode"];
  fontFamily: SiteSettings["fontFamily"];
  language: string;
  timezone: string;
  currency: string;
  socialLinks: SiteSettings["socialLinks"];
  customHeaderLinks: SiteSettings["customHeaderLinks"];
  customFooterLinks: SiteSettings["customFooterLinks"];
  maintenanceMode: boolean;
};

const contentTypes: ContentType[] = ["page", "blog", "announcement", "faq", "banner", "media"];
const publicPaths = [
  "/", "/about", "/feedback", "/guide/hotels", "/guide/food", "/guide/metro",
  "/guide/metro/info", "/guide/metro/timings", "/guide/streets", "/guide/places",
  "/privacy-policy", "/terms-of-use", "/photo-credits",
];
const blankContent: ContentDraft = {
  contentType: "page", title: "", slug: "", summary: "", body: "", category: "",
  tags: "", imageUrl: "", videoUrl: "", imageAlt: "", seoTitle: "", metaDescription: "",
  canonicalUrl: "", ogImageUrl: "", noIndex: false, status: "draft", scheduledAt: "",
};
const blankSeo: SeoDraft = {
  title: "", description: "", canonicalUrl: "", socialImageUrl: "", noIndex: false, keywords: "",
};

function toLocalInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function displayDate(value: Date | string | null | undefined): string {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function toContentDraft(item?: AdminContentItem): ContentDraft {
  if (!item) return { ...blankContent };
  return {
    contentType: item.contentType,
    title: item.title,
    slug: item.slug,
    summary: item.summary ?? "",
    body: item.body ?? "",
    category: item.category ?? "",
    tags: (item.tags ?? []).join(", "),
    imageUrl: item.imageUrl ?? "",
    videoUrl: item.videoUrl ?? "",
    imageAlt: item.imageAlt ?? "",
    seoTitle: item.seoTitle ?? "",
    metaDescription: item.metaDescription ?? "",
    canonicalUrl: item.canonicalUrl ?? "",
    ogImageUrl: item.ogImageUrl ?? "",
    noIndex: item.noIndex,
    status: item.status,
    scheduledAt: toLocalInput(item.scheduledAt),
  };
}

function toSettingsDraft(settings?: SiteSettings): SettingsDraft {
  return {
    siteName: settings?.siteName ?? "",
    description: settings?.description ?? "",
    contactEmail: settings?.contactEmail ?? "",
    logoUrl: settings?.logoUrl ?? "",
    faviconUrl: settings?.faviconUrl ?? "",
    primaryColor: settings?.primaryColor ?? "#153a64",
    secondaryColor: settings?.secondaryColor ?? "#1aa276",
    themeMode: settings?.themeMode ?? "system",
    fontFamily: settings?.fontFamily ?? "plus-jakarta-sans",
    language: settings?.language === "en" ? "en-GB" : settings?.language ?? "en-GB",
    timezone: settings?.timezone ?? "Asia/Bangkok",
    currency: settings?.currency ?? "THB",
    socialLinks: {
      instagram: settings?.socialLinks.instagram ?? "",
      facebook: settings?.socialLinks.facebook ?? "",
      youtube: settings?.socialLinks.youtube ?? "",
      x: settings?.socialLinks.x ?? "",
    },
    customHeaderLinks: settings?.customHeaderLinks ?? [],
    customFooterLinks: settings?.customFooterLinks ?? [],
    maintenanceMode: settings?.maintenanceMode ?? false,
  };
}

function parseNavigationLinks(value: string, limit: number): SiteSettings["customHeaderLinks"] {
  return value.split("\n").map((line) => {
    const separator = line.indexOf("|");
    if (separator < 1) return null;
    const label = line.slice(0, separator).trim();
    const href = line.slice(separator + 1).trim();
    return label && href ? { label, href } : null;
  }).filter((link): link is { label: string; href: string } => Boolean(link)).slice(0, limit);
}

function formatNavigationLinks(links: SiteSettings["customHeaderLinks"]): string {
  return links.map(({ label, href }) => `${label} | ${href}`).join("\n");
}

function toSeoDraft(item?: AdminSeoOverride): SeoDraft {
  return item ? {
    title: item.title,
    description: item.description,
    canonicalUrl: item.canonicalUrl ?? "",
    socialImageUrl: item.socialImageUrl ?? "",
    noIndex: item.noIndex,
    keywords: item.keywords.join(", "),
  } : { ...blankSeo };
}

function scoreSeoDraft(draft: SeoDraft): number {
  let score = 0;
  if (draft.title.length >= 30 && draft.title.length <= 60) score += 25;
  if (draft.description.length >= 80 && draft.description.length <= 160) score += 25;
  if (draft.canonicalUrl.trim()) score += 20;
  if (draft.socialImageUrl.trim()) score += 15;
  if (!draft.noIndex) score += 15;
  return score;
}

function errorMessage(error: unknown, fallback: string): string {
  return adminErrorMessage(error, fallback);
}

function Field({
  label,
  children,
  wide = false,
  hint,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  hint?: string;
}) {
  return (
    <label className={`cw-field${wide ? " cw-field--wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function WorkspaceLoading({ rows = 4 }: { rows?: number }) {
  return <div className="cw-loading" role="status" aria-label="Loading workspace data">
    {Array.from({ length: rows }, (_, index) => <span className="cw-skeleton" key={index} />)}
  </div>;
}

export default function AdminContentWorkspace() {
  const cache = useQueryClient();
  const [tab, setTab] = useState<WorkspaceTab>("content");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedContentId, setSelectedContentId] = useState<number | null>(null);
  const [contentDraft, setContentDraft] = useState<ContentDraft>({ ...blankContent });
  const [contentNotice, setContentNotice] = useState("");
  const [mediaBusy, setMediaBusy] = useState(false);
  const [redirectDraft, setRedirectDraft] = useState<AdminRedirectInput>({
    sourcePath: "",
    destinationPath: "",
    statusCode: 301,
  });
  const [editingRedirectId, setEditingRedirectId] = useState<number | null>(null);
  const [redirectNotice, setRedirectNotice] = useState("");
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>(toSettingsDraft());
  const [settingsNotice, setSettingsNotice] = useState("");
  const [selectedPath, setSelectedPath] = useState("/");
  const [seoDraft, setSeoDraft] = useState<SeoDraft>({ ...blankSeo });
  const [seoNotice, setSeoNotice] = useState("");
  const [showVersions, setShowVersions] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  const contentParams = useMemo<ListAdminContentParams>(() => ({
    ...(typeFilter === "all" ? {} : { type: typeFilter as ContentType }),
    ...(statusFilter === "all" ? {} : { status: statusFilter as ContentStatus }),
  }), [typeFilter, statusFilter]);
  const contentQuery = useListAdminContent(contentParams, {
    query: { enabled: true, queryKey: getListAdminContentQueryKey(contentParams) },
  });
  const seoContentQuery = useListAdminContent({}, {
    query: { enabled: true, queryKey: getListAdminContentQueryKey({}) },
  });
  const contentItems = contentQuery.data?.items ?? [];
  const activeItem = contentItems.find((item) => item.id === selectedContentId);
  const visibleItems = contentItems.filter((item) => {
    const needle = search.trim().toLocaleLowerCase();
    return !needle || `${item.title} ${item.slug} ${item.category}`.toLocaleLowerCase().includes(needle);
  });
  const versionsQuery = useListAdminContentVersions(selectedContentId ?? 0, {
    query: {
      enabled: Boolean(selectedContentId && showVersions),
      queryKey: getListAdminContentVersionsQueryKey(selectedContentId ?? 0),
    },
  });
  const settingsQuery = useGetAdminSiteSettings({
    query: { enabled: true, queryKey: getGetAdminSiteSettingsQueryKey() },
  });
  const seoQuery = useListAdminSeoOverrides({
    query: { enabled: true, queryKey: getListAdminSeoOverridesQueryKey() },
  });
  const redirectsQuery = useListAdminRedirects({
    query: { enabled: tab === "redirects", queryKey: getListAdminRedirectsQueryKey() },
  });
  const linkAuditQuery = useGetAdminContentLinkAudit({
    query: { enabled: false, queryKey: getGetAdminContentLinkAuditQueryKey() },
  });
  const requestMediaUpload = useRequestAdminContentMediaUpload({ request: { credentials: "include" } });
  const completeMediaUpload = useCompleteAdminContentMediaUpload({ request: { credentials: "include" } });
  const createRedirect = useCreateAdminRedirect();
  const updateRedirect = useUpdateAdminRedirect();
  const deleteRedirect = useDeleteAdminRedirect();

  const createContent = useCreateAdminContent({
    mutation: {
      onSuccess: async (item) => {
        await Promise.all([
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey(contentParams) }),
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey({}) }),
          cache.invalidateQueries({ queryKey: getGetPublishedContentQueryKey(item.slug) }),
          cache.invalidateQueries({ queryKey: getListPublicAnnouncementsQueryKey() }),
        ]);
        setContentNotice("Content created and saved.");
        setSelectedContentId(null);
        setContentDraft({ ...blankContent });
        setEditorKey((value) => value + 1);
      },
    },
  });
  const updateContent = useUpdateAdminContent({
    mutation: {
      onSuccess: async (_item, variables) => {
        await Promise.all([
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey(contentParams) }),
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey({}) }),
          cache.invalidateQueries({ queryKey: getListAdminContentVersionsQueryKey(variables.id) }),
          cache.invalidateQueries({ queryKey: getGetPublishedContentQueryKey(variables.data.slug) }),
          cache.invalidateQueries({ queryKey: getListPublicAnnouncementsQueryKey() }),
        ]);
        setContentNotice("Changes saved.");
      },
    },
  });
  const deleteContent = useDeleteAdminContent({
    mutation: {
      onSuccess: async (_result, variables) => {
        await Promise.all([
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey(contentParams) }),
          cache.invalidateQueries({ queryKey: getListAdminContentQueryKey({}) }),
          cache.invalidateQueries({ queryKey: getListAdminContentVersionsQueryKey(variables.id) }),
          cache.invalidateQueries({ queryKey: getListPublicAnnouncementsQueryKey() }),
        ]);
        setSelectedContentId(null);
        setContentDraft({ ...blankContent });
        setContentNotice("Content archived.");
      },
    },
  });
  const updateSettings = useUpdateAdminSiteSettings({
    mutation: {
      onSuccess: async () => {
        await Promise.all([
          cache.invalidateQueries({ queryKey: getGetAdminSiteSettingsQueryKey() }),
          cache.invalidateQueries({ queryKey: getGetPublicSiteSettingsQueryKey() }),
        ]);
        setSettingsNotice("Website settings saved.");
      },
    },
  });
  const updateSeo = useUpdateAdminSeoOverride({
    mutation: {
      onSuccess: async () => {
        await cache.invalidateQueries({ queryKey: getListAdminSeoOverridesQueryKey() });
        setSeoNotice(`Search appearance saved for ${selectedPath}.`);
      },
    },
  });

  useEffect(() => {
    if (settingsQuery.data) setSettingsDraft(toSettingsDraft(settingsQuery.data));
  }, [settingsQuery.data]);
  useEffect(() => {
    const match = seoQuery.data?.items.find((item) => item.path === selectedPath);
    setSeoDraft(toSeoDraft(match));
  }, [seoQuery.data, selectedPath]);
  useEffect(() => {
    if (activeItem) {
      setContentDraft(toContentDraft(activeItem));
      setShowVersions(false);
      setEditorKey((value) => value + 1);
    }
  }, [activeItem]);

  const changeContent = <K extends keyof ContentDraft>(key: K, value: ContentDraft[K]) => {
    setContentDraft((previous) => ({ ...previous, [key]: value }));
    setContentNotice("");
  };
  const changeSettings = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => {
    setSettingsDraft((previous) => ({ ...previous, [key]: value }));
    setSettingsNotice("");
  };
  const changeSeo = <K extends keyof SeoDraft>(key: K, value: SeoDraft[K]) => {
    setSeoDraft((previous) => ({ ...previous, [key]: value }));
    setSeoNotice("");
  };
  const startNewContent = () => {
    setSelectedContentId(null);
    setContentDraft({ ...blankContent });
    setContentNotice("");
    setShowVersions(false);
    setEditorKey((value) => value + 1);
  };
  const makeContentPayload = (): AdminContentInput => ({
    contentType: contentDraft.contentType,
    title: contentDraft.title.trim(),
    slug: contentDraft.slug.trim().toLowerCase(),
    summary: contentDraft.summary.trim(),
    body: contentDraft.body,
    category: contentDraft.category.trim(),
    tags: contentDraft.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 20),
    imageUrl: contentDraft.imageUrl.trim() || null,
    videoUrl: contentDraft.videoUrl.trim() || null,
    imageAlt: contentDraft.imageAlt.trim() || null,
    seoTitle: contentDraft.seoTitle.trim() || null,
    metaDescription: contentDraft.metaDescription.trim() || null,
    canonicalUrl: contentDraft.canonicalUrl.trim() || null,
    ogImageUrl: contentDraft.ogImageUrl.trim() || null,
    noIndex: contentDraft.noIndex,
    status: contentDraft.status,
    scheduledAt: contentDraft.status === "scheduled" && contentDraft.scheduledAt ? new Date(contentDraft.scheduledAt).toISOString() : null,
  });
  const onContentSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setContentNotice("");
    const data = makeContentPayload();
    if (selectedContentId !== null) updateContent.mutate({ id: selectedContentId, data });
    else createContent.mutate({ data });
  };
  const uploadContentMedia = async (file: File, kind: "image" | "video") => {
    setContentNotice("");
    const allowedTypes = kind === "image"
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["video/mp4", "video/webm"];
    const maxBytes = kind === "image" ? 15 * 1024 * 1024 : 100 * 1024 * 1024;
    if (!allowedTypes.includes(file.type) || file.size < 1 || file.size > maxBytes) {
      setContentNotice(kind === "image"
        ? "Choose a JPEG, PNG or WebP image up to 15 MB."
        : "Choose an MP4 or WebM video up to 100 MB.");
      return;
    }
    setMediaBusy(true);
    try {
      const signed = await requestMediaUpload.mutateAsync({
        data: { name: file.name, size: file.size, contentType: file.type as AdminContentMediaUploadInput["contentType"] },
      });
      const uploadResponse = await fetch(signed.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        credentials: "include",
        body: file,
      });
      if (!uploadResponse.ok) throw new Error("The file upload did not finish.");
      const completed = await completeMediaUpload.mutateAsync({ assetId: signed.assetId });
      changeContent(kind === "image" ? "imageUrl" : "videoUrl", completed.mediaUrl);
      setContentNotice(`${kind === "image" ? "Image" : "Video"} uploaded. Save the content item to use it.`);
    } catch (error) {
      setContentNotice(adminErrorMessage(error, "The media upload failed. Check your connection and try again."));
    } finally {
      setMediaBusy(false);
    }
  };
  const onSettingsSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSettingsNotice("");
    const data: SiteSettingsUpdate = {
      ...settingsDraft,
      siteName: settingsDraft.siteName.trim(),
      description: settingsDraft.description.trim(),
      contactEmail: settingsDraft.contactEmail.trim(),
      customHeaderLinks: settingsDraft.customHeaderLinks,
      customFooterLinks: settingsDraft.customFooterLinks,
    };
    updateSettings.mutate({ data });
  };
  const onRedirectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRedirectNotice("");
    try {
      if (editingRedirectId !== null) {
        await updateRedirect.mutateAsync({ id: editingRedirectId, data: redirectDraft });
      } else {
        await createRedirect.mutateAsync({ data: redirectDraft });
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: getListAdminRedirectsQueryKey() }),
        cache.invalidateQueries({ queryKey: getListPublicRedirectsQueryKey() }),
      ]);
      setRedirectDraft({ sourcePath: "", destinationPath: "", statusCode: 301 });
      setEditingRedirectId(null);
      setRedirectNotice("Redirect rule saved. It will take effect on the next page visit.");
    } catch (error) {
      setRedirectNotice(errorMessage(error, "The redirect rule could not be saved."));
    }
  };
  const editRedirect = (item: AdminRedirect) => {
    setEditingRedirectId(item.id);
    setRedirectDraft({
      sourcePath: item.sourcePath,
      destinationPath: item.destinationPath,
      statusCode: item.statusCode,
    });
    setRedirectNotice("");
  };
  const removeRedirect = async (id: number) => {
    if (!window.confirm("Delete this redirect rule?")) return;
    try {
      await deleteRedirect.mutateAsync({ id });
      await Promise.all([
        cache.invalidateQueries({ queryKey: getListAdminRedirectsQueryKey() }),
        cache.invalidateQueries({ queryKey: getListPublicRedirectsQueryKey() }),
      ]);
      setRedirectNotice("Redirect rule deleted.");
      if (editingRedirectId === id) {
        setEditingRedirectId(null);
        setRedirectDraft({ sourcePath: "", destinationPath: "", statusCode: 301 });
      }
    } catch (error) {
      setRedirectNotice(errorMessage(error, "The redirect rule could not be deleted."));
    }
  };
  const onSeoSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSeoNotice("");
    const data: AdminSeoOverrideInput = {
      title: seoDraft.title.trim(),
      description: seoDraft.description.trim(),
      canonicalUrl: seoDraft.canonicalUrl.trim() || null,
      socialImageUrl: seoDraft.socialImageUrl.trim() || null,
      noIndex: seoDraft.noIndex,
      keywords: seoDraft.keywords.split(",").map((word) => word.trim()).filter(Boolean).slice(0, 20),
    };
    updateSeo.mutate({ path: encodeURIComponent(selectedPath), data });
  };
  const archiveSelected = () => {
    if (!activeItem) return;
    const confirmed = window.confirm(`Archive “${activeItem.title}”? This removes it from public content and cannot be undone here.`);
    if (confirmed) deleteContent.mutate({ id: activeItem.id });
  };
  const selectContent = (item: AdminContentItem) => {
    setSelectedContentId(item.id);
    setContentNotice("");
    setShowVersions(false);
  };
  const busyContent = createContent.isPending || updateContent.isPending || deleteContent.isPending;
  const seoItems = seoQuery.data?.items ?? [];
  const publishedContent = (seoContentQuery.data?.items ?? []).filter((item) => item.status === "published");
  const allSeoPaths = useMemo(() => {
    const dynamicPaths = publishedContent.map((item) => `/content/${item.slug}`);
    const paths = new Set([...publicPaths, ...seoItems.map((item) => item.path), ...dynamicPaths]);
    return [...paths].sort((a, b) => a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b));
  }, [seoItems, publishedContent]);
  const currentSeo = seoItems.find((item) => item.path === selectedPath);

  return (
    <div className="content-workspace">
      <div className="cw-topline">
        <div className="cw-topline-copy">
          <span className="cw-kicker">Private operations workspace</span>
          <p>Manage the public guide, site identity and search presentation. Changes are visible to visitors after saving.</p>
        </div>
        <aside><LockKeyhole size={14} aria-hidden="true" /> Owner access · No traveler credentials</aside>
      </div>

      <div className="cw-tabs" role="tablist" aria-label="Content workspace sections">
        <button type="button" role="tab" aria-selected={tab === "content"} data-testid="tab-content" onClick={() => setTab("content")}><FileText size={15} />Content</button>
        <button type="button" role="tab" aria-selected={tab === "settings"} data-testid="tab-website-settings" onClick={() => setTab("settings")}><Settings2 size={15} />Website settings</button>
        <button type="button" role="tab" aria-selected={tab === "seo"} data-testid="tab-seo" onClick={() => setTab("seo")}><Globe2 size={15} />SEO</button>
        <button type="button" role="tab" aria-selected={tab === "redirects"} data-testid="tab-redirects" onClick={() => setTab("redirects")}><Link2 size={15} />Redirects & links</button>
      </div>

      {tab === "content" && (
        <section className="cw-panel" role="tabpanel" aria-label="Editorial content">
          <div className="cw-toolbar">
            <div><h2>Editorial content</h2><p>Pages, stories, notices and media references in one place.</p></div>
            <div className="cw-toolbar-actions">
              <label className="cw-select-label">Type
                <select aria-label="Filter content type" data-testid="select-content-type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                  <option value="all">All types</option>{contentTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label className="cw-select-label">Status
                <select aria-label="Filter content status" data-testid="select-content-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="all">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option>
                </select>
              </label>
              <button type="button" className="cw-button cw-button--primary" data-testid="button-new-content" onClick={startNewContent}><Plus size={15} />New item</button>
            </div>
          </div>
          {contentQuery.isLoading ? <div className="cw-workbench"><div className="cw-card"><WorkspaceLoading rows={5} /></div><div className="cw-card"><WorkspaceLoading rows={6} /></div></div> : contentQuery.isError ? (
            <div className="cw-error" role="alert">{errorMessage(contentQuery.error, "Content could not be loaded.")} <button type="button" className="cw-button" onClick={() => void contentQuery.refetch()}>Try again</button></div>
          ) : (
            <div className="cw-workbench">
              <aside className="cw-list-panel" aria-label="Content items">
                <div className="cw-list-heading"><strong>{visibleItems.length} records</strong><span>Newest updated</span></div>
                <label className="cw-field cw-search-field" style={{ padding: "11px 12px", borderBottom: "1px solid #e8ece5" }}>
                  <span className="cw-inline"><Search size={13} /> Find by title or slug</span>
                  <input aria-label="Search content" data-testid="input-search-content" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search records" />
                </label>
                {visibleItems.length ? <div className="cw-content-list">
                  {visibleItems.map((item) => (
                    <button type="button" className={`cw-content-item${selectedContentId === item.id ? " is-selected" : ""}`} key={item.id} data-testid={`button-content-item-${item.id}`} onClick={() => selectContent(item)}>
                      <span className="cw-item-title">{item.title}</span>
                      <span className="cw-item-meta"><span>{item.contentType} · /{item.slug}</span><time>{displayDate(item.updatedAt)}</time></span>
                      <span className={`cw-badge cw-badge--${item.status}`}>{item.status}</span>
                    </button>
                  ))}
                </div> : <div className="cw-empty-mini">{search ? "No items match your search." : "No content records yet. Start with a new item."}</div>}
              </aside>

              <form className="cw-form-panel" key={editorKey} onSubmit={onContentSubmit}>
                <div className="cw-form-head">
                  <div>
                    <h3>{selectedContentId !== null ? "Edit content" : "Create content"}</h3>
                    <p>{selectedContentId !== null ? `Record ${selectedContentId} · ${activeItem?.createdBy ? "Managed editorial content" : "Changes create a new version"}` : "New records start as drafts unless scheduled or published."}</p>
                  </div>
                  {activeItem?.status === "published" && <a className="cw-button" href={`/content/${encodeURIComponent(activeItem.slug)}`} target="_blank" rel="noreferrer" data-testid={`link-preview-content-${activeItem.id}`}><ArrowUpRight size={14} />Preview published</a>}
                </div>
                <div className="cw-fields">
                  <Field label="Content type">
                    <select data-testid="select-editor-content-type" value={contentDraft.contentType} onChange={(event) => changeContent("contentType", event.target.value as ContentType)}>
                      {contentTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select data-testid="select-editor-status" value={contentDraft.status} onChange={(event) => changeContent("status", event.target.value as ContentStatus)}>
                      <option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option>
                    </select>
                  </Field>
                  <Field label="Title" wide><input required maxLength={180} data-testid="input-content-title" value={contentDraft.title} onChange={(event) => changeContent("title", event.target.value)} placeholder="A clear, visitor-facing title" /></Field>
                  <Field label="Slug" hint="Lowercase letters, numbers and hyphens. This becomes the public URL."><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={180} data-testid="input-content-slug" value={contentDraft.slug} onChange={(event) => changeContent("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-"))} placeholder="bangkok-river-guide" /></Field>
                  <Field label="Category"><input maxLength={100} data-testid="input-content-category" value={contentDraft.category} onChange={(event) => changeContent("category", event.target.value)} placeholder="Guide, service update, ... " /></Field>
                  <Field label="Summary" wide><textarea maxLength={320} data-testid="input-content-summary" value={contentDraft.summary} onChange={(event) => changeContent("summary", event.target.value)} placeholder="Short introduction used in listings." /></Field>
                  <Field label="Body" wide><textarea data-testid="input-content-body" value={contentDraft.body} onChange={(event) => changeContent("body", event.target.value)} placeholder="Write the complete editorial content." /></Field>
                  <Field label="Tags" wide hint="Separate with commas · up to 20 tags"><input data-testid="input-content-tags" value={contentDraft.tags} onChange={(event) => changeContent("tags", event.target.value)} placeholder="transit, neighborhood, practical" /></Field>
                  <p className="cw-divider"><Image size={13} />Image references</p>
                  <Field label="Upload image" hint="JPEG, PNG or WebP · maximum 15 MB">
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={mediaBusy} data-testid="input-content-image-file" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void uploadContentMedia(file, "image"); }} />
                  </Field>
                  <Field label="Image URL"><input type="text" maxLength={2000} data-testid="input-content-image-url" value={contentDraft.imageUrl} onChange={(event) => changeContent("imageUrl", event.target.value)} placeholder="https:// or uploaded media" /></Field>
                  <Field label="Image alt text"><input maxLength={200} data-testid="input-content-image-alt" value={contentDraft.imageAlt} onChange={(event) => changeContent("imageAlt", event.target.value)} placeholder="Describe the image for visitors" /></Field>
                  <Field label="Upload video" hint="MP4 or WebM · maximum 100 MB">
                    <input type="file" accept="video/mp4,video/webm" disabled={mediaBusy} data-testid="input-content-video-file" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void uploadContentMedia(file, "video"); }} />
                  </Field>
                  <Field label="Video URL"><input type="text" maxLength={2000} data-testid="input-content-video-url" value={contentDraft.videoUrl} onChange={(event) => changeContent("videoUrl", event.target.value)} placeholder="https:// or uploaded media" /></Field>
                  {mediaBusy && <p className="cw-feedback" role="status">Uploading and verifying media…</p>}
                  {contentDraft.imageUrl && <div className="cw-media-preview"><img src={contentDraft.imageUrl.replace("/api/content-media/", "/api/admin/content/media/")} alt={contentDraft.imageAlt || "Content preview"} loading="lazy" /></div>}
                  {contentDraft.videoUrl && <div className="cw-media-preview"><video src={contentDraft.videoUrl.replace("/api/content-media/", "/api/admin/content/media/")} controls preload="metadata" aria-label="Content video preview" /></div>}
                  <p className="cw-divider"><Sparkles size={13} />Search metadata</p>
                  <Field label="SEO title"><input maxLength={70} data-testid="input-content-seo-title" value={contentDraft.seoTitle} onChange={(event) => changeContent("seoTitle", event.target.value)} placeholder="Search result title" /></Field>
                  <Field label="Meta description"><input maxLength={160} data-testid="input-content-meta-description" value={contentDraft.metaDescription} onChange={(event) => changeContent("metaDescription", event.target.value)} placeholder="Search result description" /></Field>
                  <Field label="Canonical URL"><input type="url" maxLength={2000} data-testid="input-content-canonical" value={contentDraft.canonicalUrl} onChange={(event) => changeContent("canonicalUrl", event.target.value)} placeholder="https://" /></Field>
                  <Field label="Social image URL"><input type="url" maxLength={2000} data-testid="input-content-og-image" value={contentDraft.ogImageUrl} onChange={(event) => changeContent("ogImageUrl", event.target.value)} placeholder="https://" /></Field>
                  <Field label="Schedule date" hint="Required when status is scheduled.">
                    <input type="datetime-local" data-testid="input-content-schedule" required={contentDraft.status === "scheduled"} value={contentDraft.scheduledAt} onChange={(event) => changeContent("scheduledAt", event.target.value)} />
                  </Field>
                  <label className="cw-check"><input type="checkbox" data-testid="check-content-noindex" checked={contentDraft.noIndex} onChange={(event) => changeContent("noIndex", event.target.checked)} />Exclude from search indexing</label>
                </div>
                <div className="cw-form-footer">
                  <div>
                    {selectedContentId !== null && <>
                      <button type="button" className="cw-button" data-testid="button-content-versions" onClick={() => setShowVersions((value) => !value)}><FileClock size={14} />{showVersions ? "Hide versions" : "Versions"}</button>
                      <button type="button" className="cw-button cw-button--danger" disabled={deleteContent.isPending} data-testid="button-archive-content" onClick={archiveSelected}><Archive size={14} />Archive</button>
                    </>}
                  </div>
                  <button type="submit" className="cw-button cw-button--primary" disabled={busyContent} data-testid="button-save-content"><Save size={14} />{busyContent ? "Saving…" : selectedContentId !== null ? "Save changes" : "Create item"}</button>
                </div>
                {contentNotice && <p className="cw-feedback" role="status"><Check size={13} /> {contentNotice}</p>}
                {(createContent.isError || updateContent.isError || deleteContent.isError) && <p className="cw-error" role="alert">{errorMessage(createContent.error ?? updateContent.error ?? deleteContent.error, "The content change could not be saved.")}</p>}
                {showVersions && selectedContentId !== null && (
                  <section className="cw-version-list" aria-label="Content version history">
                    <h4 className="cw-kicker">Version history</h4>
                    {versionsQuery.isLoading ? <WorkspaceLoading rows={3} /> : versionsQuery.isError ? <p className="cw-error" role="alert">{errorMessage(versionsQuery.error, "Version history is unavailable.")}</p> : (versionsQuery.data?.versions ?? []).length ? (versionsQuery.data?.versions ?? []).map((version: AdminContentVersion) => (
                      <article className="cw-version" key={version.id} data-testid={`version-record-${version.id}`}>
                        <strong>{typeof version.snapshot.title === "string" ? version.snapshot.title : "Untitled revision"}</strong>
                        <small>{displayDate(version.createdAt)} · Edited by {version.editedBy}</small>
                        {typeof version.snapshot.status === "string" && <p>Status: {version.snapshot.status}</p>}
                      </article>
                    )) : <div className="cw-empty-mini">No saved versions are available for this record.</div>}
                  </section>
                )}
              </form>
            </div>
          )}
        </section>
      )}

      {tab === "settings" && (
        <section className="cw-panel" role="tabpanel" aria-label="Website settings">
          <div className="cw-toolbar"><div><h2>Website settings</h2><p>Public identity, regional defaults and operating mode.</p></div></div>
          {settingsQuery.isLoading ? <div className="cw-card"><WorkspaceLoading rows={7} /></div> : settingsQuery.isError ? (
            <div className="cw-error" role="alert">{errorMessage(settingsQuery.error, "Website settings could not be loaded.")} <button type="button" className="cw-button" onClick={() => void settingsQuery.refetch()}>Try again</button></div>
          ) : (
            <form className="cw-settings-layout" onSubmit={onSettingsSubmit}>
              <div className="cw-card">
                <div className="cw-card-head"><h3>Site identity & defaults</h3><p>Keep names, regional formatting and brand colors consistent across public pages.</p></div>
                <div className="cw-fields">
                  <Field label="Site name"><input required maxLength={100} data-testid="input-setting-site-name" value={settingsDraft.siteName} onChange={(event) => changeSettings("siteName", event.target.value)} /></Field>
                  <Field label="Contact email"><input type="email" maxLength={254} data-testid="input-setting-contact-email" value={settingsDraft.contactEmail} onChange={(event) => changeSettings("contactEmail", event.target.value)} /></Field>
                  <Field label="Site description" wide><textarea maxLength={320} data-testid="input-setting-description" value={settingsDraft.description} onChange={(event) => changeSettings("description", event.target.value)} /></Field>
                  <Field label="Logo URL"><input type="url" maxLength={2000} data-testid="input-setting-logo-url" value={settingsDraft.logoUrl} onChange={(event) => changeSettings("logoUrl", event.target.value)} placeholder="https://" /></Field>
                  <Field label="Favicon URL"><input type="url" maxLength={2000} data-testid="input-setting-favicon-url" value={settingsDraft.faviconUrl} onChange={(event) => changeSettings("faviconUrl", event.target.value)} placeholder="https://" /></Field>
                  <Field label="Primary color"><span className="cw-color-input"><input type="color" aria-label="Choose primary color" value={/^#[0-9a-f]{6}$/i.test(settingsDraft.primaryColor) ? settingsDraft.primaryColor : "#28574f"} onChange={(event) => changeSettings("primaryColor", event.target.value)} /><input required pattern="#[0-9A-Fa-f]{6}" data-testid="input-setting-primary-color" value={settingsDraft.primaryColor} onChange={(event) => changeSettings("primaryColor", event.target.value)} /></span></Field>
                  <Field label="Secondary color"><span className="cw-color-input"><input type="color" aria-label="Choose secondary color" value={/^#[0-9a-f]{6}$/i.test(settingsDraft.secondaryColor) ? settingsDraft.secondaryColor : "#b96548"} onChange={(event) => changeSettings("secondaryColor", event.target.value)} /><input required pattern="#[0-9A-Fa-f]{6}" data-testid="input-setting-secondary-color" value={settingsDraft.secondaryColor} onChange={(event) => changeSettings("secondaryColor", event.target.value)} /></span></Field>
                  <Field label="Theme mode"><select data-testid="select-setting-theme-mode" value={settingsDraft.themeMode} onChange={(event) => changeSettings("themeMode", event.target.value as SettingsDraft["themeMode"])}><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></Field>
                  <Field label="Font family"><select data-testid="select-setting-font-family" value={settingsDraft.fontFamily} onChange={(event) => changeSettings("fontFamily", event.target.value as SettingsDraft["fontFamily"])}><option value="plus-jakarta-sans">Plus Jakarta Sans</option><option value="system">System default</option></select></Field>
                  <Field label="Language"><input maxLength={16} data-testid="input-setting-language" value={settingsDraft.language} onChange={(event) => changeSettings("language", event.target.value)} /></Field>
                  <Field label="Timezone"><input maxLength={80} data-testid="input-setting-timezone" value={settingsDraft.timezone} onChange={(event) => changeSettings("timezone", event.target.value)} /></Field>
                  <Field label="Transit fare currency" hint="Bangkok fare formulas remain in Thai baht."><input required pattern="THB" maxLength={3} data-testid="input-setting-currency" value="THB" readOnly /></Field>
                  <p className="cw-divider">Custom navigation and footer</p>
                  <Field label="Header links" wide hint="One per line: Label | /path · up to 8 links">
                    <textarea data-testid="textarea-setting-header-links" value={formatNavigationLinks(settingsDraft.customHeaderLinks)} onChange={(event) => changeSettings("customHeaderLinks", parseNavigationLinks(event.target.value, 8))} placeholder={"Visitor guide | /guide/places\nExternal resource | https://example.com"} />
                  </Field>
                  <Field label="Footer links" wide hint="One per line: Label | /path · up to 12 links">
                    <textarea data-testid="textarea-setting-footer-links" value={formatNavigationLinks(settingsDraft.customFooterLinks)} onChange={(event) => changeSettings("customFooterLinks", parseNavigationLinks(event.target.value, 12))} placeholder={"About | /about\nPrivacy | /privacy-policy"} />
                  </Field>
                  <p className="cw-divider">Social profiles</p>
                  <div className="cw-social-grid">
                    {(["instagram", "facebook", "youtube", "x"] as const).map((network) => <Field key={network} label={network === "x" ? "X" : network[0].toUpperCase() + network.slice(1)}><input type="url" maxLength={2000} data-testid={`input-setting-social-${network}`} value={settingsDraft.socialLinks[network]} onChange={(event) => changeSettings("socialLinks", { ...settingsDraft.socialLinks, [network]: event.target.value })} placeholder="https://" /></Field>)}
                  </div>
                  <div className="cw-maintenance cw-field--wide">
                    <span><strong>Maintenance mode</strong><small>Pause public access while operational work is in progress.</small></span>
                    <label className="cw-check"><input type="checkbox" data-testid="check-setting-maintenance-mode" checked={settingsDraft.maintenanceMode} onChange={(event) => changeSettings("maintenanceMode", event.target.checked)} />{settingsDraft.maintenanceMode ? "On" : "Off"}</label>
                  </div>
                </div>
                <div className="cw-form-footer">
                  <span className="cw-preview-caption"><ShieldCheck size={14} />No credentials or account access settings are managed here.</span>
                  <button type="submit" className="cw-button cw-button--primary" disabled={updateSettings.isPending} data-testid="button-save-settings"><Save size={14} />{updateSettings.isPending ? "Saving…" : "Save settings"}</button>
                </div>
                {settingsNotice && <p className="cw-feedback" role="status"><Check size={13} /> {settingsNotice}</p>}
                {updateSettings.isError && <p className="cw-error" role="alert">{errorMessage(updateSettings.error, "Website settings could not be saved.")}</p>}
              </div>
              <aside className="cw-card cw-preview-card">
                <div className="cw-card-head"><h3>Identity preview</h3><p>Approximate public masthead colors.</p></div>
                <div className="cw-brand-preview" style={{ "--preview-primary": settingsDraft.primaryColor } as CSSProperties}>
                  {settingsDraft.logoUrl && <img src={settingsDraft.logoUrl} alt="" />}
                  <span><strong>{settingsDraft.siteName || "Bangkok Transit Guide"}</strong><span>{settingsDraft.description || "Plan Bangkok journeys and explore practical city guides."}</span></span>
                </div>
                <div className="cw-preview-caption"><span style={{ width: 13, height: 13, background: settingsDraft.secondaryColor, borderRadius: "50%" }} /> Secondary accent color</div>
                <div className="cw-preview-caption"><Clock3 size={14} /> Defaults use {settingsDraft.timezone || "a selected timezone"} · {settingsDraft.currency || "currency"}</div>
                {settingsDraft.faviconUrl && <div className="cw-preview-caption"><img src={settingsDraft.faviconUrl} alt="" width="14" height="14" /> Favicon URL set</div>}
              </aside>
            </form>
          )}
        </section>
      )}

      {tab === "seo" && (
        <section className="cw-panel" role="tabpanel" aria-label="SEO overrides">
          <div className="cw-toolbar">
            <div><h2>Search appearance</h2><p>Set titles, descriptions and sharing metadata for public routes.</p></div>
            <span className="cw-badge">
              {seoQuery.isLoading ? "Loading overrides…" : seoQuery.isError ? "Overrides unavailable" : `${seoItems.length} saved overrides`}
            </span>
          </div>
          {seoQuery.isLoading ? <div className="cw-card"><WorkspaceLoading rows={6} /></div> : seoQuery.isError ? (
            <div className="cw-error" role="alert">{errorMessage(seoQuery.error, "SEO metadata could not be loaded.")} <button type="button" className="cw-button" onClick={() => void seoQuery.refetch()}>Try again</button></div>
          ) : (
            <div className="cw-seo-layout">
              <nav className="cw-seo-list" aria-label="Public page paths">
                <div className="cw-list-heading"><strong>Public paths</strong><span>{allSeoPaths.length} routes</span></div>
                {allSeoPaths.map((path) => {
                  const override = seoItems.find((item) => item.path === path);
                  return <button type="button" key={path} data-testid={`button-seo-path-${path.replace(/[^a-z0-9]+/gi, "-") || "home"}`} className={`cw-seo-path${path === selectedPath ? " is-selected" : ""}`} onClick={() => { setSelectedPath(path); setSeoNotice(""); }}>
                    <code>{path}</code><span>{override ? "Custom metadata saved" : "Using site defaults"}</span>
                  </button>;
                })}
              </nav>
              <form className="cw-card" onSubmit={onSeoSubmit}>
                <div className="cw-form-head">
                  <div><h3>Metadata for <code>{selectedPath}</code></h3><p>{currentSeo ? "This path has a saved custom override." : "Set the path's first custom override."}</p></div>
                  {currentSeo && <span className="cw-badge cw-badge--published">Saved</span>}
                </div>
                <div className="cw-seo-score" aria-label={`On-page metadata completeness score: ${scoreSeoDraft(seoDraft)} out of 100`}>
                  <div><strong>On-page completeness</strong><span>{scoreSeoDraft(seoDraft)}/100</span></div>
                  <progress max={100} value={scoreSeoDraft(seoDraft)} />
                  <small>Checklist score only—not a Google ranking prediction.</small>
                </div>
                <div className="cw-fields">
                  <Field label="Page title" wide><input required maxLength={70} data-testid="input-seo-title" value={seoDraft.title} onChange={(event) => changeSeo("title", event.target.value)} placeholder="Up to 70 characters" /><span className="cw-char">{seoDraft.title.length}/70</span></Field>
                  <Field label="Description" wide><textarea required maxLength={160} data-testid="input-seo-description" value={seoDraft.description} onChange={(event) => changeSeo("description", event.target.value)} placeholder="A concise description for search and social previews." /><span className="cw-char">{seoDraft.description.length}/160</span></Field>
                  <Field label="Canonical URL" wide><input type="url" maxLength={2000} data-testid="input-seo-canonical" value={seoDraft.canonicalUrl} onChange={(event) => changeSeo("canonicalUrl", event.target.value)} placeholder="Leave blank to use the route URL" /></Field>
                  <Field label="Social image URL" wide><input type="url" maxLength={2000} data-testid="input-seo-social-image" value={seoDraft.socialImageUrl} onChange={(event) => changeSeo("socialImageUrl", event.target.value)} placeholder="https://" /></Field>
                  <Field label="Keywords" wide hint="Comma-separated · up to 20"><input data-testid="input-seo-keywords" value={seoDraft.keywords} onChange={(event) => changeSeo("keywords", event.target.value)} placeholder="Bangkok, transit, travel guide" /></Field>
                  <label className="cw-check"><input type="checkbox" data-testid="check-seo-noindex" checked={seoDraft.noIndex} onChange={(event) => changeSeo("noIndex", event.target.checked)} />Tell search engines not to index this page</label>
                  <div className="cw-seo-preview cw-field--wide" aria-label="Search result preview">
                    <small>{selectedPath === "/" ? "bangkoktransitguide.com" : `bangkoktransitguide.com${selectedPath}`}</small>
                    <strong>{seoDraft.title || "No title entered yet"}</strong>
                    <p>{seoDraft.description || "No description entered yet."}</p>
                  </div>
                </div>
                <div className="cw-form-footer">
                  <span className="cw-preview-caption"><SlidersHorizontal size={14} />{seoDraft.noIndex ? "Indexing is disabled for this path." : "Search engines may index this path."}</span>
                  <button type="submit" className="cw-button cw-button--primary" disabled={updateSeo.isPending} data-testid="button-save-seo"><Save size={14} />{updateSeo.isPending ? "Saving…" : "Save metadata"}</button>
                </div>
                {seoNotice && <p className="cw-feedback" role="status"><Check size={13} /> {seoNotice}</p>}
                {updateSeo.isError && <p className="cw-error" role="alert">{errorMessage(updateSeo.error, "SEO metadata could not be saved.")}</p>}
                {!allSeoPaths.length && <div className="cw-empty"><AlertCircle size={20} /><strong>No public routes found</strong><p>SEO override data is unavailable until public paths are configured.</p></div>}
              </form>
            </div>
          )}
        </section>
      )}

      {tab === "redirects" && (
        <section className="cw-panel" role="tabpanel" aria-label="Redirects and link audit">
          <div className="cw-toolbar">
            <div><h2>Redirects & link health</h2><p>Manage browser-side redirect rules and check internal links in published CMS pages.</p></div>
            <span className="cw-badge">Client-side redirects</span>
          </div>
          <div className="cw-workbench">
            <form className="cw-card" onSubmit={onRedirectSubmit}>
              <div className="cw-card-head"><h3>{editingRedirectId ? "Edit redirect" : "Add redirect"}</h3><p>Use local paths such as /old-page. Rules are applied by the website after it loads.</p></div>
              <div className="cw-fields">
                <Field label="Source path"><input required maxLength={240} data-testid="input-redirect-source" value={redirectDraft.sourcePath} onChange={(event) => setRedirectDraft((current) => ({ ...current, sourcePath: event.target.value }))} placeholder="/old-page" /></Field>
                <Field label="Destination path or URL"><input required maxLength={240} data-testid="input-redirect-destination" value={redirectDraft.destinationPath} onChange={(event) => setRedirectDraft((current) => ({ ...current, destinationPath: event.target.value }))} placeholder="/new-page or https://example.com" /></Field>
                <Field label="Rule type"><select data-testid="select-redirect-status" value={redirectDraft.statusCode} onChange={(event) => setRedirectDraft((current) => ({ ...current, statusCode: Number(event.target.value) as 301 | 302 }))}><option value={301}>301 · permanent</option><option value={302}>302 · temporary</option></select></Field>
              </div>
              <div className="cw-form-footer">
                <span className="cw-preview-caption"><AlertCircle size={14} />These are client-side redirects, not HTTP 301/302 responses.</span>
                <div className="cw-toolbar-actions">
                  {editingRedirectId !== null && <button type="button" className="cw-button" onClick={() => { setEditingRedirectId(null); setRedirectDraft({ sourcePath: "", destinationPath: "", statusCode: 301 }); }}>Cancel</button>}
                  <button type="submit" className="cw-button cw-button--primary" disabled={createRedirect.isPending || updateRedirect.isPending} data-testid="button-save-redirect"><Save size={14} />Save redirect</button>
                </div>
              </div>
              {redirectNotice && <p className="cw-feedback" role="status">{redirectNotice}</p>}
            </form>
            <section className="cw-card" aria-label="Saved redirect rules">
                <div className="cw-card-head">
                  <h3>Saved rules</h3>
                  <p>{redirectsQuery.isLoading ? "Loading rules…" : redirectsQuery.isError ? "Rules unavailable" : `${redirectsQuery.data?.items.length ?? 0} rules`}</p>
                </div>
              {redirectsQuery.isLoading ? <WorkspaceLoading rows={4} /> : redirectsQuery.isError ? (
                <div className="cw-error" role="alert">{errorMessage(redirectsQuery.error, "Redirects could not be loaded.")}<button type="button" className="cw-button" onClick={() => void redirectsQuery.refetch()}>Try again</button></div>
              ) : redirectsQuery.data?.items.length ? (
                <div className="cw-redirect-list">
                  {redirectsQuery.data.items.map((item) => (
                    <article className="cw-redirect-row" key={item.id}>
                      <div><code>{item.sourcePath}</code><span aria-hidden="true"> → </span><code>{item.destinationPath}</code><small>{item.statusCode} · updated {displayDate(item.updatedAt)}</small></div>
                      <div className="cw-toolbar-actions">
                        <button type="button" className="cw-button" aria-label={`Edit redirect from ${item.sourcePath}`} onClick={() => editRedirect(item)}><Pencil size={14} />Edit</button>
                        <button type="button" className="cw-button cw-button--danger" aria-label={`Delete redirect from ${item.sourcePath}`} disabled={deleteRedirect.isPending} onClick={() => void removeRedirect(item.id)}><Trash2 size={14} />Delete</button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <div className="cw-empty-mini">No redirect rules have been added.</div>}
            </section>
          </div>
          <section className="cw-card cw-link-audit" aria-label="CMS internal link audit">
            <div className="cw-card-head">
              <div><h3>Published CMS link audit</h3><p>Checks internal links against known guide routes, CMS pages and redirect rules. External sites are not fetched.</p></div>
              <button type="button" className="cw-button cw-button--primary" onClick={() => void linkAuditQuery.refetch()} disabled={linkAuditQuery.isFetching}><Link2 size={14} />{linkAuditQuery.isFetching ? "Checking…" : "Run check"}</button>
            </div>
            {linkAuditQuery.isError && <p className="cw-error" role="alert">{errorMessage(linkAuditQuery.error, "Link audit could not be completed.")}</p>}
            {linkAuditQuery.data && (
              <>
                <div className="cw-list-heading"><strong>{linkAuditQuery.data.brokenLinks} broken</strong><span>{linkAuditQuery.data.totalLinks} internal links checked · {displayDate(linkAuditQuery.data.checkedAt)}</span></div>
                {linkAuditQuery.data.items.length ? (
                  <div className="cw-redirect-list">
                    {linkAuditQuery.data.items.map((item, index) => (
                      <article className="cw-redirect-row" key={`${item.sourcePath}-${item.targetPath}-${index}`}>
                        <div><strong>{item.sourceTitle}</strong><small>{item.sourcePath} → {item.targetPath}</small></div>
                        <span className={`cw-badge${item.status === "broken" ? " cw-badge--danger" : item.status === "redirect" ? " cw-badge--warning" : " cw-badge--published"}`}>{item.status}</span>
                      </article>
                    ))}
                  </div>
                ) : <div className="cw-empty-mini">No internal CMS links found to check.</div>}
              </>
            )}
          </section>
        </section>
      )}
    </div>
  );
}
