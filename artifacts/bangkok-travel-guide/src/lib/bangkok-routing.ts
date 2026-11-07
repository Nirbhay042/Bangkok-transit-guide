import { ensureGoogleMapsLoaded } from './google-maps-loader';

export type RouteMode = 'driving' | 'walking';

export type BangkokRoute = {
  mode: RouteMode;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][];
  steps: string[];
};

type GoogleRoutePoint = {
  lat: number | (() => number);
  lng: number | (() => number);
};

type GoogleTransitRouteResult = {
  distanceMeters?: number;
  durationMillis?: number;
  path?: GoogleRoutePoint[];
};

export type GoogleTransitMetrics = {
  distanceMeters: number;
  durationMillis: number;
  fetchedAt: string;
  source: 'live' | 'cached';
};

type GoogleRouteLocation = { lat: number; lng: number } | string;

type GoogleRoutesLibrary = {
  Route: {
    computeRoutes(request: {
      origin: GoogleRouteLocation;
      destination: GoogleRouteLocation;
      travelMode: 'TRANSIT';
      fields: Array<'path' | 'distanceMeters' | 'durationMillis'>;
    }): Promise<{ routes?: GoogleTransitRouteResult[] }>;
  };
};

let googleRoutesLibraryPromise: Promise<GoogleRoutesLibrary> | null = null;
const transitRouteCache = new Map<string, { expiresAt: number; route: Omit<BangkokRoute, 'mode'> }>();
const transitMetricsInFlight = new Map<string, Promise<GoogleTransitMetrics>>();
const TRANSIT_METRICS_CACHE_KEY = 'bangkok-guide.google-transit-metrics.v1';
const MAX_CACHED_TRANSIT_METRICS = 80;

type CachedTransitMetrics = Pick<GoogleTransitMetrics, 'distanceMeters' | 'durationMillis' | 'fetchedAt'>;

function transitMetricsKey(originStation: string, destinationStation: string) {
  return `${originStation.trim().toLocaleLowerCase()}>>${destinationStation.trim().toLocaleLowerCase()}`;
}

function readCachedTransitMetrics(key: string): CachedTransitMetrics | null {
  try {
    const cached = JSON.parse(localStorage.getItem(TRANSIT_METRICS_CACHE_KEY) ?? '{}') as Record<string, CachedTransitMetrics>;
    const result = cached[key];
    if (!result
      || !Number.isFinite(result.distanceMeters)
      || !Number.isFinite(result.durationMillis)
      || typeof result.fetchedAt !== 'string') return null;
    return result;
  } catch {
    return null;
  }
}

function saveCachedTransitMetrics(key: string, metrics: CachedTransitMetrics) {
  try {
    const cached = JSON.parse(localStorage.getItem(TRANSIT_METRICS_CACHE_KEY) ?? '{}') as Record<string, CachedTransitMetrics>;
    cached[key] = metrics;
    const trimmed = Object.fromEntries(
      Object.entries(cached)
        .filter(([, value]) => Boolean(value)
          && Number.isFinite(value.distanceMeters)
          && Number.isFinite(value.durationMillis)
          && typeof value.fetchedAt === 'string')
        .sort(([, left], [, right]) => right.fetchedAt.localeCompare(left.fetchedAt))
        .slice(0, MAX_CACHED_TRANSIT_METRICS),
    );
    localStorage.setItem(TRANSIT_METRICS_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Route and fare planning remain available if browser storage is unavailable.
  }
}

function loadGoogleRoutesLibrary(): Promise<GoogleRoutesLibrary> {
  if (googleRoutesLibraryPromise) return googleRoutesLibraryPromise;

  googleRoutesLibraryPromise = ensureGoogleMapsLoaded()
    .then(() => google.maps.importLibrary('routes') as Promise<GoogleRoutesLibrary>)
    .catch((error: unknown) => {
    googleRoutesLibraryPromise = null;
    throw error;
  });

  return googleRoutesLibraryPromise;
}

export async function fetchGoogleTransitRoute(
  origin: [number, number],
  destination: [number, number],
): Promise<Omit<BangkokRoute, 'mode'>> {
  const cacheKey = [...origin, ...destination].map((coordinate) => coordinate.toFixed(4)).join(':');
  const cached = transitRouteCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.route;

  const library = await loadGoogleRoutesLibrary();
  const { routes } = await library.Route.computeRoutes({
    origin: { lat: origin[0], lng: origin[1] },
    destination: { lat: destination[0], lng: destination[1] },
    travelMode: 'TRANSIT',
    fields: ['path', 'distanceMeters', 'durationMillis'],
  });
  const route = routes?.[0];
  const coordinates = route?.path?.map((point): [number, number] => [
    typeof point.lat === 'function' ? point.lat() : point.lat,
    typeof point.lng === 'function' ? point.lng() : point.lng,
  ]).filter(([latitude, longitude]) => Number.isFinite(latitude) && Number.isFinite(longitude));

  if (!route || !coordinates || coordinates.length < 2
    || !Number.isFinite(route.distanceMeters) || !Number.isFinite(route.durationMillis)) {
    throw new Error('Google Routes could not find a bus or train route between these locations.');
  }

  const result = {
    distanceMeters: route.distanceMeters!,
    durationSeconds: route.durationMillis! / 1000,
    coordinates,
    steps: [],
  };
  if (transitRouteCache.size >= 100) {
    const oldestKey = transitRouteCache.keys().next().value;
    if (oldestKey) transitRouteCache.delete(oldestKey);
  }
  transitRouteCache.set(cacheKey, { route: result, expiresAt: Date.now() + 60_000 });
  return result;
}

/**
 * Gets Google's current public-transit distance and total journey duration for
 * two named Bangkok stations. Results are not cached; only simultaneous
 * requests for the same pair share one billable lookup.
 */
export function fetchGoogleTransitMetrics(
  originStation: string,
  destinationStation: string,
): Promise<GoogleTransitMetrics> {
  const key = transitMetricsKey(originStation, destinationStation);
  const cachedMetrics = readCachedTransitMetrics(key);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (cachedMetrics) return Promise.resolve({ ...cachedMetrics, source: 'cached' });
    return Promise.reject(new Error('Transit distance and time are not cached for offline use.'));
  }

  const currentRequest = transitMetricsInFlight.get(key);
  if (currentRequest) return currentRequest;

  const origin = `${originStation} station, Bangkok, Thailand`;
  const destination = `${destinationStation} station, Bangkok, Thailand`;
  const request = loadGoogleRoutesLibrary().then(async (library) => {
    const { routes } = await library.Route.computeRoutes({
      origin,
      destination,
      travelMode: 'TRANSIT',
      fields: ['distanceMeters', 'durationMillis'],
    });
    const route = routes?.[0];
    if (!route || !Number.isFinite(route.distanceMeters) || !Number.isFinite(route.durationMillis)) {
      throw new Error('Google Maps could not estimate a transit journey for these stations.');
    }
    const result: GoogleTransitMetrics = {
      distanceMeters: route.distanceMeters!,
      durationMillis: route.durationMillis!,
      fetchedAt: new Date().toISOString(),
      source: 'live',
    };
    saveCachedTransitMetrics(key, result);
    return result;
  }).catch((error: unknown) => {
    if (cachedMetrics) return { ...cachedMetrics, source: 'cached' as const };
    throw error;
  });

  transitMetricsInFlight.set(key, request);
  const clearInFlightRequest = () => {
    if (transitMetricsInFlight.get(key) === request) transitMetricsInFlight.delete(key);
  };
  void request.then(clearInFlightRequest, clearInFlightRequest);
  return request;
}

type OsrmResponse = {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: [number, number][] };
    legs?: Array<{
      steps?: Array<{
        name?: string;
        maneuver?: { type?: string; modifier?: string };
      }>;
    }>;
  }>;
};

const routeServices: Record<RouteMode, string> = {
  driving: 'https://router.project-osrm.org/route/v1/driving',
  walking: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
};

export async function fetchBangkokRoute(
  origin: [number, number],
  destination: [number, number],
  mode: RouteMode,
  signal?: AbortSignal,
): Promise<BangkokRoute> {
  const [originLat, originLng] = origin;
  const [destinationLat, destinationLng] = destination;
  const coordinates = `${originLng},${originLat};${destinationLng},${destinationLat}`;
  const url = `${routeServices[mode]}/${coordinates}?overview=full&geometries=geojson&steps=true&alternatives=true`;
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`OpenStreetMap routing returned HTTP ${response.status}.`);

  const payload = await response.json() as OsrmResponse;
  const candidates = (payload.routes ?? []).filter((candidate) => Number.isFinite(candidate.distance)
    && Number.isFinite(candidate.duration)
    && (candidate.geometry?.coordinates?.length ?? 0) > 0);
  const route = candidates.reduce<typeof candidates[number] | undefined>(
    (shortest, candidate) => !shortest || candidate.distance! < shortest.distance! ? candidate : shortest,
    undefined,
  );
  const routeCoordinates = route?.geometry?.coordinates;
  if (payload.code !== 'Ok' || !route || !routeCoordinates?.length) {
    throw new Error('No route was found for these two locations in this travel mode.');
  }

  const steps = (route.legs ?? []).flatMap((leg) => leg.steps ?? [])
    .map((step) => {
      const action = step.maneuver?.modifier ?? step.maneuver?.type;
      return [action, step.name].filter(Boolean).join(' onto ');
    })
    .filter((step) => step && step !== 'arrive');

  return {
    mode,
    distanceMeters: route.distance!,
    durationSeconds: route.duration!,
    coordinates: routeCoordinates.map(([longitude, latitude]) => [latitude, longitude]),
    steps,
  };
}

export function formatRouteDistance(meters: number) {
  return meters >= 1_000 ? `${(meters / 1_000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

export function formatRouteDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} hr ${remainingMinutes} min` : `${hours} hr`;
}
