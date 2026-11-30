import {
  getDrivingRoute,
  getWalkingRoute,
  getTransitRoute,
} from "@workspace/api-client-react";
import type {
  MapRouteAlternative,
  MapRouteRequest,
  MapRouteResponse,
} from "@workspace/api-client-react";

export type OpenMapRouteMode = "driving" | "walking" | "transit";

export async function calculateOpenMapRoute(
  origin: [number, number],
  destination: [number, number],
  mode: OpenMapRouteMode,
  signal?: AbortSignal,
  schedule?: { time: string; arriveBy: boolean },
): Promise<MapRouteResponse> {
  const request: MapRouteRequest = {
    origin: { latitude: origin[0], longitude: origin[1] },
    destination: { latitude: destination[0], longitude: destination[1] },
    ...(mode === "transit" && schedule
      ? { departureTime: schedule.time, arriveBy: schedule.arriveBy }
      : {}),
  };
  const routeRequest = mode === "walking"
    ? getWalkingRoute
    : mode === "driving"
      ? getDrivingRoute
      : getTransitRoute;
  const response = await routeRequest(request, { signal, credentials: "include" });
  if (response.alternatives.length === 0) {
    throw new Error(mode === "transit"
      ? "MOTIS returned no scheduled public-transport journeys for this trip."
      : "No route was found between these locations.");
  }
  return response;
}

export function routeAlternativeCoordinates(
  alternative: MapRouteAlternative,
): [number, number][] {
  return alternative.coordinates.flatMap((coordinate) => {
    const [latitude, longitude] = coordinate;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
    return [[latitude, longitude] as [number, number]];
  });
}
