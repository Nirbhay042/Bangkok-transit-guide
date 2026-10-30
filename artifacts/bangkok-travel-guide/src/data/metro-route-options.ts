import type { PlannedRouteLineGroups } from '../lib/stitched-map-route';

export type ProvidedRouteOption = PlannedRouteLineGroups & {
  id: 'primary' | 'alternate';
  label: 'Primary route' | 'Alternate route';
  fareTHB: number;
  distanceKm?: number;
  timeMinutes?: number;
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
  number,
  string[][],
];
type RouteDetailsData = {
  routes: RouteDetailsRecord[];
};
type RouteMatrixIndex = {
  stationIds: Map<string, number>;
  patterns: RouteMatrixPattern[];
  records: Map<string, RouteMatrixRecord>;
  routeDetails: Map<string, RouteDetailsRecord>;
};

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
        matrix.stations.map((station, index) => [station.toLocaleLowerCase(), index]),
      );
      const records = new Map<string, RouteMatrixRecord>();
      matrix.routes.forEach((record) => {
        records.set(`${record[0]}>>${record[1]}`, record);
      });
      const routeDetails = new Map<string, RouteDetailsRecord>();
      routeDetailsData.routes.forEach((record) => {
        routeDetails.set(`${record[0]}>>${record[1]}`, record);
      });
      return { stationIds, patterns: matrix.patterns, records, routeDetails };
    });
  }
  return matrixIndexPromise;
}

function getRouteMetrics(
  matrix: RouteMatrixIndex,
  fromId: number,
  toId: number,
  id: ProvidedRouteOption['id'],
) {
  const details = matrix.routeDetails.get(`${fromId}>>${toId}`);
  if (!details) return {};
  const distanceKm = details[id === 'primary' ? 2 : 4];
  const timeMinutes = details[id === 'primary' ? 3 : 5];
  return { distanceKm, timeMinutes };
}

function makeSupplementalAlternate(
  matrix: RouteMatrixIndex,
  fromId: number,
  toId: number,
  primaryPatternId: number,
): ProvidedRouteOption | null {
  const details = matrix.routeDetails.get(`${fromId}>>${toId}`);
  const lineGroups = details?.[7];
  const fareTHB = details?.[6];
  const primaryPattern = matrix.patterns[primaryPatternId];
  if (!details || !lineGroups?.length || !primaryPattern || fareTHB === undefined || fareTHB < 0) {
    return null;
  }

  const duplicatesPrimary = lineGroups.length === primaryPattern.lineGroups.length
    && lineGroups.every((group, index) => {
      const existing = primaryPattern.lineGroups[index] ?? [];
      return group.length === existing.length && group.every((line, lineIndex) => line === existing[lineIndex]);
    });
  if (duplicatesPrimary) return null;

  return {
    id: 'alternate',
    label: 'Alternate route',
    fareTHB,
    ...getRouteMetrics(matrix, fromId, toId, 'alternate'),
    lineGroups: lineGroups.map((group) => [...group]),
    transferStations: Array.from({ length: lineGroups.length - 1 }, () => null),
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
  return {
    id,
    label: id === 'primary' ? 'Primary route' : 'Alternate route',
    fareTHB,
    ...getRouteMetrics(matrix, fromId, toId, id),
    lineGroups: pattern.lineGroups.map((group) => [...group]),
    transferStations: [...pattern.transferStations],
  };
}

function reverseOption(option: ProvidedRouteOption): ProvidedRouteOption {
  return {
    ...option,
    lineGroups: [...option.lineGroups].reverse().map((group) => [...group]),
    transferStations: [...option.transferStations].reverse(),
  };
}

/** Looks up exact spreadsheet fares and listed line groups, including reverse journeys. */
export async function getProvidedRouteOptions(
  from: string,
  to: string,
): Promise<ProvidedRouteOptions | null> {
  const matrix = await loadRouteMatrixIndex();
  const fromId = matrix.stationIds.get(from.trim().toLocaleLowerCase());
  const toId = matrix.stationIds.get(to.trim().toLocaleLowerCase());
  if (fromId === undefined || toId === undefined || fromId === toId) return null;

  const direct = matrix.records.get(`${fromId}>>${toId}`);
  if (direct) {
    const primary = makeOption(matrix, 'primary', direct[2], direct[3], fromId, toId);
    if (!primary) return null;
    return {
      primary,
      alternate: makeOption(matrix, 'alternate', direct[4], direct[5], fromId, toId)
        ?? makeSupplementalAlternate(matrix, fromId, toId, direct[2]),
    };
  }

  const reverse = matrix.records.get(`${toId}>>${fromId}`);
  if (!reverse) return null;
  const primary = makeOption(matrix, 'primary', reverse[2], reverse[3], fromId, toId);
  if (!primary) return null;
  const alternate = makeOption(matrix, 'alternate', reverse[4], reverse[5], fromId, toId);
  return {
    primary: reverseOption(primary),
    alternate: alternate ? reverseOption(alternate) : makeSupplementalAlternate(matrix, fromId, toId, reverse[2]),
  };
}
