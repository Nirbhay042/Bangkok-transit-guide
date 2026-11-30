import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateTripBody,
  CreateTripResponse,
  DeleteTripParams,
  DeleteTripResponse,
  GetSharedTripParams,
  GetSharedTripResponse,
  GetTripParams,
  GetTripResponse,
  ListTripsResponse,
  ListTripsQueryParams,
  RevokeTripShareParams,
  ShareTripBody,
  ShareTripParams,
  ShareTripResponse,
  UpdateSharedTripBody,
  UpdateSharedTripParams,
  UpdateSharedTripResponse,
  UpdateTripBody,
  UpdateTripParams,
  UpdateTripResponse,
} from "@workspace/api-zod";
import { db, travelerProfilesTable, tripsTable } from "@workspace/db";
import type { TripDay } from "@workspace/db";
import { requireAuth, requireUserId } from "../middlewares/auth";
import { decodePageCursor, pageResult } from "../lib/pageCursor";
import { tripSummaryPageQuery, type TripSummaryRow } from "../lib/tripSummaryPage";

const router: IRouter = Router();

router.get("/trips", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const query = ListTripsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  let cursor;
  try {
    cursor = decodePageCursor(query.data.cursor, "trips");
  } catch {
    res.status(400).json({ error: "Invalid pagination cursor" });
    return;
  }
  const rows = await db.execute<TripSummaryRow>(
    tripSummaryPageQuery(userId, query.data.limit, cursor),
  );
  const { page: trips, nextCursor } = pageResult(rows.rows, query.data.limit, "trips");
  res.json(ListTripsResponse.parse({ trips, nextCursor }));
});

router.post("/trips", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = CreateTripBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [trip] = await db
    .insert(tripsTable)
    .values({
      ownerId: userId,
      title: parsed.data.title.trim(),
      days: parsed.data.days as TripDay[],
    })
    .returning();
  res.status(201).json(CreateTripResponse.parse(trip));
});

router.get("/trips/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const params = GetTripParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [trip] = await db
    .select()
    .from(tripsTable)
    .where(
      and(
        eq(tripsTable.id, params.data.id),
        eq(tripsTable.ownerId, userId),
      ),
    )
    .limit(1);
  if (!trip) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.json(GetTripResponse.parse(trip));
});

router.patch("/trips/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const params = UpdateTripParams.safeParse(req.params);
  const parsed = UpdateTripBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "Provide a title or itinerary days to update." });
    return;
  }

  const [trip] = await db
    .update(tripsTable)
    .set({
      ...(parsed.data.title !== undefined
        ? { title: parsed.data.title.trim() }
        : {}),
      ...(parsed.data.days !== undefined
        ? { days: parsed.data.days as TripDay[] }
        : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(tripsTable.id, params.data.id),
        eq(tripsTable.ownerId, userId),
      ),
    )
    .returning();
  if (!trip) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.json(UpdateTripResponse.parse(trip));
});

router.delete("/trips/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const params = DeleteTripParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(tripsTable)
    .where(
      and(
        eq(tripsTable.id, params.data.id),
        eq(tripsTable.ownerId, userId),
      ),
    )
    .returning({ id: tripsTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.json(DeleteTripResponse.parse({ deleted: true }));
});

router.put(
  "/trips/:id/share",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = ShareTripParams.safeParse(req.params);
    const parsed = ShareTripBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [trip] = await db
      .update(tripsTable)
      .set({
        shareToken: randomUUID().replaceAll("-", ""),
        shareEditable: parsed.data.allowEdits,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tripsTable.id, params.data.id),
          eq(tripsTable.ownerId, userId),
        ),
      )
      .returning();
    if (!trip) {
      res.status(404).json({ error: "Trip not found" });
      return;
    }
    res.json(
      ShareTripResponse.parse({
        shareToken: trip.shareToken,
        shareEditable: trip.shareEditable,
      }),
    );
  },
);

router.delete(
  "/trips/:id/share",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = RevokeTripShareParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [trip] = await db
      .update(tripsTable)
      .set({
        shareToken: null,
        shareEditable: false,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tripsTable.id, params.data.id),
          eq(tripsTable.ownerId, userId),
        ),
      )
      .returning();
    if (!trip) {
      res.status(404).json({ error: "Trip not found" });
      return;
    }

    res.json(
      ShareTripResponse.parse({
        shareToken: trip.shareToken,
        shareEditable: trip.shareEditable,
      }),
    );
  },
);

router.get(
  "/shared-trips/:token",
  async (req, res): Promise<void> => {
    const params = GetSharedTripParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [trip] = await db
      .select()
      .from(tripsTable)
      .where(eq(tripsTable.shareToken, params.data.token))
      .limit(1);
    if (!trip) {
      res.status(404).json({ error: "Shared trip not found" });
      return;
    }
    const [profile] = await db
      .select({ displayName: travelerProfilesTable.displayName })
      .from(travelerProfilesTable)
      .where(eq(travelerProfilesTable.userId, trip.ownerId))
      .limit(1);
    res.json(
      GetSharedTripResponse.parse({
        trip,
        ownerName: profile?.displayName ?? "Bangkok traveler",
      }),
    );
  },
);

router.patch(
  "/shared-trips/:token",
  async (req, res): Promise<void> => {
    const params = UpdateSharedTripParams.safeParse(req.params);
    const parsed = UpdateSharedTripBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (Object.keys(parsed.data).length === 0) {
      res.status(400).json({ error: "Provide a title or itinerary days to update." });
      return;
    }

    const [trip] = await db
      .update(tripsTable)
      .set({
        ...(parsed.data.title !== undefined
          ? { title: parsed.data.title.trim() }
          : {}),
        ...(parsed.data.days !== undefined
          ? { days: parsed.data.days as TripDay[] }
          : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tripsTable.shareToken, params.data.token),
          eq(tripsTable.shareEditable, true),
        ),
      )
      .returning();
    if (!trip) {
      res.status(404).json({ error: "This trip link is not editable or no longer exists." });
      return;
    }
    res.json(UpdateSharedTripResponse.parse(trip));
  },
);

export default router;
