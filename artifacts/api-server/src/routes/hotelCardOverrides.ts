import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import {
  HideAdminHotelCardParams,
  HideAdminHotelCardResponse,
  CreateAdminHotelCardBody,
  ListAdminHotelCardOverridesResponse,
  ListPublicHotelCardOverridesResponse,
  RestoreAdminHotelCardParams,
  RestoreAdminHotelCardResponse,
  UpdateAdminHotelCardOverrideBody,
  UpdateAdminHotelCardOverrideParams,
  UpdateAdminHotelCardOverrideResponse,
} from "@workspace/api-zod";
import { db, hotelCardOverridesTable, siteMediaAssetsTable, type HotelCardOverrideData } from "@workspace/db";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";

const router: IRouter = Router();
const safeHotelId = /^[a-zA-Z0-9._:-]{1,240}$/;

function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function responseRecord(row: typeof hotelCardOverridesTable.$inferSelect) {
  return {
    hotelId: row.hotelId,
    overrides: row.overrides,
    isHidden: row.deletedAt !== null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function safeUrl(value: string | null | undefined): boolean {
  if (value == null || value.trim() === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function safeAgodaUrl(value: string | null | undefined): boolean {
  if (value == null || value.trim() === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "agoda.com" || url.hostname.endsWith(".agoda.com"));
  } catch {
    return false;
  }
}

function safeImageUrl(value: string | null | undefined): boolean {
  if (value == null || value.trim() === "") return true;
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return !/[\u0000-\u001f]/.test(trimmed);
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

router.get("/hotel-card-overrides", async (req, res): Promise<void> => {
  try {
    const rows = await db.select().from(hotelCardOverridesTable).orderBy(asc(hotelCardOverridesTable.hotelId));
    res.setHeader("Cache-Control", "no-store");
    res.json(ListPublicHotelCardOverridesResponse.parse({
      items: rows.map((row) => ({
        hotelId: row.hotelId,
        overrides: row.deletedAt ? {} : row.overrides,
        isHidden: row.deletedAt !== null,
      })),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Public hotel card overrides could not be loaded");
    res.status(503).json({ error: "Hotel cards are temporarily unavailable." });
  }
});

router.get("/admin/hotel-card-overrides", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const rows = await db.select().from(hotelCardOverridesTable)
      .orderBy(asc(hotelCardOverridesTable.hotelId));
    res.setHeader("Cache-Control", "private, no-store");
    res.json(ListAdminHotelCardOverridesResponse.parse({ items: rows.map(responseRecord) }));
  } catch (error) {
    req.log.error({ err: error }, "Admin hotel card overrides could not be loaded");
    res.status(503).json({ error: "Hotel cards could not be loaded." });
  }
});

router.post(
  "/admin/hotel-card-overrides",
  requireAuth,
  requireAdmin,
  requireSameOrigin,
  async (req, res): Promise<void> => {
    const parsed = CreateAdminHotelCardBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const input = parsed.data.overrides;
    if (!input.name?.trim() || !input.location?.trim() || !input.imageUrl?.trim()) {
      res.status(400).json({ error: "Hotel name, location, and an uploaded photo are required." });
      return;
    }
    if (input.snapshotCurrency != null && input.snapshotCurrency.trim() && !/^[A-Z]{3}$/i.test(input.snapshotCurrency.trim())) {
      res.status(400).json({ error: "Snapshot currency must be a three-letter currency code." });
      return;
    }
    if (!safeUrl(input.website) || !safeUrl(input.imageSource) || !safeUrl(input.imageLicenseUrl)
      || !safeAgodaUrl(input.bookingUrl) || !safeImageUrl(input.imageUrl)) {
      res.status(400).json({ error: "Use valid photo and website links, and an HTTPS Agoda booking link." });
      return;
    }
    const [uploadedImage] = await db.select({ assetId: siteMediaAssetsTable.assetId })
      .from(siteMediaAssetsTable)
      .where(and(
        eq(siteMediaAssetsTable.mediaUrl, input.imageUrl),
        eq(siteMediaAssetsTable.status, "ready"),
      )).limit(1);
    if (!uploadedImage) {
      res.status(400).json({ error: "Upload the hotel photo before creating the card." });
      return;
    }

    const overrideEntries: [string, string | number | string[] | null][] = [];
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || value === null) continue;
      overrideEntries.push([key, typeof value === "string"
        ? key === "snapshotCurrency" ? value.trim().toUpperCase() : value.trim()
        : value]);
    }
    const overrides = Object.fromEntries(overrideEntries) as HotelCardOverrideData;
    const userId = requireUserId(req);
    const hotelId = `custom-hotel-${randomUUID()}`;
    try {
      const [created] = await db.insert(hotelCardOverridesTable).values({
        hotelId,
        overrides,
        createdBy: userId,
        updatedBy: userId,
      }).returning();
      await writeAdminAuditEvent(userId, "hotel.card.create", hotelId);
      res.status(201).json(UpdateAdminHotelCardOverrideResponse.parse(responseRecord(created)));
    } catch (error) {
      req.log.error({ err: error, hotelId }, "Admin custom hotel card creation failed");
      res.status(503).json({ error: "The hotel card could not be created." });
    }
  },
);

router.put(
  "/admin/hotel-card-overrides/:hotelId",
  requireAuth,
  requireAdmin,
  requireSameOrigin,
  async (req, res): Promise<void> => {
    const params = UpdateAdminHotelCardOverrideParams.safeParse(req.params);
    const parsed = UpdateAdminHotelCardOverrideBody.safeParse(req.body);
    if (!params.success || !safeHotelId.test(params.data.hotelId) || !parsed.success) {
      res.status(400).json({ error: parsed.success ? "Choose a valid hotel card." : parsed.error.message });
      return;
    }

    const input = parsed.data.overrides;
    if (input.name !== undefined && input.name !== null && !input.name.trim()) {
      res.status(400).json({ error: "Hotel name cannot be blank. Clear the edit to restore the original name." });
      return;
    }
    if (input.snapshotCurrency != null && !/^[A-Z]{3}$/.test(input.snapshotCurrency.trim().toUpperCase())) {
      res.status(400).json({ error: "Snapshot currency must be a three-letter currency code." });
      return;
    }
    if (!safeUrl(input.website) || !safeUrl(input.imageSource) || !safeUrl(input.imageLicenseUrl)
      || !safeAgodaUrl(input.bookingUrl) || !safeImageUrl(input.imageUrl)) {
      res.status(400).json({ error: "Use valid photo and website links, and an HTTPS Agoda booking link." });
      return;
    }

    const overrideEntries: [string, string | number | string[] | null][] = [];
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      overrideEntries.push([key, value === null ? null : typeof value === "string"
        ? key === "snapshotCurrency" ? value.trim().toUpperCase() : value.trim()
        : value]);
    }
    const submittedOverrides = Object.fromEntries(overrideEntries);
    const overrides = Object.fromEntries(
      Object.entries(submittedOverrides).filter(([, value]) => value !== null),
    ) as HotelCardOverrideData;
    const userId = requireUserId(req);
    const now = new Date();
    try {
      const [saved] = await db.insert(hotelCardOverridesTable).values({
        hotelId: params.data.hotelId,
        overrides,
        createdBy: userId,
        updatedBy: userId,
      }).onConflictDoUpdate({
        target: hotelCardOverridesTable.hotelId,
        set: {
          overrides: sql`jsonb_strip_nulls(${hotelCardOverridesTable.overrides} || ${JSON.stringify(submittedOverrides)}::jsonb)`,
          updatedBy: userId,
          updatedAt: now,
        },
      }).returning();

      await writeAdminAuditEvent(userId, "hotel.card.update", params.data.hotelId);
      res.json(UpdateAdminHotelCardOverrideResponse.parse(responseRecord(saved)));
    } catch (error) {
      req.log.error({ err: error, hotelId: params.data.hotelId }, "Admin hotel card update failed");
      res.status(503).json({ error: "Hotel card edits could not be saved." });
    }
  },
);

router.delete(
  "/admin/hotel-card-overrides/:hotelId",
  requireAuth,
  requireAdmin,
  requireSameOrigin,
  async (req, res): Promise<void> => {
    const params = HideAdminHotelCardParams.safeParse(req.params);
    if (!params.success || !safeHotelId.test(params.data.hotelId)) {
      res.status(400).json({ error: "Choose a valid hotel card." });
      return;
    }
    const userId = requireUserId(req);
    const now = new Date();
    try {
      const [hidden] = await db.insert(hotelCardOverridesTable).values({
        hotelId: params.data.hotelId,
        overrides: {},
        deletedAt: now,
        deletedBy: userId,
        createdBy: userId,
        updatedBy: userId,
      }).onConflictDoUpdate({
        target: hotelCardOverridesTable.hotelId,
        set: {
          deletedAt: now,
          deletedBy: userId,
          updatedBy: userId,
          updatedAt: now,
        },
      }).returning();

      await writeAdminAuditEvent(userId, "hotel.card.hide", params.data.hotelId);
      res.json(HideAdminHotelCardResponse.parse(responseRecord(hidden)));
    } catch (error) {
      req.log.error({ err: error, hotelId: params.data.hotelId }, "Admin hotel card hide failed");
      res.status(503).json({ error: "The hotel card could not be hidden." });
    }
  },
);

router.post(
  "/admin/hotel-card-overrides/:hotelId/restore",
  requireAuth,
  requireAdmin,
  requireSameOrigin,
  async (req, res): Promise<void> => {
    const params = RestoreAdminHotelCardParams.safeParse(req.params);
    if (!params.success || !safeHotelId.test(params.data.hotelId)) {
      res.status(400).json({ error: "Choose a valid hotel card." });
      return;
    }
    const userId = requireUserId(req);
    try {
      const [restored] = await db.update(hotelCardOverridesTable)
        .set({ deletedAt: null, deletedBy: null, updatedBy: userId, updatedAt: new Date() })
        .where(eq(hotelCardOverridesTable.hotelId, params.data.hotelId))
        .returning();
      if (!restored) {
        res.status(404).json({ error: "This hotel card has no saved deletion to restore." });
        return;
      }
      await writeAdminAuditEvent(userId, "hotel.card.restore", params.data.hotelId);
      res.json(RestoreAdminHotelCardResponse.parse(responseRecord(restored)));
    } catch (error) {
      req.log.error({ err: error, hotelId: params.data.hotelId }, "Admin hotel card restore failed");
      res.status(503).json({ error: "The hotel card could not be restored." });
    }
  },
);

export default router;
