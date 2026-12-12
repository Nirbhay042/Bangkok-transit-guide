import type {
  MapLocation,
  MapNearbyPlace,
  MapRouteAlternative,
  MapRouteRequest,
  MapRouteResponse,
  MapTransitLeg,
} from "@workspace/api-zod";

const PHOTON_DEFAULT_URL = "https://photon.komoot.io";
const OVERPASS_DEFAULT_URL = "https://overpass-api.de/api/interpreter";
const VALHALLA_DEVELOPMENT_URL = "https://valhalla1.openstreetmap.de";
const BANGKOK_CENTER = { latitude: 13.7563, longitude: 100.5018 };
const BANGKOK_BOUNDS = { south: 13.49, west: 100.32, north: 14.02, east: 100.95 };
const MAP_CATEGORIES = [
  "Hotels",
  "Restaurants",
  "Hospitals",
  "Pharmacies",
  "Shopping",
  "Parks",
  "Temples",
  "Attractions",
  "Metro stations",
] as const;

export type MapCategory = (typeof MAP_CATEGORIES)[number];
export type MapNearbyCategory = MapCategory | "all";
export type RouteCoordinates = [number, number];
export type MapProviderReadinessStatus = "configured" | "public-default" | "not-configured";

export function getMapProviderReadiness(environment: NodeJS.ProcessEnv = process.env) {
  const endpointFor = (key: string) => {
    const raw = environment[key]?.trim();
    if (!raw) return { configured: false, valid: true, hostname: null };
    try {
      const url = new URL(raw);
      return {
        configured: true,
        valid: ["http:", "https:"].includes(url.protocol) && !url.username && !url.password,
        hostname: url.hostname.toLowerCase(),
      };
    } catch {
      return { configured: true, valid: false, hostname: null };
    }
  };
  const photon = endpointFor("PHOTON_BASE_URL");
  const overpass = endpointFor("OVERPASS_BASE_URL");
  const valhalla = endpointFor("VALHALLA_BASE_URL");
  const motis = endpointFor("MOTIS_BASE_URL");
  const photonIsShared = !photon.configured || photon.hostname === "photon.komoot.io";
  const overpassIsShared = !overpass.configured
    || ["overpass-api.de", "overpass.kumi.systems", "overpass.nchc.org.tw"].includes(overpass.hostname ?? "");
  const valhallaIsShared = ["valhalla1.openstreetmap.de", "valhalla1.openstreetmap.fr"].includes(valhalla.hostname ?? "");
  const motisIsShared = motis.hostname === "transitous.org" || Boolean(motis.hostname?.endsWith(".transitous.org"));
  const services = [
    {
      id: "photon" as const,
      name: "Photon location search",
      status: !photon.valid ? "not-configured" as const : photonIsShared ? "public-default" as const : "configured" as const,
      productionReady: photon.valid && !photonIsShared,
      detail: !photon.valid
        ? "The configured Photon endpoint is invalid. Use an HTTP or HTTPS URL without embedded credentials."
        : !photonIsShared
          ? "A custom Photon endpoint is configured. This check does not test reachability."
          : "Using the shared public Photon service; suitable for light testing, not guaranteed for production traffic.",
    },
    {
      id: "overpass" as const,
      name: "OpenStreetMap nearby places",
      status: !overpass.valid ? "not-configured" as const : overpassIsShared ? "public-default" as const : "configured" as const,
      productionReady: overpass.valid && !overpassIsShared,
      detail: !overpass.valid
        ? "The configured Overpass endpoint is invalid. Use an HTTP or HTTPS URL without embedded credentials."
        : !overpassIsShared
          ? "A custom Overpass endpoint is configured. This check does not test reachability."
          : "Using a shared public Overpass service; rate limits and availability are provider-controlled.",
    },
    {
      id: "valhalla" as const,
      name: "Driving and walking routes",
      status: !valhalla.configured || !valhalla.valid
        ? "not-configured" as const
        : valhallaIsShared ? "public-default" as const : "configured" as const,
      productionReady: valhalla.configured && valhalla.valid && !valhallaIsShared,
      detail: !valhalla.configured
        ? "No Valhalla service is configured; production driving and walking routes return unavailable."
        : !valhalla.valid
          ? "The configured Valhalla endpoint is invalid. Use an HTTP or HTTPS URL without embedded credentials."
          : valhallaIsShared
            ? "The configured address is a public demo. Use a custom Valhalla service for production."
            : "A custom Valhalla endpoint is configured. Test it with real Bangkok routes before relying on it.",
    },
    {
      id: "motis" as const,
      name: "Scheduled public transport",
      status: !motis.configured || !motis.valid
        ? "not-configured" as const
        : motisIsShared ? "public-default" as const : "configured" as const,
      productionReady: motis.configured && motis.valid && !motisIsShared,
      detail: !motis.configured
        ? "No MOTIS service is configured; scheduled transit routing stays unavailable."
        : !motis.valid
          ? "The configured MOTIS endpoint is invalid. Use an HTTP or HTTPS URL without embedded credentials."
          : motisIsShared
            ? "The configured address is a shared MOTIS service. Configure a custom service before production use."
            : "A custom MOTIS endpoint is configured. Its feed import and service coverage must be verified separately.",
    },
  ];
  return {
    checkedAt: new Date().toISOString(),
    readyForProduction: services.every((service) => service.productionReady),
    services,
    transitFeedNotice: "The official OTP Namtang GTFS source was inspected for Bangkok rail coverage. The MOTIS host must import a current validated feed; the feed source alone does not prove the hosted timetable is ready.",
  };
}

export class MapProviderError extends Error {
  readonly statusCode: number;
  readonly upstreamStatus?: number;

  constructor(
    message: string,
    statusCode: number,
    upstreamStatus?: number,
  ) {
    super(message);
    this.name = "MapProviderError";
    this.statusCode = statusCode;
    this.upstreamStatus = upstreamStatus;
  }
}

type PhotonFeature = {
  id?: string | number;
  properties?: Record<string, unknown>;
  geometry?: { coordinates?: unknown };
};

type PhotonResponse = { features?: PhotonFeature[] };
type OverpassElement = {
  id?: number;
  type?: string;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

type ValhallaSummary = { length?: number; time?: number };
type ValhallaTrip = {
  status?: number;
  status_message?: string;
  summary?: ValhallaSummary;
  legs?: Array<{
    shape?: string;
    summary?: ValhallaSummary;
    maneuvers?: Array<{ instruction?: string }>;
  }>;
};
type ValhallaResponse = {
  trip?: ValhallaTrip;
  alternates?: Array<{ trip?: ValhallaTrip }>;
};

type MotisPlace = { name?: string; lat?: number; lon?: number };
type MotisLeg = {
  mode?: string;
  from?: MotisPlace;
  to?: MotisPlace;
  duration?: number;
  distance?: number;
  startTime?: string;
  endTime?: string;
  routeShortName?: string;
  routeLongName?: string;
  displayName?: string;
  routeColor?: string;
  legGeometry?: { points?: string; precision?: number };
};
type MotisPlanResponse = {
  itineraries?: Array<{
    duration?: number;
    transfers?: number;
    startTime?: string;
    endTime?: string;
    legs?: MotisLeg[];
  }>;
};

const searchCache = new Map<string, { expiresAt: number; staleUntil: number; results: MapLocation[] }>();
const nearbyCache = new Map<string, { expiresAt: number; places: MapNearbyPlace[] }>();
const bangkokPlacesCache = new Map<string, { expiresAt: number; staleUntil: number; places: MapNearbyPlace[] }>();
const routeCache = new Map<string, { expiresAt: number; response: MapRouteResponse }>();
const CACHE_LIMIT = 200;
const SEARCH_TTL_MS = 10 * 60_000;
const SEARCH_STALE_GRACE_MS = 60 * 60_000;
const NEARBY_TTL_MS = 2 * 60_000;
const BANGKOK_PLACES_TTL_MS = 20 * 60_000;
const BANGKOK_PLACES_STALE_GRACE_MS = 6 * 60 * 60_000;
const ROUTE_TTL_MS = 5 * 60_000;
const PROVIDER_TIMEOUT_MS = 15_000;

function boundedCacheSet<Entry extends { expiresAt: number }>(
  cache: Map<string, Entry>,
  key: string,
  entry: Entry,
): void {
  if (cache.size >= CACHE_LIMIT && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, entry);
}

async function fetchJson<T>(url: URL, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
    });
    if (!response.ok) {
      throw new MapProviderError("The map data provider returned an error.", 502, response.status);
    }
    return await response.json() as T;
  } catch (error) {
    if (error instanceof MapProviderError) throw error;
    if (controller.signal.aborted) {
      throw new MapProviderError("The map data provider took too long to respond.", 502);
    }
    throw new MapProviderError("The map data provider could not be reached.", 502);
  } finally {
    clearTimeout(timeout);
  }
}

function providerBaseUrl(configured: string | undefined, fallback: string, label: string): URL {
  const raw = configured?.trim() || fallback;
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      throw new Error("invalid provider URL");
    }
    return url;
  } catch {
    throw new MapProviderError(`${label} service URL is invalid.`, 503);
  }
}

function photonBaseUrl(): URL {
  return providerBaseUrl(process.env.PHOTON_BASE_URL, PHOTON_DEFAULT_URL, "Photon");
}

function preferOverpassPrimary(): boolean {
  return process.env.OVERPASS_PREFER_OVERPASS?.trim().toLowerCase() === "true";
}

function photonEndpoint(path: "api/" | "reverse"): URL {
  const base = photonBaseUrl();
  const basePath = base.pathname.replace(/\/+$/, "");
  const endpointPath = basePath.endsWith("/api")
    ? (path === "api/" ? `${basePath}/` : `${basePath.slice(0, -4)}/reverse`)
    : `${basePath}/${path}`;
  return new URL(endpointPath.replace(/\/{2,}/g, "/"), base.origin);
}

function toPhotonFeatureLocation(feature: PhotonFeature, index: number): MapLocation | null {
  const properties = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = Number(coordinates[0]);
  const latitude = Number(coordinates[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;

  const rawName = properties.name ?? properties["name:en"] ?? properties["name:th"];
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) return null;
  const addressParts = [
    properties.housenumber,
    properties.street,
    properties.district,
    properties.city,
    properties.state,
    properties.country,
  ].filter((part): part is string => typeof part === "string" && part.trim().length > 0);
  const category = mapCategoryFromOsm(
    typeof properties.osm_key === "string" ? properties.osm_key : "",
    typeof properties.osm_value === "string" ? properties.osm_value : "",
  );
  const id = `${String(properties.osm_type ?? "osm")}-${String(feature.id ?? index)}`;
  const extent = properties.extent;
  let bounds: number[][] | undefined;
  if (Array.isArray(extent) && extent.length === 4) {
    const [west, south, east, north] = extent.map(Number);
    if ([west, south, east, north].every(Number.isFinite)) {
      bounds = [[south, west], [north, east]];
    }
  }
  return {
    id: `photon-${id}`,
    name,
    address: addressParts.join(", ") || name,
    category,
    latitude,
    longitude,
    ...(bounds ? { bounds } : {}),
  };
}

export function mapCategoryFromOsm(key: string, value: string): string {
  const v = value.toLowerCase();
  if (key === "tourism" && /hotel|hostel|guest_house|motel|resort|apartment/.test(v)) return "Hotels";
  if (key === "amenity" && /restaurant|cafe|fast_food|food_court|bar/.test(v)) return "Restaurants";
  if (key === "amenity" && /hospital|clinic|doctors/.test(v)) return "Hospitals";
  if (key === "amenity" && v === "pharmacy") return "Pharmacies";
  if (key === "shop" || (key === "amenity" && /marketplace|supermarket/.test(v))) return "Shopping";
  if (key === "leisure" && /park|garden/.test(v)) return "Parks";
  if (key === "amenity" && v === "place_of_worship") return "Temples";
  if ((key === "railway" && /station|halt|tram_stop/.test(v))
    || (key === "building" && /train_station/.test(v))
    || (key === "public_transport" && /station|platform/.test(v))) return "Metro stations";
  if (key === "tourism" || key === "historic") return "Attractions";
  return [key, value].filter(Boolean).join(": ") || "place";
}

function categoryMatches(location: MapLocation, category: string | undefined): boolean {
  if (!category) return true;
  if (location.category === category) return true;
  if (category === "Hotels") return /hotel|hostel|guest house|motel|resort|accommodation/i.test(location.category);
  if (category === "Restaurants") return /restaurant|cafe|food|bar/i.test(location.category);
  return false;
}

export async function searchMapLocations(params: {
  query: string;
  scope?: "worldwide" | "bangkok";
  latitude?: number;
  longitude?: number;
  language?: string;
  category?: string;
}): Promise<{ data: MapLocation[]; stale: boolean }> {
  const query = params.query.trim().replace(/\s+/g, " ");
  const language = (params.language || "en").slice(0, 16);
  const cacheKey = [
    query.toLocaleLowerCase(),
    params.scope ?? "worldwide",
    params.latitude?.toFixed(3) ?? "",
    params.longitude?.toFixed(3) ?? "",
    language,
    params.category ?? "",
  ].join("|");
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { data: cached.results, stale: false };

  const endpoint = photonEndpoint("api/");
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("limit", "8");
  endpoint.searchParams.set("lang", language);
  const center = {
    latitude: params.latitude ?? BANGKOK_CENTER.latitude,
    longitude: params.longitude ?? BANGKOK_CENTER.longitude,
  };
  endpoint.searchParams.set("lat", String(center.latitude));
  endpoint.searchParams.set("lon", String(center.longitude));
  if (params.scope === "bangkok") {
    endpoint.searchParams.set("bbox", [
      BANGKOK_BOUNDS.west,
      BANGKOK_BOUNDS.south,
      BANGKOK_BOUNDS.east,
      BANGKOK_BOUNDS.north,
    ].join(","));
  }
  try {
    const payload = await fetchJson<PhotonResponse>(endpoint, {
      headers: { "Accept-Language": language },
    });
    const results = (payload.features ?? [])
      .map(toPhotonFeatureLocation)
      .filter((location): location is MapLocation => Boolean(location && categoryMatches(location, params.category)));
    const expiresAt = Date.now() + SEARCH_TTL_MS;
    boundedCacheSet(searchCache, cacheKey, {
      expiresAt,
      staleUntil: expiresAt + SEARCH_STALE_GRACE_MS,
      results,
    });
    return { data: results, stale: false };
  } catch (error) {
    if (cached && cached.staleUntil > Date.now()) return { data: cached.results, stale: true };
    throw error;
  }
}

export async function reverseGeocodeMapLocation(
  latitude: number,
  longitude: number,
  language = "en",
): Promise<MapLocation> {
  const endpoint = photonEndpoint("reverse");
  endpoint.searchParams.set("lat", String(latitude));
  endpoint.searchParams.set("lon", String(longitude));
  endpoint.searchParams.set("lang", language);
  const payload = await fetchJson<PhotonResponse>(endpoint, {
    headers: { "Accept-Language": language },
  });
  const location = payload.features?.map(toPhotonFeatureLocation).find((item) => item !== null);
  if (!location) throw new MapProviderError("No mapped address was found at this point.", 502);
  return location;
}

function osmFilters(category: MapNearbyCategory): string[] {
  const filters: Record<MapCategory, string[]> = {
    Hotels: ['[tourism~"hotel|hostel|guest_house|motel|resort|apartment"]'],
    Restaurants: ['[amenity~"restaurant|cafe|fast_food|food_court"]'],
    Hospitals: ['[amenity~"hospital|clinic|doctors"]'],
    Pharmacies: ['[amenity=pharmacy]'],
    Shopping: ['[shop~"mall|department_store|supermarket"]', '[amenity=marketplace]'],
    Parks: ['[leisure~"park|garden"]'],
    Temples: ['[amenity=place_of_worship]'],
    Attractions: ['[tourism~"attraction|museum|zoo|gallery|theme_park"]', '[historic]'],
    "Metro stations": ['[railway~"station|subway|halt"]', '[public_transport=station]'],
  };
  const categories = category === "all" ? MAP_CATEGORIES : [category];
  return [...new Set(categories.flatMap((item) => filters[item]))];
}

async function photonStationFallback(): Promise<MapNearbyPlace[]> {
  const queries = ["BTS station", "MRT station", "Airport Rail Link station"];
  const results = await Promise.allSettled(queries.map(async (query) => {
    const endpoint = photonEndpoint("api/");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("limit", "100");
    endpoint.searchParams.set("lang", "en");
    endpoint.searchParams.set("lat", String(BANGKOK_CENTER.latitude));
    endpoint.searchParams.set("lon", String(BANGKOK_CENTER.longitude));
    endpoint.searchParams.set("bbox", [
      BANGKOK_BOUNDS.west,
      BANGKOK_BOUNDS.south,
      BANGKOK_BOUNDS.east,
      BANGKOK_BOUNDS.north,
    ].join(","));
    const payload = await fetchJson<PhotonResponse>(endpoint, { headers: { "Accept-Language": "en" } });
    return (payload.features ?? []).flatMap((feature, index): MapNearbyPlace[] => {
      const location = toPhotonFeatureLocation(feature, index);
      if (!location || location.category !== "Metro stations"
        || location.latitude < BANGKOK_BOUNDS.south || location.latitude > BANGKOK_BOUNDS.north
        || location.longitude < BANGKOK_BOUNDS.west || location.longitude > BANGKOK_BOUNDS.east) return [];
      return [{
        id: location.id,
        name: location.name,
        ...(location.address ? { address: location.address } : {}),
        category: "Metro stations",
        description: "Station search result from Photon using OpenStreetMap data.",
        latitude: location.latitude,
        longitude: location.longitude,
        source: "OpenStreetMap",
      }];
    });
  }));
  const places = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  if (places.length === 0) throw new MapProviderError("Photon could not find Bangkok station results.", 502);
  return [...new Map(places.map((place) => [place.id, place])).values()];
}

const PHOTON_NEARBY_TERMS: Record<MapCategory, string[]> = {
  Hotels: ["hotel", "hostel"],
  Restaurants: ["restaurant", "cafe"],
  Hospitals: ["hospital", "clinic"],
  Pharmacies: ["pharmacy"],
  Shopping: ["shopping mall", "market"],
  Parks: ["park"],
  Temples: ["temple"],
  Attractions: ["attraction", "museum"],
  "Metro stations": ["BTS station", "MRT station", "Airport Rail Link station"],
};

async function photonNearbyFallback(
  latitude: number,
  longitude: number,
  category: MapNearbyCategory,
  radiusMeters: number,
): Promise<MapNearbyPlace[]> {
  const latitudeDelta = radiusMeters / 111_320;
  const longitudeDelta = radiusMeters / (111_320 * Math.max(0.1, Math.cos(latitude * Math.PI / 180)));
  const bbox = [
    longitude - longitudeDelta,
    latitude - latitudeDelta,
    longitude + longitudeDelta,
    latitude + latitudeDelta,
  ].join(",");
  const queries = category === "all"
    ? MAP_CATEGORIES.map((item) => PHOTON_NEARBY_TERMS[item][0])
    : PHOTON_NEARBY_TERMS[category];
  const results = await Promise.allSettled(queries.map(async (query) => {
    const endpoint = photonEndpoint("api/");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("limit", category === "all" ? "20" : "50");
    endpoint.searchParams.set("lang", "en");
    endpoint.searchParams.set("lat", String(latitude));
    endpoint.searchParams.set("lon", String(longitude));
    endpoint.searchParams.set("bbox", bbox);
    const payload = await fetchJson<PhotonResponse>(endpoint, { headers: { "Accept-Language": "en" } });
    return (payload.features ?? []).flatMap((feature, index): MapNearbyPlace[] => {
      const location = toPhotonFeatureLocation(feature, index);
      if (!location || !MAP_CATEGORIES.includes(location.category as MapCategory)
        || (category !== "all" && location.category !== category)
        || greatCircleDistanceMeters([latitude, longitude], [location.latitude, location.longitude]) > radiusMeters) return [];
      return [{
        id: location.id,
        name: location.name,
        ...(location.address ? { address: location.address } : {}),
        category: location.category as MapCategory,
        description: "OpenStreetMap search result via Photon; results may be incomplete.",
        latitude: location.latitude,
        longitude: location.longitude,
        source: "OpenStreetMap",
      }];
    });
  }));
  const places = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  if (places.length === 0) throw new MapProviderError("Photon could not find nearby place results.", 502);
  return [...new Map(places.map((place) => [place.id, place])).values()].slice(0, 120);
}

function inferNearbyCategory(tags: Record<string, string>, requested: MapNearbyCategory): MapCategory {
  if (requested !== "all") return requested;
  const keyValues = Object.entries(tags).map(([key, value]) => `${key} ${value}`).join(" ").toLowerCase();
  if (/tourism (hotel|hostel|guest_house|motel|resort|apartment)/.test(keyValues)) return "Hotels";
  if (/amenity (restaurant|cafe|fast_food|food_court)/.test(keyValues)) return "Restaurants";
  if (/amenity (hospital|clinic|doctors)/.test(keyValues)) return "Hospitals";
  if (/amenity pharmacy/.test(keyValues)) return "Pharmacies";
  if (/shop |amenity marketplace/.test(keyValues)) return "Shopping";
  if (/leisure (park|garden)/.test(keyValues)) return "Parks";
  if (/amenity place_of_worship/.test(keyValues)) return "Temples";
  if (/railway (station|subway|halt)|public_transport station/.test(keyValues)) return "Metro stations";
  return "Attractions";
}

function greatCircleDistanceMeters(a: RouteCoordinates, b: RouteCoordinates): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const [aLat, aLon] = a;
  const [bLat, bLon] = b;
  const dLat = radians(bLat - aLat);
  const dLon = radians(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export async function searchNearbyMapPlaces(
  latitude: number,
  longitude: number,
  category: MapNearbyCategory,
  radiusMeters = 5_000,
): Promise<MapNearbyPlace[]> {
  const key = `${category}:${latitude.toFixed(3)}:${longitude.toFixed(3)}:${radiusMeters}`;
  const cached = nearbyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.places;

  let photonFallbackAttempted = false;
  if (!preferOverpassPrimary()) {
    photonFallbackAttempted = true;
    try {
      const places = await photonNearbyFallback(latitude, longitude, category, radiusMeters);
      if (places.length > 0) {
        boundedCacheSet(nearbyCache, key, { expiresAt: Date.now() + NEARBY_TTL_MS, places });
        return places;
      }
    } catch {
      // If Photon has no result or is unavailable, continue to Overpass.
    }
  }

  const filters = osmFilters(category);
  const query = [
    "[out:json][timeout:12];",
    "(",
    ...filters.map((filter) => `nwr(around:${radiusMeters},${latitude},${longitude})${filter};`),
    ");",
    "out center tags 160;",
  ].join("\n");
  const base = providerBaseUrl(process.env.OVERPASS_BASE_URL, OVERPASS_DEFAULT_URL, "OpenStreetMap nearby");
  const endpoint = base.pathname.endsWith("/interpreter")
    ? base
    : new URL("/api/interpreter", base);
  let payload: { elements?: OverpassElement[] };
  try {
    payload = await fetchJson<{ elements?: OverpassElement[] }>(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent": "BangkokTransitGuide/1.0",
      },
      body: new URLSearchParams({ data: query }).toString(),
    });
  } catch (error) {
    if (photonFallbackAttempted) throw error;
    const places = await photonNearbyFallback(latitude, longitude, category, radiusMeters);
    if (places.length === 0) throw error;
    boundedCacheSet(nearbyCache, key, { expiresAt: Date.now() + NEARBY_TTL_MS, places });
    return places;
  }
  const places = (payload.elements ?? []).flatMap((element): MapNearbyPlace[] => {
    const tags = element.tags ?? {};
    const name = tags.name?.trim() || tags["name:en"]?.trim() || tags["name:th"]?.trim();
    const point = element.center ?? element;
    const lat = Number(point.lat);
    const lon = Number(point.lon);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)
      || Math.abs(lat) > 90 || Math.abs(lon) > 180
      || greatCircleDistanceMeters([latitude, longitude], [lat, lon]) > radiusMeters) return [];
    const address = [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"],
      tags["addr:city"],
    ].filter(Boolean).join(", ");
    const placeCategory = inferNearbyCategory(tags, category);
    return [{
      id: `osm-${element.type ?? "node"}-${element.id ?? `${lat.toFixed(5)}-${lon.toFixed(5)}`}`,
      name,
      ...(address ? { address } : {}),
      category: placeCategory,
      description: [tags.amenity, tags.tourism, tags.shop, tags.railway].find(Boolean) ?? placeCategory,
      latitude: lat,
      longitude: lon,
      source: "OpenStreetMap",
    }];
  });
  const uniquePlaces = [...new Map(places.map((place) => [place.id, place])).values()]
    .slice(0, 120);
  boundedCacheSet(nearbyCache, key, { expiresAt: Date.now() + NEARBY_TTL_MS, places: uniquePlaces });
  return uniquePlaces;
}

export async function getBangkokMapPlaces(
  category: MapNearbyCategory = "all",
): Promise<{ data: MapNearbyPlace[]; stale: boolean }> {
  const key = category;
  const cached = bangkokPlacesCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return { data: cached.places, stale: false };
  const staleCacheResult = () => (
    cached && cached.staleUntil > Date.now()
      ? { data: cached.places, stale: true }
      : null
  );

  if (category === "Metro stations" && !preferOverpassPrimary()) {
    try {
      const places = await photonStationFallback();
      if (places.length > 0) {
        const expiresAt = Date.now() + BANGKOK_PLACES_TTL_MS;
        boundedCacheSet(bangkokPlacesCache, key, {
          expiresAt,
          staleUntil: expiresAt + BANGKOK_PLACES_STALE_GRACE_MS,
          places,
        });
        return { data: places, stale: false };
      }
    } catch {
      // If Photon is unavailable, try the configured public Overpass endpoint below.
    }
  }

  const filters = osmFilters(category).map((filter) => (
    `nwr${filter}(${BANGKOK_BOUNDS.south},${BANGKOK_BOUNDS.west},${BANGKOK_BOUNDS.north},${BANGKOK_BOUNDS.east});`
  ));
  const query = [
    "[out:json][timeout:12];(",
    ...filters,
    ");",
    "out center tags 500;",
  ].join("\n");
  const base = providerBaseUrl(process.env.OVERPASS_BASE_URL, OVERPASS_DEFAULT_URL, "OpenStreetMap places");
  const endpoint = base.pathname.endsWith("/interpreter") ? base : new URL("/api/interpreter", base);
  let payload: { elements?: OverpassElement[] };
  try {
    payload = await fetchJson<{ elements?: OverpassElement[] }>(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent": "BangkokTransitGuide/1.0",
      },
      body: new URLSearchParams({ data: query }).toString(),
    });
  } catch (error) {
    if (category !== "Metro stations") {
      const stale = staleCacheResult();
      if (stale) return stale;
      throw error;
    }
    try {
      const places = await photonStationFallback();
      if (places.length > 0) {
        const expiresAt = Date.now() + BANGKOK_PLACES_TTL_MS;
        boundedCacheSet(bangkokPlacesCache, key, {
          expiresAt,
          staleUntil: expiresAt + BANGKOK_PLACES_STALE_GRACE_MS,
          places,
        });
        return { data: places, stale: false };
      }
    } catch (fallbackError) {
      const stale = staleCacheResult();
      if (stale) return stale;
      throw fallbackError;
    }
    const stale = staleCacheResult();
    if (stale) return stale;
    throw error;
  }
  const places = (payload.elements ?? []).flatMap((element): MapNearbyPlace[] => {
    const tags = element.tags ?? {};
    const name = tags["name:en"]?.trim() || tags.int_name?.trim() || tags.name?.trim();
    const point = element.center ?? element;
    const latitude = Number(point.lat);
    const longitude = Number(point.lon);
    if (!name || !/\p{Script=Latin}/u.test(name)
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < BANGKOK_BOUNDS.south || latitude > BANGKOK_BOUNDS.north
      || longitude < BANGKOK_BOUNDS.west || longitude > BANGKOK_BOUNDS.east) return [];
    const address = tags["addr:full"]?.trim() || [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"],
      tags["addr:city"],
    ].filter(Boolean).join(", ");
    return [{
      id: `osm-${element.type ?? "node"}-${element.id ?? `${latitude.toFixed(5)}-${longitude.toFixed(5)}`}`,
      name,
      ...(address ? { address } : {}),
      category: inferNearbyCategory(tags, category),
      description: [tags.amenity, tags.tourism, tags.shop, tags.railway].find(Boolean) ?? category,
      latitude,
      longitude,
      source: "OpenStreetMap",
    }];
  });
  const uniquePlaces = [...new Map(places.map((place) => [place.id, place])).values()];
  const expiresAt = Date.now() + BANGKOK_PLACES_TTL_MS;
  boundedCacheSet(bangkokPlacesCache, key, {
    expiresAt,
    staleUntil: expiresAt + BANGKOK_PLACES_STALE_GRACE_MS,
    places: uniquePlaces,
  });
  return { data: uniquePlaces, stale: false };
}

function decodePolyline(encoded: string, precision = 6): RouteCoordinates[] {
  const coordinates: RouteCoordinates[] = [];
  const factor = 10 ** precision;
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  const nextDelta = () => {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      if (index >= encoded.length || shift > 30) throw new Error("Invalid encoded route geometry.");
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error("Invalid encoded route geometry.");
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return (result & 1) ? ~(result >> 1) : (result >> 1);
  };

  while (index < encoded.length) {
    latitude += nextDelta();
    longitude += nextDelta();
    const point: RouteCoordinates = [latitude / factor, longitude / factor];
    if (Math.abs(point[0]) > 90 || Math.abs(point[1]) > 180) {
      throw new Error("Route geometry contains coordinates outside the world.");
    }
    coordinates.push(point);
  }
  return coordinates;
}

export function decodeValhallaPolyline(encoded: string): RouteCoordinates[] {
  return decodePolyline(encoded, 6);
}

function valhallaBaseUrl(): URL {
  const configured = process.env.VALHALLA_BASE_URL?.trim();
  if (!configured && process.env.NODE_ENV === "production") {
    throw new MapProviderError("Valhalla is not configured for production. Set a private VALHALLA_BASE_URL.", 503);
  }
  const base = providerBaseUrl(configured, VALHALLA_DEVELOPMENT_URL, "Valhalla");
  if (process.env.NODE_ENV === "production"
    && ["valhalla1.openstreetmap.de", "valhalla1.openstreetmap.fr"].includes(base.hostname.toLowerCase())) {
    throw new MapProviderError("The public Valhalla demo cannot be used for production. Configure a private VALHALLA_BASE_URL.", 503);
  }
  return base;
}

function normalizeValhallaTrip(trip: ValhallaTrip | undefined, index: number): MapRouteAlternative | null {
  if (!trip || (trip.status !== undefined && trip.status !== 0)) return null;
  const legs = trip.legs ?? [];
  const coordinates = legs.flatMap((leg, legIndex) => {
    if (!leg.shape) return [];
    const points = decodeValhallaPolyline(leg.shape);
    return legIndex === 0 ? points : points.slice(1);
  });
  const lengthKm = trip.summary?.length;
  const durationSeconds = trip.summary?.time;
  if (coordinates.length < 2 || !Number.isFinite(lengthKm) || !Number.isFinite(durationSeconds)
    || lengthKm! < 0 || durationSeconds! < 0) return null;
  const steps = legs.flatMap((leg) => leg.maneuvers ?? [])
    .map((maneuver) => maneuver.instruction?.trim())
    .filter((instruction): instruction is string => Boolean(instruction));
  return {
    id: `valhalla-${index + 1}`,
    distanceMeters: lengthKm! * 1000,
    durationSeconds: durationSeconds!,
    coordinates,
    steps,
  };
}

export async function calculateValhallaRoute(
  request: MapRouteRequest,
  mode: "driving" | "walking",
): Promise<MapRouteResponse> {
  const key = `${mode}:${request.origin.latitude.toFixed(5)},${request.origin.longitude.toFixed(5)}:${request.destination.latitude.toFixed(5)},${request.destination.longitude.toFixed(5)}`;
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.response;

  const base = valhallaBaseUrl();
  const endpoint = new URL("/route", base);
  const providerRequest = {
    locations: [
      { lat: request.origin.latitude, lon: request.origin.longitude },
      { lat: request.destination.latitude, lon: request.destination.longitude },
    ],
    costing: mode === "driving" ? "auto" : "pedestrian",
    units: "kilometers",
    alternates: 2,
  };
  endpoint.searchParams.set("json", JSON.stringify(providerRequest));
  let payload: ValhallaResponse;
  try {
    payload = await fetchJson<ValhallaResponse>(endpoint);
  } catch (error) {
    if (error instanceof MapProviderError) throw error;
    throw new MapProviderError("Valhalla could not calculate this route.", 502);
  }
  const candidates = [
    payload.trip,
    ...(payload.alternates ?? []).map((alternate) => alternate.trip),
  ];
  const alternatives = candidates
    .map(normalizeValhallaTrip)
    .filter((route): route is MapRouteAlternative => Boolean(route))
    .slice(0, 3);
  if (!alternatives.length) {
    throw new MapProviderError("Valhalla did not find a connected route for these locations.", 502);
  }
  const response: MapRouteResponse = {
    provider: "valhalla",
    alternatives,
    dataNotice: "Road distances and travel times are estimates from the OpenStreetMap road network, not live traffic.",
  };
  boundedCacheSet(routeCache, key, { expiresAt: Date.now() + ROUTE_TTL_MS, response });
  return response;
}

function validMotisBaseUrl(): URL {
  const configured = process.env.MOTIS_BASE_URL?.trim();
  if (!configured) {
    throw new MapProviderError("Transit routing needs a privately hosted MOTIS service. No transit route has been guessed.", 503);
  }
  const base = providerBaseUrl(configured, configured, "MOTIS");
  if (/(\.|^)transitous\.org$/i.test(base.hostname)) {
    throw new MapProviderError("Transitous public routing is not available for commercial use. Configure your own MOTIS service.", 503);
  }
  return base;
}

function normalizeMotisItinerary(
  itinerary: NonNullable<MotisPlanResponse["itineraries"]>[number],
  index: number,
): MapRouteAlternative | null {
  const legs = itinerary.legs ?? [];
  const transitLegs: MapTransitLeg[] = [];
  const coordinates: RouteCoordinates[] = [];
  const steps: string[] = [];
  let walkingDurationSeconds = 0;
  let geometryDistanceMeters = 0;
  let waitingDurationSeconds = 0;
  let previousLegEndTime: number | null = null;
  for (const leg of legs) {
    const fromName = leg.from?.name?.trim();
    const toName = leg.to?.name?.trim();
    if (!fromName || !toName) continue;
    const mode = (leg.mode ?? "TRANSIT").toUpperCase();
    const isTransitLeg = mode !== "WALK";
    const routeName = leg.displayName?.trim() || leg.routeShortName?.trim() || leg.routeLongName?.trim() || null;
    const lineColor = leg.routeColor && /^[0-9a-f]{6}$/i.test(leg.routeColor)
      ? `#${leg.routeColor}`
      : null;
    transitLegs.push({
      mode,
      fromName,
      toName,
      routeName: isTransitLeg ? routeName : null,
      lineColor: isTransitLeg ? lineColor : null,
      departureTime: leg.startTime ?? "",
      arrivalTime: leg.endTime ?? "",
      ...(Number.isFinite(leg.distance) && leg.distance! >= 0 ? { distanceMeters: leg.distance } : {}),
      ...(Number.isFinite(leg.duration) && leg.duration! >= 0 ? { durationSeconds: leg.duration } : {}),
    });
    if (mode === "WALK" && Number.isFinite(leg.duration) && leg.duration! >= 0) {
      walkingDurationSeconds += leg.duration!;
    }
    const legStartTime = leg.startTime ? Date.parse(leg.startTime) : Number.NaN;
    const legEndTime = leg.endTime ? Date.parse(leg.endTime) : Number.NaN;
    if (Number.isFinite(legStartTime) && previousLegEndTime !== null && legStartTime > previousLegEndTime) {
      waitingDurationSeconds += (legStartTime - previousLegEndTime) / 1000;
    }
    if (Number.isFinite(legEndTime)) previousLegEndTime = legEndTime;
    if (isTransitLeg && routeName) {
      steps.push(`Take ${routeName} from ${fromName} to ${toName}.`);
    } else {
      steps.push(`Walk from ${fromName} to ${toName}.`);
    }
    if (leg.legGeometry?.points) {
      const points = decodePolyline(leg.legGeometry.points, leg.legGeometry.precision ?? 6);
      for (let pointIndex = 1; pointIndex < points.length; pointIndex += 1) {
        const [lat1, lon1] = points[pointIndex - 1];
        const [lat2, lon2] = points[pointIndex];
        const radians = Math.PI / 180;
        const dLat = (lat2 - lat1) * radians;
        const dLon = (lon2 - lon1) * radians;
        const a = Math.sin(dLat / 2) ** 2
          + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLon / 2) ** 2;
        geometryDistanceMeters += 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }
      coordinates.push(...(coordinates.length ? points.slice(1) : points));
    }
  }
  if (coordinates.length < 2 || !Number.isFinite(itinerary.duration) || itinerary.duration! < 0) return null;
  return {
    id: `motis-${index + 1}`,
    ...(geometryDistanceMeters > 0 ? { distanceMeters: geometryDistanceMeters } : {}),
    durationSeconds: itinerary.duration!,
    coordinates,
    steps,
    transfers: Number.isInteger(itinerary.transfers) ? itinerary.transfers : undefined,
    departureTime: itinerary.startTime,
    arrivalTime: itinerary.endTime,
    ...(walkingDurationSeconds > 0 ? { walkingDurationSeconds } : {}),
    ...(waitingDurationSeconds > 0 ? { waitingDurationSeconds } : {}),
    legs: transitLegs,
  };
}

export async function calculateMotisTransitRoute(request: MapRouteRequest): Promise<MapRouteResponse> {
  const base = validMotisBaseUrl();
  const endpoint = new URL("/api/v6/plan", base);
  endpoint.searchParams.set("fromPlace", `${request.origin.latitude},${request.origin.longitude}`);
  endpoint.searchParams.set("toPlace", `${request.destination.latitude},${request.destination.longitude}`);
  endpoint.searchParams.set("time", request.departureTime ?? new Date().toISOString());
  endpoint.searchParams.set("arriveBy", String(request.arriveBy === true));
  endpoint.searchParams.set("numItineraries", "3");
  endpoint.searchParams.set("maxTransfers", "4");
  endpoint.searchParams.set("transitModes", "TRAM,SUBWAY,SUBURBAN");
  endpoint.searchParams.set("directModes", "");
  endpoint.searchParams.set("detailedLegs", "true");
  endpoint.searchParams.set("detailedTransfers", "true");
  endpoint.searchParams.set("useRoutedTransfers", "true");
  const payload = await fetchJson<MotisPlanResponse>(endpoint);
  const alternatives = (payload.itineraries ?? [])
    .slice(0, 3)
    .map(normalizeMotisItinerary)
    .filter((route): route is MapRouteAlternative => Boolean(route));
  return {
    provider: "motis",
    alternatives,
    dataNotice: "Scheduled timetable only; live delays are unavailable. Distance follows the returned route geometry, and fares are omitted unless verified.",
  };
}

export function isMapCategory(value: unknown): value is MapCategory {
  return typeof value === "string" && MAP_CATEGORIES.includes(value as MapCategory);
}

export function isNearbyCategory(value: unknown): value is MapNearbyCategory {
  return value === "all" || isMapCategory(value);
}

export function isValidCoordinate(latitude: unknown, longitude: unknown): latitude is number {
  return typeof latitude === "number" && Number.isFinite(latitude)
    && latitude >= -90 && latitude <= 90
    && typeof longitude === "number" && Number.isFinite(longitude)
    && longitude >= -180 && longitude <= 180;
}

export function parseMapSearchParams(input: Record<string, unknown>): {
  query: string;
  scope: "worldwide" | "bangkok";
  latitude?: number;
  longitude?: number;
  language: string;
  category?: string;
} | null {
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (query.length < 3 || query.length > 160) return null;
  const scope = input.scope === undefined ? "worldwide" : input.scope;
  if (scope !== "worldwide" && scope !== "bangkok") return null;
  const latitude = input.latitude === undefined ? undefined : Number(input.latitude);
  const longitude = input.longitude === undefined ? undefined : Number(input.longitude);
  if ((latitude === undefined) !== (longitude === undefined)) return null;
  if (latitude !== undefined && !isValidCoordinate(latitude, longitude)) return null;
  const language = typeof input.language === "string" ? input.language : "en";
  if (!/^[a-zA-Z-]{2,16}$/.test(language)) return null;
  const category = input.category === undefined ? undefined : input.category;
  if (category !== undefined && !isMapCategory(category)) return null;
  return {
    query,
    scope,
    ...(latitude !== undefined ? { latitude, longitude } : {}),
    language,
    ...(category ? { category } : {}),
  };
}

export function parseMapRouteRequest(input: unknown): MapRouteRequest | null {
  if (typeof input !== "object" || input === null) return null;
  const record = input as Record<string, unknown>;
  const origin = typeof record.origin === "object" && record.origin !== null
    ? record.origin as Record<string, unknown>
    : {};
  const destination = typeof record.destination === "object" && record.destination !== null
    ? record.destination as Record<string, unknown>
    : {};
  const originLatitude = Number(origin.latitude);
  const originLongitude = Number(origin.longitude);
  const destinationLatitude = Number(destination.latitude);
  const destinationLongitude = Number(destination.longitude);
  if (!isValidCoordinate(originLatitude, originLongitude)
    || !isValidCoordinate(destinationLatitude, destinationLongitude)) return null;
  const departureTime = record.departureTime;
  if (departureTime !== undefined
    && (typeof departureTime !== "string" || !Number.isFinite(Date.parse(departureTime)))) return null;
  const arriveBy = record.arriveBy;
  if (arriveBy !== undefined && typeof arriveBy !== "boolean") return null;
  return {
    origin: { latitude: originLatitude, longitude: originLongitude },
    destination: { latitude: destinationLatitude, longitude: destinationLongitude },
    ...(typeof departureTime === "string" ? { departureTime } : {}),
    ...(typeof arriveBy === "boolean" ? { arriveBy } : {}),
  };
}

export function parseNearbyMapQuery(input: Record<string, unknown>): {
  latitude: number;
  longitude: number;
  category: MapNearbyCategory;
  radiusMeters: number;
} | null {
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  const category = input.category;
  const radiusMeters = input.radiusMeters === undefined ? 5_000 : Number(input.radiusMeters);
  if (!isValidCoordinate(latitude, longitude) || !isNearbyCategory(category)
    || !Number.isInteger(radiusMeters) || radiusMeters < 100 || radiusMeters > 10_000) return null;
  return { latitude, longitude, category, radiusMeters };
}

export function parseReverseGeocodeQuery(input: Record<string, unknown>): {
  latitude: number;
  longitude: number;
  language: string;
} | null {
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  const language = typeof input.language === "string" ? input.language : "en";
  if (!isValidCoordinate(latitude, longitude) || !/^[a-zA-Z-]{2,16}$/.test(language)) return null;
  return { latitude, longitude, language };
}

