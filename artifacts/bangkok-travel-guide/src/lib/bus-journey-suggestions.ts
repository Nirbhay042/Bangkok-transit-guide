export type BusJourneyStop = {
  direction: string;
  sequence: number;
  name: string;
};

export type BusJourneyRoute = {
  code: string;
  stops: BusJourneyStop[];
};

export type BusTransferSuggestion<TRoute extends BusJourneyRoute = BusJourneyRoute> = {
  fromStop: BusJourneyStop;
  firstRoute: TRoute;
  firstDirection: string;
  firstTransferStop: BusJourneyStop;
  secondRoute: TRoute;
  secondDirection: string;
  secondTransferStop: BusJourneyStop;
  destinationStop: BusJourneyStop;
};

type DirectionRoute<TRoute extends BusJourneyRoute = BusJourneyRoute> = {
  route: TRoute;
  direction: string;
  stops: BusJourneyStop[];
};

function normalizeStopName(value: string) {
  return value.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function stopGroupName(value: string) {
  return value.replace(/\s+\([^()]*\)\s*$/, '').trim();
}

function getSearchNames(allNames: string[], selectedName: string) {
  const selectedGroup = stopGroupName(selectedName);
  const groupNames = allNames.filter((name) => stopGroupName(name) === selectedGroup);
  return groupNames.length > 1 ? groupNames : [selectedName];
}

function compareRouteCodes(left: string, right: string) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

export function findOneTransferBusJourneys<TRoute extends BusJourneyRoute>(
  routes: TRoute[],
  fromName: string,
  toName: string,
  limit = 3,
): BusTransferSuggestion<TRoute>[] {
  const allNames = [...new Set(routes.flatMap((route) => route.stops.map((stop) => stop.name)))];
  const originNames = new Set(getSearchNames(allNames, fromName).map(normalizeStopName));
  const destinationNames = new Set(getSearchNames(allNames, toName).map(normalizeStopName));
  const directedRoutes: DirectionRoute<TRoute>[] = [];

  for (const route of routes) {
    const directions = [...new Set(route.stops.map((stop) => stop.direction))];
    for (const direction of directions) {
      directedRoutes.push({
        route,
        direction,
        stops: route.stops
          .filter((stop) => stop.direction === direction)
          .slice()
          .sort((left, right) => left.sequence - right.sequence),
      });
    }
  }

  const arrivalsByStop = new Map<string, Array<{
    directedRoute: DirectionRoute<TRoute>;
    index: number;
    stop: BusJourneyStop;
  }>>();
  for (const directedRoute of directedRoutes) {
    directedRoute.stops.forEach((stop, index) => {
      const key = normalizeStopName(stop.name);
      const occurrences = arrivalsByStop.get(key) ?? [];
      occurrences.push({ directedRoute, index, stop });
      arrivalsByStop.set(key, occurrences);
    });
  }

  const suggestions = new Map<string, BusTransferSuggestion<TRoute>>();
  for (const firstLeg of directedRoutes) {
    firstLeg.stops.forEach((fromStop, fromIndex) => {
      if (!originNames.has(normalizeStopName(fromStop.name))) return;

      for (let transferIndex = fromIndex + 1; transferIndex < firstLeg.stops.length; transferIndex += 1) {
        const firstTransferStop = firstLeg.stops[transferIndex]!;
        const secondLegs = arrivalsByStop.get(normalizeStopName(firstTransferStop.name)) ?? [];
        for (const secondLeg of secondLegs) {
          if (secondLeg.directedRoute.route.code === firstLeg.route.code) continue;
          const destination = secondLeg.directedRoute.stops
            .slice(secondLeg.index + 1)
            .find((stop) => destinationNames.has(normalizeStopName(stop.name)));
          if (!destination) continue;

          const destinationIndex = secondLeg.directedRoute.stops.findIndex((stop) => stop === destination);
          const nextTransfer = secondLeg.directedRoute.stops[secondLeg.index]!;
          const suggestion: BusTransferSuggestion<TRoute> = {
            fromStop,
            firstRoute: firstLeg.route,
            firstDirection: firstLeg.direction,
            firstTransferStop,
            secondRoute: secondLeg.directedRoute.route,
            secondDirection: secondLeg.directedRoute.direction,
            secondTransferStop: nextTransfer,
            destinationStop: destination,
          };
          const signature = [
            firstLeg.route.code,
            firstLeg.direction,
            fromStop.name,
            firstTransferStop.name,
            secondLeg.directedRoute.route.code,
            secondLeg.directedRoute.direction,
            destination.name,
          ].join('|');
          const previous = suggestions.get(signature);
          const stopCount = transferIndex - fromIndex + destinationIndex - secondLeg.index;
          const previousStopCount = previous
            ? previous.firstTransferStop.sequence - previous.fromStop.sequence
              + previous.destinationStop.sequence - previous.secondTransferStop.sequence
            : Number.POSITIVE_INFINITY;
          if (stopCount < previousStopCount) suggestions.set(signature, suggestion);
        }
      }
    });
  }

  return [...suggestions.values()]
    .sort((left, right) => {
      const leftStops = left.firstTransferStop.sequence - left.fromStop.sequence
        + left.destinationStop.sequence - left.secondTransferStop.sequence;
      const rightStops = right.firstTransferStop.sequence - right.fromStop.sequence
        + right.destinationStop.sequence - right.secondTransferStop.sequence;
      return leftStops - rightStops
        || compareRouteCodes(left.firstRoute.code, right.firstRoute.code)
        || compareRouteCodes(left.secondRoute.code, right.secondRoute.code);
    })
    .slice(0, Math.max(0, limit));
}
