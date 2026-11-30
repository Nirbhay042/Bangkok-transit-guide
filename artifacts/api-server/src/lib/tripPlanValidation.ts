import type { TripPlan, TripPlanRequest } from "@workspace/api-zod";

export function validateGeneratedTripPlan(
  raw: unknown,
  request: TripPlanRequest,
  catalogPlaceIds: readonly string[],
  parseResponse: (input: unknown) => TripPlan,
): TripPlan {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("The AI response was not a plan object.");
  }

  const response = parseResponse({
    ...(raw as Record<string, unknown>),
    origin: request.origin,
    destinations: request.destinations,
    budgetThb: request.budgetThb,
  });
  if (response.days.length !== request.days) {
    throw new Error("The AI response did not include every requested trip day.");
  }
  if (response.days[0]?.stops[0]?.placeId !== request.origin.id) {
    throw new Error("The AI response did not begin at the selected origin.");
  }

  const allowedIds = new Set([
    ...catalogPlaceIds,
    request.origin.id,
    ...request.destinations.map((place) => place.id),
  ]);
  const includedDestinationIds = new Set<string>();
  for (const [index, day] of response.days.entries()) {
    if (day.day !== index + 1 || day.stops.length === 0) {
      throw new Error("The AI response contained an empty or out-of-order trip day.");
    }
    for (const stop of day.stops) {
      if (!allowedIds.has(stop.placeId)) {
        throw new Error("The AI response contained an unknown place.");
      }
      includedDestinationIds.add(stop.placeId);
    }
  }

  const missingDestination = request.destinations.some(
    (destination) => !includedDestinationIds.has(destination.id),
  );
  if (missingDestination) {
    throw new Error("The AI response did not include every selected destination.");
  }

  return response;
}
