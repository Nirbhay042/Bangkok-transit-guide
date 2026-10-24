import { and, desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetPointsResponse,
  GetProfileResponse,
  ListFavoritesResponse,
  ListMapSavedLocationsResponse,
  RemoveFavoriteParams,
  RemoveFavoriteResponse,
  RemoveMapSavedLocationParams,
  RemoveMapSavedLocationResponse,
  SaveMapSavedLocationBody,
  SaveMapSavedLocationParams,
  SaveMapSavedLocationResponse,
  SaveFavoriteParams,
  SaveFavoriteResponse,
  SaveProfileBody,
  SaveProfileResponse,
} from "@workspace/api-zod";
import {
  db,
  favoritesTable,
  mapSavedLocationsTable,
  pointEventsTable,
  travelerProfilesTable,
} from "@workspace/db";
import { requireAuth, requireUserId } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/profile", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  let [profile] = await db
    .select()
    .from(travelerProfilesTable)
    .where(eq(travelerProfilesTable.userId, userId))
    .limit(1);

  if (!profile) {
    await db
      .insert(travelerProfilesTable)
      .values({ userId, displayName: "Bangkok traveler" })
      .onConflictDoNothing();
    [profile] = await db
      .select()
      .from(travelerProfilesTable)
      .where(eq(travelerProfilesTable.userId, userId))
      .limit(1);
  }

  if (!profile) {
    res.status(500).json({ error: "Unable to load traveler profile" });
    return;
  }
  res.json(GetProfileResponse.parse(profile));
});

router.put("/profile", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = SaveProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [profile] = await db
    .insert(travelerProfilesTable)
    .values({
      userId,
      displayName: parsed.data.displayName.trim(),
      avatarUrl: parsed.data.avatarUrl ?? null,
    })
    .onConflictDoUpdate({
      target: travelerProfilesTable.userId,
      set: {
        displayName: parsed.data.displayName.trim(),
        avatarUrl: parsed.data.avatarUrl ?? null,
      },
    })
    .returning();

  res.json(SaveProfileResponse.parse(profile));
});

router.get("/favorites", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const favorites = await db
    .select({
      placeId: favoritesTable.placeId,
      createdAt: favoritesTable.createdAt,
    })
    .from(favoritesTable)
    .where(eq(favoritesTable.userId, userId))
    .orderBy(desc(favoritesTable.createdAt));
  res.json(ListFavoritesResponse.parse({ favorites }));
});

router.put(
  "/favorites/:placeId",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = SaveFavoriteParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const [favorite] = await db
      .insert(favoritesTable)
      .values({ userId, placeId: params.data.placeId })
      .onConflictDoUpdate({
        target: [favoritesTable.userId, favoritesTable.placeId],
        set: { placeId: params.data.placeId },
      })
      .returning({
        placeId: favoritesTable.placeId,
        createdAt: favoritesTable.createdAt,
      });
    res.json(SaveFavoriteResponse.parse(favorite));
  },
);

router.delete(
  "/favorites/:placeId",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = RemoveFavoriteParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    await db
      .delete(favoritesTable)
      .where(
        and(
          eq(favoritesTable.userId, userId),
          eq(favoritesTable.placeId, params.data.placeId),
        ),
      );
    res.json(RemoveFavoriteResponse.parse({ deleted: true }));
  },
);

router.get("/map-saved-locations", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const locations = await db
    .select({
      locationId: mapSavedLocationsTable.locationId,
      name: mapSavedLocationsTable.name,
      address: mapSavedLocationsTable.address,
      category: mapSavedLocationsTable.category,
      latitude: mapSavedLocationsTable.latitude,
      longitude: mapSavedLocationsTable.longitude,
      createdAt: mapSavedLocationsTable.createdAt,
    })
    .from(mapSavedLocationsTable)
    .where(eq(mapSavedLocationsTable.userId, userId))
    .orderBy(desc(mapSavedLocationsTable.createdAt));
  res.json(ListMapSavedLocationsResponse.parse({
    locations: locations.map((location) => ({ ...location, createdAt: location.createdAt.toISOString() })),
  }));
});

router.put(
  "/map-saved-locations/:locationId",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = SaveMapSavedLocationParams.safeParse(req.params);
    const body = SaveMapSavedLocationBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: params.error?.message ?? body.error?.message ?? "Invalid map location." });
      return;
    }

    const [location] = await db
      .insert(mapSavedLocationsTable)
      .values({ userId, locationId: params.data.locationId, ...body.data })
      .onConflictDoUpdate({
        target: [mapSavedLocationsTable.userId, mapSavedLocationsTable.locationId],
        set: body.data,
      })
      .returning({
        locationId: mapSavedLocationsTable.locationId,
        name: mapSavedLocationsTable.name,
        address: mapSavedLocationsTable.address,
        category: mapSavedLocationsTable.category,
        latitude: mapSavedLocationsTable.latitude,
        longitude: mapSavedLocationsTable.longitude,
        createdAt: mapSavedLocationsTable.createdAt,
      });
    res.json(SaveMapSavedLocationResponse.parse({
      ...location,
      createdAt: location.createdAt.toISOString(),
    }));
  },
);

router.delete(
  "/map-saved-locations/:locationId",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const params = RemoveMapSavedLocationParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    await db
      .delete(mapSavedLocationsTable)
      .where(
        and(
          eq(mapSavedLocationsTable.userId, userId),
          eq(mapSavedLocationsTable.locationId, params.data.locationId),
        ),
      );
    res.json(RemoveMapSavedLocationResponse.parse({ deleted: true }));
  },
);

router.get("/points", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const [balanceRow] = await db
    .select({ balance: sql<number>`coalesce(sum(${pointEventsTable.points}), 0)` })
    .from(pointEventsTable)
    .where(eq(pointEventsTable.userId, userId));
  const events = await db
    .select({
      id: pointEventsTable.id,
      points: pointEventsTable.points,
      reason: pointEventsTable.reason,
      description: pointEventsTable.description,
      createdAt: pointEventsTable.createdAt,
    })
    .from(pointEventsTable)
    .where(eq(pointEventsTable.userId, userId))
    .orderBy(desc(pointEventsTable.createdAt))
    .limit(50);

  res.json(
    GetPointsResponse.parse({
      balance: Number(balanceRow?.balance ?? 0),
      events,
    }),
  );
});

export default router;
