import { asc, eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  CreateAdminRedirectBody,
  CreateAdminRedirectResponse,
  DeleteAdminRedirectParams,
  ListAdminRedirectsResponse,
  ListPublicRedirectsResponse,
  UpdateAdminRedirectBody,
  UpdateAdminRedirectParams,
  UpdateAdminRedirectResponse,
} from "@workspace/api-zod";
import { db, siteRedirectsTable } from "@workspace/db";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();
const siteOrigin = "https://bangkoktransitguide.com";
const legacySiteHost = "bangkoktransitguide.replit.app";

function canonicalDestination(value: string): string {
  try {
    const url = new URL(value);
    if (url.hostname.toLowerCase() === legacySiteHost) {
      url.protocol = "https:";
      url.hostname = new URL(siteOrigin).hostname;
      url.port = "";
    }
    return url.href;
  } catch {
    return value;
  }
}

function redirectResponse(item: typeof siteRedirectsTable.$inferSelect) {
  return {
    ...item,
    destinationPath: canonicalDestination(item.destinationPath),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function sameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin))) || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function normalizeInternalPath(value: string): string | null {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[?#\s]/.test(value)) return null;
  try {
    const url = new URL(value, siteOrigin);
    if (url.origin !== new URL(siteOrigin).origin || url.pathname !== value) return null;
    if (/^\/(?:api|admin|sign-in|sign-up|content-media)(?:\/|$)/i.test(value)) return null;
    return value;
  } catch {
    return null;
  }
}

function normalizeDestination(value: string): { value: string; internalPath: string | null } | null {
  const internal = normalizeInternalPath(value);
  if (internal) return { value: internal, internalPath: internal };
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return { value: canonicalDestination(url.href), internalPath: null };
  } catch {
    return null;
  }
}

async function createsLoop(sourcePath: string, destinationPath: string, ignoreId?: number): Promise<boolean> {
  const orderedRows = await db.select({
    id: siteRedirectsTable.id,
    sourcePath: siteRedirectsTable.sourcePath,
    destinationPath: siteRedirectsTable.destinationPath,
  }).from(siteRedirectsTable).orderBy(asc(siteRedirectsTable.id));
  const nextBySource = new Map(orderedRows.filter((row) => row.id !== ignoreId).map((row) => [row.sourcePath, row.destinationPath]));
  let current: string | undefined = destinationPath;
  const visited = new Set<string>();
  while (current) {
    if (current === sourcePath || visited.has(current)) return true;
    visited.add(current);
    current = nextBySource.get(current);
    if (current && !current.startsWith("/")) return false;
  }
  return false;
}

router.get("/redirects", async (_req, res): Promise<void> => {
  const rows = await db.select({
    sourcePath: siteRedirectsTable.sourcePath,
    destinationPath: siteRedirectsTable.destinationPath,
    statusCode: siteRedirectsTable.statusCode,
  }).from(siteRedirectsTable).orderBy(asc(siteRedirectsTable.sourcePath));
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(ListPublicRedirectsResponse.parse({ items: rows }));
});

router.get("/admin/redirects", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const items = await db.select().from(siteRedirectsTable).orderBy(asc(siteRedirectsTable.sourcePath));
    res.json(ListAdminRedirectsResponse.parse({ items: items.map(redirectResponse) }));
  } catch (error) {
    req.log.error({ err: error }, "Admin redirects list failed");
    res.status(503).json({ error: "Redirect rules are temporarily unavailable." });
  }
});

router.post("/admin/redirects", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const parsed = CreateAdminRedirectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const sourcePath = normalizeInternalPath(parsed.data.sourcePath);
  const destination = normalizeDestination(parsed.data.destinationPath);
  if (!sourcePath || !destination || sourcePath === destination.value) {
    res.status(400).json({ error: "Use a safe local source path and a different local or HTTP/HTTPS destination." });
    return;
  }
  if (destination.internalPath && await createsLoop(sourcePath, destination.internalPath)) {
    res.status(400).json({ error: "This redirect would create a loop." });
    return;
  }
  try {
    const userId = requireUserId(req);
    const [item] = await db.insert(siteRedirectsTable).values({
      sourcePath,
      destinationPath: destination.value,
      statusCode: parsed.data.statusCode,
      createdBy: userId,
      updatedBy: userId,
    }).returning();
    await writeAdminAuditEvent(userId, "seo.redirect.created", sourcePath);
    res.status(201).json(CreateAdminRedirectResponse.parse(redirectResponse(item)));
  } catch (error) {
    req.log.error({ err: error }, "Admin redirect creation failed");
    res.status(409).json({ error: "That source path already has a redirect, or the rule could not be saved." });
  }
});

router.patch("/admin/redirects/:id", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = UpdateAdminRedirectParams.safeParse(req.params);
  const parsed = UpdateAdminRedirectBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const sourcePath = normalizeInternalPath(parsed.data.sourcePath);
  const destination = normalizeDestination(parsed.data.destinationPath);
  if (!sourcePath || !destination || sourcePath === destination.value) {
    res.status(400).json({ error: "Use a safe local source path and a different local or HTTP/HTTPS destination." });
    return;
  }
  if (destination.internalPath && await createsLoop(sourcePath, destination.internalPath, params.data.id)) {
    res.status(400).json({ error: "This redirect would create a loop." });
    return;
  }
  try {
    const userId = requireUserId(req);
    const [item] = await db.update(siteRedirectsTable).set({
      sourcePath,
      destinationPath: destination.value,
      statusCode: parsed.data.statusCode,
      updatedBy: userId,
      updatedAt: new Date(),
    }).where(eq(siteRedirectsTable.id, params.data.id)).returning();
    if (!item) {
      res.status(404).json({ error: "Redirect not found." });
      return;
    }
    await writeAdminAuditEvent(userId, "seo.redirect.updated", sourcePath);
    res.json(UpdateAdminRedirectResponse.parse(redirectResponse(item)));
  } catch (error) {
    req.log.error({ err: error }, "Admin redirect update failed");
    res.status(409).json({ error: "The redirect could not be updated; check for a duplicate source path." });
  }
});

router.delete("/admin/redirects/:id", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = DeleteAdminRedirectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(siteRedirectsTable)
    .where(eq(siteRedirectsTable.id, params.data.id))
    .returning({ id: siteRedirectsTable.id, sourcePath: siteRedirectsTable.sourcePath });
  if (!deleted) {
    res.status(404).json({ error: "Redirect not found." });
    return;
  }
  await writeAdminAuditEvent(requireUserId(req), "seo.redirect.deleted", deleted.sourcePath);
  res.sendStatus(204);
});

export default router;
