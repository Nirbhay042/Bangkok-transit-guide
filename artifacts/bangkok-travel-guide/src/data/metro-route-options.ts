import type { PlannedRouteLineGroups } from '../lib/stitched-map-route';

export type ProvidedRouteOption = PlannedRouteLineGroups & {
  id: 'primary' | 'alternate';
  label: 'Shortest route';
  fareTHB: number;
  distanceKm?: number;
  timeMinutes?: number;
  routeDescription?: string;
};

export type ProvidedRouteOptions = {
  primary: ProvidedRouteOption;
  alternate: ProvidedRouteOption | null;
};

type RouteMatrixPattern = PlannedRouteLineGroups;
type RouteMatrixRecord = [number, number, number, number, number, number];
type RouteMatrixData = {
  stations: string[];
  patterns: RouteMatrixPattern[];
  routes: RouteMatrixRecord[];
};
type RouteDetailsRecord = [
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  string,
];
type RouteDetailsData = {
  routes: RouteDetailsRecord[];
};
type RouteMatrixIndex = {
  stations: string[];
  stationIds: Map<string, number>;
  patterns: RouteMatrixPattern[];
  records: Map<string, RouteMatrixRecord>;
  routeDetails: Map<string, RouteDetailsRecord>;
};

const ROUTE_STATION_ALIASES: Record<string, string[]> = {
  suvarnabhumi: ['Suvarnabhumi (Airport)', 'Suvarnabhumi Airport'],
};

export function normalizeRouteStationName(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

let matrixIndexPromise: Promise<RouteMatrixIndex> | null = null;

function loadRouteMatrixIndex(): Promise<RouteMatrixIndex> {
  if (!matrixIndexPromise) {
    matrixIndexPromise = Promise.all([
      import('./metro-route-matrix.json'),
      import('./metro-route-details.json'),
    ]).then(([{ default: data }, { default: details }]) => {
      const matrix = data as unknown as RouteMatrixData;
      const routeDetailsData = details as unknown as RouteDetailsData;
      const stationIds = new Map(
        matrix.stations.flatMap((station, index) => [
          [normalizeRouteStationName(station), index] as const,
          ...(ROUTE_STATION_ALIASES[station.toLocaleLowerCase()] ?? [])
            .map((alias) => [normalizeRouteStationName(alias), index] as const),
        ]),
      );
      const records = new Map<string, RouteMatrixRecord>();
      matrix.routes.forEach((record) => {
        records.set(`${record[0]}>>${record[1]}`, record);
      });
      const routeDetails = new Map<string, RouteDetailsRecord>();
      routeDetailsData.routes.forEach((record) => {
        routeDetails.set(`${record[0]}>>${record[1]}`, record);
      });
      return { stations: matrix.stations, stationIds, patterns: matrix.patterns, records, routeDetails };
    });
  }
  return matrixIndexPromise;
}

/**
 * Returns only stations that have a supplied route record, optionally paired
 * with the selected station. This keeps unsupported pairs out of the selectors.
 */
export async function getSupportedRouteStations(connectedStation?: string): Promise<string[]> {
  const matrix = await loadRouteMatrixIndex();
  const connectedId = connectedStation
    ? matrix.stationIds.get(normalizeRouteStationName(connectedStation.trim()))
    : undefined;
  if (connectedStation && connectedId === undefined) return [];

  const supportedIds = new Set<number>();
  matrix.records.forEach((record) => {
    if (connectedId === undefined) {
      supportedIds.add(record[0]);
      supportedIds.add(record[1]);
    } else if (record[0] === connectedId) {
      supportedIds.add(record[1]);
    } else if (record[1] === connectedId) {
      supportedIds.add(record[0]);
    }
  });

  return [...supportedIds]
    .sort((left, right) => left - right)
    .map((stationId) => matrix.stations[stationId])
    .filter((station): station is string => Boolean(station));
}

function getRouteMetrics(
  matrix: RouteMatrixIndex,
  fromId: number,
  toId: number,
  id: ProvidedRouteOption['id'],
) {
  const details = matrix.routeDetails.get(`${fromId}>>${toId}`);
  if (!details) return {};
  const distance = details[id === 'primary' ? 2 : 4];
  const time = details[id === 'primary' ? 3 : 5];
  const routeDescription = details[id === 'primary' ? 6 : 7];
  return {
    distanceKm: distance >= 0 ? distance : undefined,
    timeMinutes: time >= 0 ? time : undefined,
    routeDescription: routeDescription || undefined,
  };
}

function routePatternFromDescription(description?: string): PlannedRouteLineGroups {
  const aliases: Array<{ expression: RegExp; line: string }> = [
    { expression: /\bMRT\s+Pink\s+Line\b/gi, line: 'MRT Pink Line' },
    { expression: /\bMRT\s+Purple\s+Line\b/gi, line: 'MRT Purple Line' },
    { expression: /\bMRT\s+Blue\s+Line\b/gi, line: 'MRT Blue Line' },
    { expression: /\bMRT\s+Yellow\s+Line\b/gi, line: 'MRT Yellow Line' },
    { expression: /\b(?:BTS\s+)?Sukhumvit\s+Line\b/gi, line: 'Sukhumvit Line' },
    { expression: /\b(?:BTS\s+)?Silom\s+Line\b/gi, line: 'Silom Line' },
    { expression: /\bBRT\s+Bangkok\b/gi, line: 'BRT Bangkok' },
    { expression: /\b(?:Airport\s+Rail\s+Link|Airport\s+City\s+Line|ARL)\b/gi, line: 'Airport City Line' },
    { expression: /\bSRT\s+Light\s+Red\s+Line\b/gi, line: 'SRT Light Red Line' },
    { expression: /\bSRT\s+Dark\s+Red\s+Line\b/gi, line: 'SRT Dark Red Line' },
    { expression: /\b(?:APM\s+Gold\s+Line|BTS\s+Gold\s+Line|Gold\s+Line)\b/gi, line: 'APM Gold Line' },
  ];
  const matches = aliases.flatMap(({ expression, line }) =>
    [...(description ?? '').matchAll(expression)].map((match) => ({
      index: match.index ?? 0,
      line,
    })),
  ).sort((left, right) => left.index - right.index);

  const lineGroups: string[][] = [];
  for (const match of matches) {
    if (lineGroups.at(-1)?.[0] !== match.line) lineGroups.push([match.line]);
  }
  return {
    lineGroups,
    transferStations: Array.from({ length: Math.max(0, lineGroups.length - 1) }, () => null),
  };
}

function makeOption(
  matrix: RouteMatrixIndex,
  id: ProvidedRouteOption['id'],
  patternId: number,
  fareTHB: number,
  fromId: number,
  toId: number,
): ProvidedRouteOption | null {
  const pattern = matrix.patterns[patternId];
  if (!pattern || fareTHB < 0) return null;
  const metrics = getRouteMetrics(matrix, fromId, toId, id);
  const routePattern = routePatternFromDescription(metrics.routeDescription);
  return {
    id,
    label: 'Shortest route',
    fareTHB,
    ...metrics,
    lineGroups: routePattern.lineGroups.length
      ? routePattern.lineGroups
      : pattern.lineGroups.map((group) => [...group]),
    transferStations: routePattern.lineGroups.length
      ? routePattern.transferStations
      : [...pattern.transferStations],
  };
}

function reverseOption(option: ProvidedRouteOption): ProvidedRouteOption {
  return {
    ...option,
    lineGroups: [...option.lineGroups].reverse().map((group) => [...group]),
    transferStations: [...option.transferStations].reverse(),
    routeDescription: undefined,
  };
}

/** Looks up the shortest supplied route, exact metrics, and reverse journeys. */
export async function getProvidedRouteOptions(
  from: string,
  to: string,
): Promise<ProvidedRouteOptions | null> {
  const matrix = await loadRouteMatrixIndex();
  const fromId = matrix.stationIds.get(normalizeRouteStationName(from.trim()));
  const toId = matrix.stationIds.get(normalizeRouteStationName(to.trim()));
  if (fromId === undefined || toId === undefined || fromId === toId) return null;

  const direct = matrix.records.get(`${fromId}>>${toId}`);
  if (direct) {
    const primary = makeOption(matrix, 'primary', direct[2], direct[3], fromId, toId);
    if (!primary) return null;
    return {
      primary,
      alternate: makeOption(matrix, 'alternate', direct[4], direct[5], fromId, toId),
    };
  }

  const reverse = matrix.records.get(`${toId}>>${fromId}`);
  if (!reverse) return null;
  const primary = makeOption(matrix, 'primary', reverse[2], reverse[3], toId, fromId);
  if (!primary) return null;
  const alternate = makeOption(matrix, 'alternate', reverse[4], reverse[5], toId, fromId);
  return {
    primary: reverseOption(primary),
    alternate: alternate ? reverseOption(alternate) : null,
  };
}
