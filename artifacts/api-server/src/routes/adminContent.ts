import { and, asc, desc, eq, isNull, lte, ne } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  CreateAdminContentBody,
  CreateAdminContentResponse,
  GetAdminContentLinkAuditResponse,
  GetAdminSiteSettingsResponse,
  GetPublicSeoOverrideResponse,
  GetPublicSiteSettingsResponse,
  GetPublishedContentResponse,
  ListAdminContentResponse,
  ListAdminContentVersionsResponse,
  ListAdminSeoOverridesResponse,
  ListPublicAnnouncementsResponse,
  UpdateAdminContentResponse,
  UpdateAdminSeoOverrideBody,
  UpdateAdminSeoOverrideResponse,
  UpdateAdminSiteSettingsBody,
  UpdateAdminSiteSettingsResponse,
  UpdateAdminContentBody,
} from "@workspace/api-zod";
import {
  db,
  siteContentItemsTable,
  siteContentVersionsTable,
  siteSeoOverridesTable,
  siteRedirectsTable,
  siteSettingsTable,
} from "@workspace/db";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();
const PUBLIC_SITE_ORIGIN = "https://bangkoktransitguide.com";
const LEGACY_REPLIT_HOST = "bangkoktransitguide.replit.app";
type SiteNavigationLink = { label: string; href: string };

const defaultSettings = {
  siteName: "Bangkok Transit Guide",
  description: "Plan Bangkok journeys and explore practical city guides.",
  contactEmail: "bangkoktransitguide06@gmail.com",
  logoUrl: "/bangkok-transit-guide-logo.png",
  faviconUrl: "/favicon.png",
  primaryColor: "#153a64",
  secondaryColor: "#1aa276",
  themeMode: "system" as const,
  fontFamily: "plus-jakarta-sans" as const,
  language: "en-GB",
  timezone: "Asia/Bangkok",
  currency: "THB",
  socialLinks: { instagram: "", facebook: "", youtube: "", x: "" },
  customHeaderLinks: [] as SiteNavigationLink[],
  customFooterLinks: [] as SiteNavigationLink[],
  maintenanceMode: false,
};

const allowedContentTypes = new Set(["page", "blog", "announcement", "faq", "banner", "media"]);
const allowedStatuses = new Set(["draft", "published", "scheduled"]);

function canonicalPublicUrl(value: string | null | undefined): string | null | undefined {
  if (!value) return value;
  try {
    const url = new URL(value);
    if (url.hostname.toLowerCase() !== LEGACY_REPLIT_HOST) return value;
    url.protocol = "https:";
    url.hostname = "bangkoktransitguide.com";
    url.port = "";
    return url.toString();
  } catch {
    return value;
  }
}

function canonicalizeSettings(settings: typeof defaultSettings): typeof defaultSettings {
  const canonicalizeLinks = (links: SiteNavigationLink[]) =>
    links.map((link) => ({ ...link, href: canonicalPublicUrl(link.href) ?? link.href }));
  return {
    ...settings,
    logoUrl: canonicalPublicUrl(settings.logoUrl) ?? settings.logoUrl,
    faviconUrl: canonicalPublicUrl(settings.faviconUrl) ?? settings.faviconUrl,
    socialLinks: {
      instagram: canonicalPublicUrl(settings.socialLinks.instagram) ?? settings.socialLinks.instagram,
      facebook: canonicalPublicUrl(settings.socialLinks.facebook) ?? settings.socialLinks.facebook,
      youtube: canonicalPublicUrl(settings.socialLinks.youtube) ?? settings.socialLinks.youtube,
      x: canonicalPublicUrl(settings.socialLinks.x) ?? settings.socialLinks.x,
    },
    customHeaderLinks: canonicalizeLinks(settings.customHeaderLinks),
    customFooterLinks: canonicalizeLinks(settings.customFooterLinks),
  };
}

const seoPaths = new Set([
  "/", "/about", "/privacy-policy", "/terms-of-use", "/photo-credits", "/feedback",
  "/guide/hotels", "/guide/restaurants", "/guide/metro", "/guide/metro/info",
  "/guide/markets", "/guide/attractions", "/guide", "/plan-a-trip",
]);

function requireSameOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function contentResponse(item: typeof siteContentItemsTable.$inferSelect) {
  return {
    ...item,
    canonicalUrl: canonicalPublicUrl(item.canonicalUrl),
    ogImageUrl: canonicalPublicUrl(item.ogImageUrl),
    noIndex: item.noIndex === "true",
    scheduledAt: item.scheduledAt?.toISOString() ?? null,
    publishedAt: item.publishedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function publicContentResponse(item: typeof siteContentItemsTable.$inferSelect) {
  return {
    contentType: item.contentType,
    title: item.title,
    slug: item.slug,
    summary: item.summary,
    body: item.body,
    category: item.category,
    imageUrl: item.imageUrl,
    videoUrl: item.videoUrl,
    imageAlt: item.imageAlt,
    seoTitle: item.seoTitle,
    metaDescription: item.metaDescription,
    canonicalUrl: canonicalPublicUrl(item.canonicalUrl),
    ogImageUrl: canonicalPublicUrl(item.ogImageUrl),
    noIndex: item.noIndex === "true",
    publishedAt: item.publishedAt?.toISOString() ?? item.scheduledAt?.toISOString() ?? null,
  };
}

function isSafeExternalUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value, PUBLIC_SITE_ORIGIN);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeNavigationHref(value: string): boolean {
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    "\"": "&quot;",
  })[character] ?? character);
}

function snapshot(item: typeof siteContentItemsTable.$inferSelect): Record<string, unknown> {
  const safe = contentResponse(item);
  return safe as unknown as Record<string, unknown>;
}

async function publishDueItems(): Promise<void> {
  const now = new Date();
  await db.update(siteContentItemsTable)
    .set({ status: "published", publishedAt: now, updatedAt: now })
    .where(and(
      eq(siteContentItemsTable.status, "scheduled"),
      lte(siteContentItemsTable.scheduledAt, now),
      isNull(siteContentItemsTable.deletedAt),
    ));
}

async function readSettings(): Promise<typeof defaultSettings> {
  const [row] = await db.select({ value: siteSettingsTable.value })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.key, "public"))
    .limit(1);
  const candidate = row?.value ?? {};
  return canonicalizeSettings({
    ...defaultSettings,
    ...candidate,
    socialLinks: { ...defaultSettings.socialLinks, ...(candidate.socialLinks as object ?? {}) },
    customHeaderLinks: Array.isArray(candidate.customHeaderLinks) ? candidate.customHeaderLinks : [],
    customFooterLinks: Array.isArray(candidate.customFooterLinks) ? candidate.customFooterLinks : [],
  } as typeof defaultSettings);
}

router.get("/admin/content", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const type = typeof req.query.type === "string" ? req.query.type : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if ((type && !allowedContentTypes.has(type)) || (status && !allowedStatuses.has(status))) {
    res.status(400).json({ error: "Choose a valid content type and status." });
    return;
  }
  try {
    await publishDueItems();
    const conditions = [
      isNull(siteContentItemsTable.deletedAt),
      ne(siteContentItemsTable.category, "area-guide"),
    ];
    if (type) conditions.push(eq(siteContentItemsTable.contentType, type));
    if (status) conditions.push(eq(siteContentItemsTable.status, status));
    const items = await db.select().from(siteContentItemsTable)
      .where(and(...conditions))
      .orderBy(desc(siteContentItemsTable.updatedAt), asc(siteContentItemsTable.id))
      .limit(500);
    res.json(ListAdminContentResponse.parse({ items: items.map(contentResponse) }));
  } catch (error) {
    req.log.error({ err: error }, "Admin content list failed");
    res.status(503).json({ error: "Managed content is temporarily unavailable." });
  }
});

router.post("/admin/content", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = CreateAdminContentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;
  if (input.category === "area-guide" || input.slug.startsWith("area-guide-")) {
    res.status(400).json({ error: "Use the Area Guides workspace to manage neighborhood content." });
    return;
  }
  if (!isSafeExternalUrl(input.imageUrl) || !isSafeExternalUrl(input.videoUrl) || !isSafeExternalUrl(input.canonicalUrl) || !isSafeExternalUrl(input.ogImageUrl)) {
    res.status(400).json({ error: "Media and metadata URLs must use HTTP or HTTPS." });
    return;
  }
  const userId = requireUserId(req);
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  if (input.status === "scheduled" && (!scheduledAt || scheduledAt <= new Date())) {
    res.status(400).json({ error: "Choose a future publish date and time." });
    return;
  }
  if (input.status !== "scheduled" && scheduledAt) {
    res.status(400).json({ error: "A publish date is only valid for scheduled content." });
    return;
  }
  try {
    const [created] = await db.insert(siteContentItemsTable).values({
      ...input,
      tags: input.tags ?? [],
      summary: input.summary ?? "",
      body: input.body ?? "",
      category: input.category ?? "",
      imageUrl: input.imageUrl ?? null,
      videoUrl: input.videoUrl ?? null,
      imageAlt: input.imageAlt ?? null,
      seoTitle: input.seoTitle ?? null,
      metaDescription: input.metaDescription ?? null,
      canonicalUrl: input.canonicalUrl ?? null,
      ogImageUrl: input.ogImageUrl ?? null,
      noIndex: input.noIndex ? "true" : "false",
      scheduledAt,
      publishedAt: input.status === "published" ? new Date() : null,
      createdBy: userId,
      updatedBy: userId,
    }).returning();
    await db.insert(siteContentVersionsTable).values({ itemId: created.id, snapshot: snapshot(created), editedBy: userId });
    await writeAdminAuditEvent(userId, "content.create", `Content item ${created.id}`);
    res.status(201).json(CreateAdminContentResponse.parse(contentResponse(created)));
  } catch (error) {
    req.log.error({ err: error }, "Admin content creation failed");
    res.status(409).json({ error: "This content could not be created. Check that its slug is unique." });
  }
});

router.patch("/admin/content/:id", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const parsed = UpdateAdminContentBody.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
    res.status(400).json({ error: parsed.success ? "Invalid content identifier." : parsed.error.message });
    return;
  }
  const input = parsed.data;
  if (input.category === "area-guide" || input.slug.startsWith("area-guide-")) {
    res.status(400).json({ error: "Use the Area Guides workspace to manage neighborhood content." });
    return;
  }
  if (!isSafeExternalUrl(input.imageUrl) || !isSafeExternalUrl(input.videoUrl) || !isSafeExternalUrl(input.canonicalUrl) || !isSafeExternalUrl(input.ogImageUrl)) {
    res.status(400).json({ error: "Media and metadata URLs must use HTTP or HTTPS." });
    return;
  }
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  if (input.status === "scheduled" && (!scheduledAt || scheduledAt <= new Date())) {
    res.status(400).json({ error: "Choose a future publish date and time." });
    return;
  }
  if (input.status !== "scheduled" && scheduledAt) {
    res.status(400).json({ error: "A publish date is only valid for scheduled content." });
    return;
  }
  try {
    const [current] = await db.select().from(siteContentItemsTable)
      .where(and(eq(siteContentItemsTable.id, id), isNull(siteContentItemsTable.deletedAt))).limit(1);
    if (!current) {
      res.status(404).json({ error: "Content item not found." });
      return;
    }
    if (current.category === "area-guide" || current.slug.startsWith("area-guide-")) {
      res.status(409).json({ error: "Use the Area Guides workspace to manage neighborhood content." });
      return;
    }
    const userId = requireUserId(req);
    await db.insert(siteContentVersionsTable).values({ itemId: current.id, snapshot: snapshot(current), editedBy: userId });
    const [updated] = await db.update(siteContentItemsTable)
      .set({
        ...input,
        tags: input.tags ?? [],
        summary: input.summary ?? "",
        body: input.body ?? "",
        category: input.category ?? "",
        imageUrl: input.imageUrl ?? null,
        videoUrl: input.videoUrl ?? null,
        imageAlt: input.imageAlt ?? null,
        seoTitle: input.seoTitle ?? null,
        metaDescription: input.metaDescription ?? null,
        canonicalUrl: input.canonicalUrl ?? null,
        ogImageUrl: input.ogImageUrl ?? null,
        noIndex: input.noIndex ? "true" : "false",
        scheduledAt,
        publishedAt: input.status === "published"
          ? current.status === "published" && current.publishedAt ? current.publishedAt : new Date()
          : null,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(siteContentItemsTable.id, id))
      .returning();
    await writeAdminAuditEvent(userId, "content.update", `Content item ${id}`);
    res.json(UpdateAdminContentResponse.parse(contentResponse(updated)));
  } catch (error) {
    req.log.error({ err: error }, "Admin content update failed");
    res.status(409).json({ error: "The content could not be saved. Check that its slug is unique." });
  }
});

router.delete("/admin/content/:id", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: "Invalid content identifier." });
    return;
  }
  try {
    const [current] = await db.select({ category: siteContentItemsTable.category, slug: siteContentItemsTable.slug })
      .from(siteContentItemsTable)
      .where(and(eq(siteContentItemsTable.id, id), isNull(siteContentItemsTable.deletedAt)))
      .limit(1);
    if (current?.category === "area-guide" || current?.slug.startsWith("area-guide-")) {
      res.status(409).json({ error: "Use the Area Guides workspace to manage neighborhood content." });
      return;
    }
    const userId = requireUserId(req);
    const [item] = await db.update(siteContentItemsTable)
      .set({ deletedAt: new Date(), status: "draft", updatedAt: new Date(), updatedBy: userId })
      .where(and(eq(siteContentItemsTable.id, id), isNull(siteContentItemsTable.deletedAt)))
      .returning({ id: siteContentItemsTable.id });
    if (!item) {
      res.status(404).json({ error: "Content item not found." });
      return;
    }
    await writeAdminAuditEvent(userId, "content.archive", `Content item ${id}`);
    res.status(204).end();
  } catch (error) {
    req.log.error({ err: error }, "Admin content archive failed");
    res.status(503).json({ error: "The content item could not be archived." });
  }
});

router.get("/admin/content/:id/versions", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: "Invalid content identifier." });
    return;
  }
  try {
    const versions = await db.select().from(siteContentVersionsTable)
      .where(eq(siteContentVersionsTable.itemId, id))
      .orderBy(desc(siteContentVersionsTable.createdAt))
      .limit(30);
    res.json(ListAdminContentVersionsResponse.parse({
      versions: versions.map((version) => ({ ...version, createdAt: version.createdAt.toISOString() })),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin content history failed");
    res.status(503).json({ error: "Revision history is temporarily unavailable." });
  }
});

router.get("/content/:slug", async (req, res): Promise<void> => {
  const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  try {
    await publishDueItems();
    const [item] = await db.select().from(siteContentItemsTable)
      .where(and(
        eq(siteContentItemsTable.slug, slug),
        eq(siteContentItemsTable.status, "published"),
        isNull(siteContentItemsTable.deletedAt),
        ne(siteContentItemsTable.category, "area-guide"),
      ))
      .limit(1);
    if (!item) {
      res.status(404).json({ error: "Content not found." });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(GetPublishedContentResponse.parse(publicContentResponse(item)));
  } catch (error) {
    req.log.error({ err: error }, "Public content lookup failed");
    res.status(503).json({ error: "This page is temporarily unavailable." });
  }
});

router.get("/announcements", async (_req, res): Promise<void> => {
  try {
    await publishDueItems();
    const items = await db.select({
      id: siteContentItemsTable.id,
      title: siteContentItemsTable.title,
      body: siteContentItemsTable.body,
      publishedAt: siteContentItemsTable.publishedAt,
      scheduledAt: siteContentItemsTable.scheduledAt,
    }).from(siteContentItemsTable)
      .where(and(eq(siteContentItemsTable.contentType, "announcement"), eq(siteContentItemsTable.status, "published"), isNull(siteContentItemsTable.deletedAt)))
      .orderBy(desc(siteContentItemsTable.publishedAt))
      .limit(3);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(ListPublicAnnouncementsResponse.parse({
      items: items.map((item) => ({ ...item, publishedAt: item.publishedAt?.toISOString() ?? item.scheduledAt?.toISOString() ?? null })),
    }));
  } catch (error) {
    _req.log.error({ err: error }, "Public announcements list failed");
    res.status(503).json({ error: "Announcements are temporarily unavailable." });
  }
});

router.get("/cms-sitemap.xml", async (req, res): Promise<void> => {
  try {
    await publishDueItems();
    const [items, seoOverrides] = await Promise.all([
      db.select({
        contentType: siteContentItemsTable.contentType,
        slug: siteContentItemsTable.slug,
        canonicalUrl: siteContentItemsTable.canonicalUrl,
        noIndex: siteContentItemsTable.noIndex,
        updatedAt: siteContentItemsTable.updatedAt,
      }).from(siteContentItemsTable)
        .where(and(
          eq(siteContentItemsTable.status, "published"),
          isNull(siteContentItemsTable.deletedAt),
          ne(siteContentItemsTable.category, "area-guide"),
        )),
      db.select({
        path: siteSeoOverridesTable.path,
        noIndex: siteSeoOverridesTable.noIndex,
      }).from(siteSeoOverridesTable),
    ]);
    const blockedPaths = new Set(seoOverrides.filter((item) => item.noIndex === "true").map((item) => item.path));
    const entries = items.flatMap((item) => {
      if (!["page", "blog", "faq"].includes(item.contentType) || item.noIndex === "true") return [];
      const route = `/content/${encodeURIComponent(item.slug)}`;
      if (blockedPaths.has(route)) return [];
      const url = new URL(canonicalPublicUrl(item.canonicalUrl) || route, PUBLIC_SITE_ORIGIN);
      if (url.origin !== new URL(PUBLIC_SITE_ORIGIN).origin || url.search || url.hash) return [];
      return [`  <url><loc>${escapeXml(url.href)}</loc><lastmod>${item.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`];
    }).join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.type("text/xml").send(xml);
  } catch (error) {
    req.log.error({ err: error }, "CMS sitemap generation failed");
    res.status(503).type("text/plain").send("CMS sitemap is temporarily unavailable.");
  }
});

router.get("/admin/content/link-audit", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const [published, redirects] = await Promise.all([
      db.select({
        title: siteContentItemsTable.title,
        slug: siteContentItemsTable.slug,
        body: siteContentItemsTable.body,
        summary: siteContentItemsTable.summary,
      }).from(siteContentItemsTable)
        .where(and(eq(siteContentItemsTable.status, "published"), isNull(siteContentItemsTable.deletedAt))),
      db.select({ sourcePath: siteRedirectsTable.sourcePath }).from(siteRedirectsTable),
    ]);
    const redirectSources = new Set(redirects.map((item) => item.sourcePath));
    const contentPaths = new Set(published.map((item) => `/content/${item.slug}`));
    const knownPaths = new Set([
      ...seoPaths,
      ...contentPaths,
      "/guide", "/map", "/plan-a-trip", "/guide/food", "/guide/streets", "/guide/places", "/guide/metro/timings",
      "/dashboard", "/profile", "/notifications", "/settings", "/trips", "/community",
      "/photos", "/moderation", "/admin", "/sign-in", "/sign-up",
    ]);
    const items = published.flatMap((source) => {
      const body = `${source.summary}\n${source.body}`;
      const matches = [
        ...body.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi),
        ...body.matchAll(/\[[^\]]*\]\(([^)]+)\)/g),
      ];
      const uniqueTargets = new Set<string>();
      return matches.flatMap((match) => {
        const rawTarget = match[1]?.trim();
        if (!rawTarget || rawTarget.startsWith("#") || rawTarget.startsWith("mailto:") || rawTarget.startsWith("tel:")) return [];
        let targetUrl: URL;
        try {
          targetUrl = new URL(rawTarget, PUBLIC_SITE_ORIGIN);
        } catch {
          return [];
        }
        if (targetUrl.origin !== new URL(PUBLIC_SITE_ORIGIN).origin || targetUrl.pathname.startsWith("/api/")) return [];
        const targetPath = targetUrl.pathname.replace(/\/+$/, "") || "/";
        if (uniqueTargets.has(targetPath)) return [];
        uniqueTargets.add(targetPath);
        const known = knownPaths.has(targetPath)
          || /^\/guide\/(?:hotels|food|places)\/[^/]+$/.test(targetPath)
          || /^\/(?:trips|shared-trips)\/[^/]+$/.test(targetPath);
        return [{
          sourceTitle: source.title,
          sourcePath: `/content/${source.slug}`,
          targetPath,
          status: redirectSources.has(targetPath) ? "redirect" as const : known ? "valid" as const : "broken" as const,
        }];
      });
    });
    res.json(GetAdminContentLinkAuditResponse.parse({
      checkedAt: new Date().toISOString(),
      totalLinks: items.length,
      brokenLinks: items.filter((item) => item.status === "broken").length,
      items,
    }));
  } catch (error) {
    req.log.error({ err: error }, "CMS internal link audit failed");
    res.status(503).json({ error: "Link audit is temporarily unavailable." });
  }
});

router.get("/site-settings", async (_req, res): Promise<void> => {
  const settings = await readSettings();
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(GetPublicSiteSettingsResponse.parse(settings));
});

router.get("/admin/settings", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    res.json(GetAdminSiteSettingsResponse.parse(await readSettings()));
  } catch (error) {
    req.log.error({ err: error }, "Admin site settings read failed");
    res.status(503).json({ error: "Site settings are temporarily unavailable." });
  }
});

router.patch("/admin/settings", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const parsed = UpdateAdminSiteSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.currency !== "THB") {
    res.status(400).json({ error: "Bangkok transit fares are maintained in THB and cannot be changed here." });
    return;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone });
  } catch {
    res.status(400).json({ error: "Choose a valid IANA timezone." });
    return;
  }
  const externalUrls = [
    parsed.data.logoUrl,
    parsed.data.faviconUrl,
    parsed.data.socialLinks?.instagram,
    parsed.data.socialLinks?.facebook,
    parsed.data.socialLinks?.youtube,
    parsed.data.socialLinks?.x,
  ];
  if (externalUrls.some((url) => !isSafeExternalUrl(url))) {
    res.status(400).json({ error: "Logo, favicon and social URLs must use HTTP or HTTPS." });
    return;
  }
  if ([...(parsed.data.customHeaderLinks ?? []), ...(parsed.data.customFooterLinks ?? [])]
    .some((link) => !isSafeNavigationHref(link.href))) {
    res.status(400).json({ error: "Navigation links must use a local path or an HTTP/HTTPS URL." });
    return;
  }
  try {
    const current = await readSettings();
    const next = { ...current, ...parsed.data };
    const userId = requireUserId(req);
    await db.insert(siteSettingsTable).values({ key: "public", value: next, updatedBy: userId, updatedAt: new Date() })
      .onConflictDoUpdate({ target: siteSettingsTable.key, set: { value: next, updatedBy: userId, updatedAt: new Date() } });
    await writeAdminAuditEvent(userId, "settings.update", "Public site settings");
    res.json(UpdateAdminSiteSettingsResponse.parse(next));
  } catch (error) {
    req.log.error({ err: error }, "Admin site settings update failed");
    res.status(503).json({ error: "Site settings could not be saved." });
  }
});

router.get("/admin/seo", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const items = await db.select().from(siteSeoOverridesTable).orderBy(asc(siteSeoOverridesTable.path));
    res.json(ListAdminSeoOverridesResponse.parse({
      items: items.map((item) => ({ ...item, noIndex: item.noIndex === "true", updatedAt: item.updatedAt.toISOString() })),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin SEO metadata read failed");
    res.status(503).json({ error: "SEO settings are temporarily unavailable." });
  }
});

router.put("/admin/seo/:path", requireAuth, requireAdmin, requireSameOrigin, async (req, res): Promise<void> => {
  const path = `/${(Array.isArray(req.params.path) ? req.params.path[0] : req.params.path).replace(/^\/+/, "")}`;
  const parsed = UpdateAdminSeoOverrideBody.safeParse(req.body);
  if (!parsed.success || (!seoPaths.has(path) && !/^\/content\/[a-z0-9-]+$/.test(path))) {
    res.status(400).json({ error: parsed.success ? "Choose a supported public page path." : parsed.error.message });
    return;
  }
  if (!isSafeExternalUrl(parsed.data.canonicalUrl) || !isSafeExternalUrl(parsed.data.socialImageUrl)) {
    res.status(400).json({ error: "Canonical and social image URLs must use HTTP or HTTPS." });
    return;
  }
  try {
    const userId = requireUserId(req);
    const [item] = await db.insert(siteSeoOverridesTable).values({
      path,
      title: parsed.data.title,
      description: parsed.data.description,
      canonicalUrl: parsed.data.canonicalUrl ?? null,
      socialImageUrl: parsed.data.socialImageUrl ?? null,
      noIndex: parsed.data.noIndex ? "true" : "false",
      keywords: parsed.data.keywords ?? [],
      updatedBy: userId,
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: siteSeoOverridesTable.path,
      set: {
        title: parsed.data.title,
        description: parsed.data.description,
        canonicalUrl: parsed.data.canonicalUrl ?? null,
        socialImageUrl: parsed.data.socialImageUrl ?? null,
        noIndex: parsed.data.noIndex ? "true" : "false",
        keywords: parsed.data.keywords ?? [],
        updatedBy: userId,
        updatedAt: new Date(),
      },
    }).returning();
    await writeAdminAuditEvent(userId, "seo.update", path);
    res.json(UpdateAdminSeoOverrideResponse.parse({ ...item, noIndex: item.noIndex === "true", updatedAt: item.updatedAt.toISOString() }));
  } catch (error) {
    req.log.error({ err: error }, "Admin SEO metadata update failed");
    res.status(503).json({ error: "SEO metadata could not be saved." });
  }
});

router.get("/seo", async (req, res): Promise<void> => {
  const path = typeof req.query.path === "string" ? req.query.path.slice(0, 240) : "";
  if (!path.startsWith("/")) {
    res.status(400).json({ error: "A page path is required." });
    return;
  }
  try {
    const [item] = await db.select().from(siteSeoOverridesTable).where(eq(siteSeoOverridesTable.path, path)).limit(1);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(GetPublicSeoOverrideResponse.parse({
      override: item ? {
        ...item,
        canonicalUrl: canonicalPublicUrl(item.canonicalUrl),
        socialImageUrl: canonicalPublicUrl(item.socialImageUrl),
        noIndex: item.noIndex === "true",
        updatedAt: item.updatedAt.toISOString(),
      } : null,
    }));
  } catch (error) {
    req.log.error({ err: error }, "Public SEO metadata lookup failed");
    res.status(503).json({ error: "Page metadata is temporarily unavailable." });
  }
});

export default router;
