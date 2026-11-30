import { and, eq, isNull } from "drizzle-orm";
import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import {
  GetBangkokAreaGuideParams,
  GetBangkokAreaGuideResponse,
  ListAdminBangkokAreaGuidesResponse,
  ListBangkokAreaGuidesResponse,
  UpsertAdminBangkokAreaGuideBody,
  UpsertAdminBangkokAreaGuideParams,
  UpsertAdminBangkokAreaGuideResponse,
  type AdminAreaGuide,
  type AreaGuide,
  type AreaGuideInput,
} from "@workspace/api-zod";
import { db, siteContentItemsTable, siteContentVersionsTable } from "@workspace/db";
import { takeRateLimit } from "../lib/authSecurity";
import {
  AREA_GUIDE_CATEGORY,
  AREA_GUIDE_CONTENT_PREFIX,
  builtInAreaGuides,
  cmsSlugForArea,
  parseStoredAreaGuide,
} from "../lib/areaGuides";
import { MapProviderError, searchNearbyMapPlaces } from "../lib/mapProviders";
import { isAllowedOrigin } from "../lib/originPolicy";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";

const router: IRouter = Router();
const allowedLocales = new Set(["zh-CN", "hi", "ru", "vi", "ko", "zh-TW", "id", "ja", "en-GB", "de", "th"]);
const safeAreaSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function sameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function safeSourceUrl(value: string | null): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

async function readStoredAreaGuides(): Promise<AdminAreaGuide[]> {
  const rows = await db.select().from(siteContentItemsTable)
    .where(and(
      eq(siteContentItemsTable.contentType, "page"),
      eq(siteContentItemsTable.category, AREA_GUIDE_CATEGORY),
      isNull(siteContentItemsTable.deletedAt),
    ));
  return rows.map(parseStoredAreaGuide);
}

function combineAreaGuides(stored: AdminAreaGuide[], includeDrafts: boolean): AdminAreaGuide[] {
  const bySlug = new Map<string, AdminAreaGuide>(
    builtInAreaGuides.map((area) => [area.slug, area]),
  );
  for (const area of stored) bySlug.set(area.slug, area);
  const defaultOrder = new Map(builtInAreaGuides.map((area, index) => [area.slug, index]));
  return [...bySlug.values()]
    .filter((area) => includeDrafts || area.published)
    .sort((left, right) =>
      (defaultOrder.get(left.slug) ?? Number.MAX_SAFE_INTEGER)
        - (defaultOrder.get(right.slug) ?? Number.MAX_SAFE_INTEGER)
      || left.name.localeCompare(right.name),
    );
}

function asPublicArea(area: AdminAreaGuide): AreaGuide {
  const publicArea = { ...area } as Partial<AdminAreaGuide>;
  delete publicArea.published;
  delete publicArea.isBuiltIn;
  return publicArea as AreaGuide;
}

async function applyAreaDetailLimit(req: Request, res: Response): Promise<boolean> {
  try {
    const result = await takeRateLimit(`area-guide:detail`, req.ip || "unknown", 18, 60_000);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      res.status(429).json({ error: "Area guide requests are temporarily rate-limited. Please wait and try again." });
      return false;
    }
    return true;
  } catch (error) {
    req.log.error({ err: error }, "Could not check area-guide request rate limit");
    res.status(503).json({ error: "Area guides are temporarily unavailable." });
    return false;
  }
}

router.get("/areas", requireAuth, async (req, res): Promise<void> => {
  try {
    const areas = combineAreaGuides(await readStoredAreaGuides(), false).map(asPublicArea);
    res.setHeader("Cache-Control", "private, max-age=120, stale-while-revalidate=600");
    res.json(ListBangkokAreaGuidesResponse.parse({ areas }));
  } catch (error) {
    req.log.error({ err: error }, "Bangkok area guide list failed");
    res.status(503).json({ error: "Bangkok area guides are temporarily unavailable." });
  }
});

router.get("/areas/:slug", requireAuth, async (req, res): Promise<void> => {
  const params = GetBangkokAreaGuideParams.safeParse(req.params);
  if (!params.success || !safeAreaSlug.test(params.data.slug)) {
    res.status(400).json({ error: "Choose a valid Bangkok area." });
    return;
  }
  if (!await applyAreaDetailLimit(req, res)) return;

  try {
    const stored = await readStoredAreaGuides();
    const area = combineAreaGuides(stored, false).find((item) => item.slug === params.data.slug);
    if (!area) {
      res.status(404).json({ error: "This area guide is not published." });
      return;
    }

    let nearbyPlaces: Awaited<ReturnType<typeof searchNearbyMapPlaces>> = [];
    let nearbyFetchedAt: Date | null = null;
    let nearbyNotice: string | null = null;
    try {
      nearbyPlaces = await searchNearbyMapPlaces(
        area.latitude,
        area.longitude,
        "all",
        area.radiusMeters,
      );
      nearbyFetchedAt = new Date();
      if (nearbyPlaces.length === 0) {
        nearbyNotice = "No nearby OpenStreetMap records were returned. Coverage may be incomplete.";
      }
    } catch (error) {
      req.log.warn(
        { err: error instanceof MapProviderError ? error.message : error, areaSlug: area.slug },
        "Nearby places are unavailable for area guide",
      );
      nearbyNotice = "Nearby OpenStreetMap results are temporarily unavailable. The area guide is still available.";
    }

    const detail = {
      ...asPublicArea(area),
      nearbyPlaces,
      nearbyFetchedAt,
      nearbyNotice,
    };
    res.setHeader("Cache-Control", "private, max-age=60, stale-while-revalidate=300");
    res.json(GetBangkokAreaGuideResponse.parse(detail));
  } catch (error) {
    req.log.error({ err: error, areaSlug: params.data.slug }, "Bangkok area guide detail failed");
    res.status(503).json({ error: "This Bangkok area guide is temporarily unavailable." });
  }
});

router.get("/admin/areas", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const areas = combineAreaGuides(await readStoredAreaGuides(), true);
    res.setHeader("Cache-Control", "private, no-store");
    res.json(ListAdminBangkokAreaGuidesResponse.parse({ areas }));
  } catch (error) {
    req.log.error({ err: error }, "Admin Bangkok area guide list failed");
    res.status(503).json({ error: "Area guides could not be loaded." });
  }
});

router.put(
  "/admin/areas/:slug",
  requireAuth,
  requireAdmin,
  sameOrigin,
  async (req, res): Promise<void> => {
    const params = UpsertAdminBangkokAreaGuideParams.safeParse(req.params);
    const parsed = UpsertAdminBangkokAreaGuideBody.safeParse(req.body);
    if (!params.success || !safeAreaSlug.test(params.data.slug)
      || params.data.slug.startsWith(AREA_GUIDE_CONTENT_PREFIX)
      || !parsed.success) {
      res.status(400).json({ error: parsed.success ? "Choose a valid area name and slug." : parsed.error.message });
      return;
    }
    const input: AreaGuideInput = parsed.data;
    if (input.sources.some((source) => !safeSourceUrl(source.url))
      || Object.keys(input.translations).some((locale) => !allowedLocales.has(locale))) {
      res.status(400).json({ error: "Use safe source links and supported language codes." });
      return;
    }
    if (input.verificationStatus === "verified" && (!input.verifiedAt || input.sources.length === 0)) {
      res.status(400).json({ error: "A verified guide needs a verification date and at least one source." });
      return;
    }
    if (input.published && input.sources.length === 0) {
      res.status(400).json({ error: "Add at least one source before publishing an area guide." });
      return;
    }

    const areaSlug = params.data.slug;
    const cmsSlug = cmsSlugForArea(areaSlug);
    const userId = requireUserId(req);
    const now = new Date();
    try {
      const [existing] = await db.select().from(siteContentItemsTable)
        .where(and(
          eq(siteContentItemsTable.slug, cmsSlug),
          isNull(siteContentItemsTable.deletedAt),
        ))
        .limit(1);

      let saved: typeof siteContentItemsTable.$inferSelect;
      if (existing) {
        if (existing.category !== AREA_GUIDE_CATEGORY || existing.contentType !== "page") {
          res.status(409).json({ error: "That area-guide path is already used by other site content." });
          return;
        }
        saved = await db.transaction(async (tx) => {
          await tx.insert(siteContentVersionsTable).values({
            itemId: existing.id,
            snapshot: {
              ...existing,
              createdAt: existing.createdAt.toISOString(),
              updatedAt: existing.updatedAt.toISOString(),
              publishedAt: existing.publishedAt?.toISOString() ?? null,
              scheduledAt: existing.scheduledAt?.toISOString() ?? null,
              deletedAt: existing.deletedAt?.toISOString() ?? null,
            },
            editedBy: userId,
          });
          const [updated] = await tx.update(siteContentItemsTable)
            .set({
              title: input.name,
              summary: input.summary,
              body: JSON.stringify(input),
              status: input.published ? "published" : "draft",
              publishedAt: input.published
                ? existing.publishedAt ?? now
                : null,
              updatedBy: userId,
              updatedAt: now,
            })
            .where(eq(siteContentItemsTable.id, existing.id))
            .returning();
          return updated;
        });
      } else {
        saved = await db.transaction(async (tx) => {
          const [created] = await tx.insert(siteContentItemsTable).values({
            contentType: "page",
            title: input.name,
            slug: cmsSlug,
            summary: input.summary,
            body: JSON.stringify(input),
            category: AREA_GUIDE_CATEGORY,
            tags: ["bangkok", "area-guide"],
            imageUrl: null,
            videoUrl: null,
            imageAlt: null,
            seoTitle: null,
            metaDescription: null,
            canonicalUrl: null,
            ogImageUrl: null,
            noIndex: "false",
            status: input.published ? "published" : "draft",
            scheduledAt: null,
            publishedAt: input.published ? now : null,
            createdBy: userId,
            updatedBy: userId,
            updatedAt: now,
          }).returning();
          await tx.insert(siteContentVersionsTable).values({
            itemId: created.id,
            snapshot: {
              ...created,
              createdAt: created.createdAt.toISOString(),
              updatedAt: created.updatedAt.toISOString(),
              publishedAt: created.publishedAt?.toISOString() ?? null,
              scheduledAt: created.scheduledAt?.toISOString() ?? null,
              deletedAt: created.deletedAt?.toISOString() ?? null,
            },
            editedBy: userId,
          });
          return created;
        });
      }

      const result = parseStoredAreaGuide(saved);
      await writeAdminAuditEvent(
        userId,
        input.published ? (existing ? "area_guide.published_or_updated" : "area_guide.created") : "area_guide.drafted",
        areaSlug,
      );
      res.setHeader("Cache-Control", "no-store");
      res.json(UpsertAdminBangkokAreaGuideResponse.parse(result));
    } catch (error) {
      req.log.error({ err: error, areaSlug }, "Admin Bangkok area guide save failed");
      res.status(409).json({ error: "The area guide could not be saved. Check that its slug is available." });
    }
  },
);

export default router;
