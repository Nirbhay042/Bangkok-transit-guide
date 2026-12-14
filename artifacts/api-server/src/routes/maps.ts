import { Router, type IRouter, type Request, type Response } from "express";
import { GetAdminMapProviderReadinessResponse } from "@workspace/api-zod";
import { takeRateLimit } from "../lib/authSecurity";
import {
  calculateMotisTransitRoute,
  calculateValhallaRoute,
  getMapProviderReadiness,
  getBangkokMapPlaces,
  isValidCoordinate,
  isNearbyCategory,
  MapProviderError,
  parseMapRouteRequest,
  parseMapSearchParams,
  parseNearbyMapQuery,
  parseReverseGeocodeQuery,
  reverseGeocodeMapLocation,
  searchMapLocations,
  searchNearbyMapPlaces,
} from "../lib/mapProviders";
import { requireAdmin, requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/admin/maps/provider-readiness", requireAuth, requireAdmin, (_req, res): void => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(GetAdminMapProviderReadinessResponse.parse(getMapProviderReadiness()));
});

async function applyMapRateLimit(
  req: Request,
  res: Response,
  scope: string,
  maximum: number,
): Promise<boolean> {
  try {
    const result = await takeRateLimit(`map:${scope}`, req.ip || "unknown", maximum, 60_000);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      res.status(429).json({ error: "Map requests are temporarily rate-limited. Please wait and try again." });
      return false;
    }
    return true;
  } catch (error) {
    req.log.error({ err: error, scope }, "Could not check map request rate limit");
    res.status(503).json({ error: "Map services are temporarily unavailable." });
    return false;
  }
}

function sendProviderError(req: Request, res: Response, error: unknown, message: string): void {
  if (error instanceof MapProviderError) {
    const fields = {
      statusCode: error.statusCode,
      safeError: error.message,
      ...(error.upstreamStatus === undefined ? {} : { upstreamStatus: error.upstreamStatus }),
      ...(error.failureKind === undefined ? {} : { providerFailureKind: error.failureKind }),
      ...(error.providerErrorCode === undefined ? {} : { providerErrorCode: error.providerErrorCode }),
    };
    if (error.statusCode >= 500) req.log.error(fields, message);
    else req.log.warn(fields, message);
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  req.log.warn({ err: error }, message);
  res.status(502).json({ error: "The map service could not complete this request." });
}

router.get("/maps/search", async (req, res): Promise<void> => {
  const params = parseMapSearchParams(req.query as Record<string, unknown>);
  if (!params) {
    res.status(400).json({ error: "Enter a search term of 3–160 characters and valid location options." });
    return;
  }
  if (!await applyMapRateLimit(req, res, "search", 45)) return;
  try {
    const { data: results, stale } = await searchMapLocations(params);
    if (stale) {
      res.setHeader("X-Map-Data-Stale", "true");
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
      req.log.warn({ staleCache: true }, "Served cached Geoapify search results after provider failure");
    } else {
      res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    }
    res.json({ results });
  } catch (error) {
    sendProviderError(req, res, error, "Geoapify map search failed");
  }
});

router.get("/maps/reverse-geocode", async (req, res): Promise<void> => {
  const params = parseReverseGeocodeQuery(req.query as Record<string, unknown>);
  if (!params || !isValidCoordinate(params.latitude, params.longitude)) {
    res.status(400).json({ error: "Provide valid latitude and longitude coordinates." });
    return;
  }
  if (!await applyMapRateLimit(req, res, "reverse-geocode", 30)) return;
  try {
    const location = await reverseGeocodeMapLocation(params.latitude, params.longitude, params.language);
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=1800");
    res.json(location);
  } catch (error) {
    sendProviderError(req, res, error, "Geoapify reverse geocoding failed");
  }
});

router.get("/maps/nearby", async (req, res): Promise<void> => {
  const params = parseNearbyMapQuery(req.query as Record<string, unknown>);
  if (!params) {
    res.status(400).json({ error: "Provide valid coordinates, a map category, and a 100–10,000 m radius." });
    return;
  }
  if (!await applyMapRateLimit(req, res, "nearby", 8)) return;
  try {
    const places = await searchNearbyMapPlaces(
      params.latitude,
      params.longitude,
      params.category,
      params.radiusMeters,
    );
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json({ places });
  } catch (error) {
    sendProviderError(req, res, error, "Geoapify nearby search failed");
  }
});

router.get("/maps/places", async (req, res): Promise<void> => {
  const rawCategory = req.query.category;
  const category = rawCategory === undefined ? "all" : rawCategory;
  if (!isNearbyCategory(category)) {
    res.status(400).json({ error: "Choose a supported map place category." });
    return;
  }
  if (!await applyMapRateLimit(req, res, "bangkok-places", 5)) return;
  try {
    const { data: places, stale } = await getBangkokMapPlaces(category);
    if (stale) {
      res.setHeader("X-Map-Data-Stale", "true");
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
      req.log.warn({ category, staleCache: true }, "Served cached Geoapify places after provider failure");
    } else {
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=1200");
    }
    res.json({ places });
  } catch (error) {
    sendProviderError(req, res, error, "Geoapify Bangkok place list failed");
  }
});

async function handleRoadRoute(
  req: Request,
  res: Response,
  mode: "driving" | "walking",
): Promise<void> {
  const request = parseMapRouteRequest(req.body);
  if (!request) {
    res.status(400).json({ error: "Provide valid origin and destination coordinates." });
    return;
  }
  if (!await applyMapRateLimit(req, res, `route:${mode}`, 20)) return;
  try {
    const response = await calculateValhallaRoute(request, mode);
    res.setHeader("Cache-Control", "private, max-age=120, stale-while-revalidate=300");
    res.json(response);
  } catch (error) {
    sendProviderError(req, res, error, "Valhalla route calculation failed");
  }
}

router.post("/routes/driving", async (req, res): Promise<void> => {
  await handleRoadRoute(req, res, "driving");
});

router.post("/routes/walking", async (req, res): Promise<void> => {
  await handleRoadRoute(req, res, "walking");
});

router.post("/routes/transit", async (req, res): Promise<void> => {
  const request = parseMapRouteRequest(req.body);
  if (!request) {
    res.status(400).json({ error: "Provide valid origin and destination coordinates." });
    return;
  }
  if (!await applyMapRateLimit(req, res, "route:transit", 12)) return;
  try {
    const response = await calculateMotisTransitRoute(request);
    res.setHeader("Cache-Control", "private, max-age=30, stale-while-revalidate=120");
    res.json(response);
  } catch (error) {
    sendProviderError(req, res, error, "MOTIS transit route calculation failed");
  }
});

export default router;
