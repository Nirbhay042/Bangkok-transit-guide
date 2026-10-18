export type RouteMode = 'driving' | 'walking' | 'cycling';

export type BangkokRoute = {
  mode: RouteMode;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][];
  steps: string[];
};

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
  cycling: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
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
