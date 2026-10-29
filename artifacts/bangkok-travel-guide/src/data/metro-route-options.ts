import type { PlannedRouteLineGroups } from '../lib/stitched-map-route';

export type ProvidedRouteOption = PlannedRouteLineGroups & {
  id: 'primary' | 'alternate';
  label: 'Primary route' | 'Alternate route';
  fareTHB: number;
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
type RouteMatrixIndex = {
  stationIds: Map<string, number>;
  patterns: RouteMatrixPattern[];
  records: Map<string, RouteMatrixRecord>;
};

let matrixIndexPromise: Promise<RouteMatrixIndex> | null = null;

function loadRouteMatrixIndex(): Promise<RouteMatrixIndex> {
  if (!matrixIndexPromise) {
    matrixIndexPromise = import('./metro-route-matrix.json').then(({ default: data }) => {
      const matrix = data as unknown as RouteMatrixData;
      const stationIds = new Map(
        matrix.stations.map((station, index) => [station.toLocaleLowerCase(), index]),
      );
      const records = new Map<string, RouteMatrixRecord>();
      matrix.routes.forEach((record) => {
        records.set(`${record[0]}>>${record[1]}`, record);
      });
      return { stationIds, patterns: matrix.patterns, records };
    });
  }
  return matrixIndexPromise;
}

function makeOption(
  matrix: RouteMatrixIndex,
  id: ProvidedRouteOption['id'],
  patternId: number,
  fareTHB: number,
): ProvidedRouteOption | null {
  const pattern = matrix.patterns[patternId];
  if (!pattern || fareTHB < 0) return null;
  return {
    id,
    label: id === 'primary' ? 'Primary route' : 'Alternate route',
    fareTHB,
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
    const primary = makeOption(matrix, 'primary', direct[2], direct[3]);
    if (!primary) return null;
    return {
      primary,
      alternate: makeOption(matrix, 'alternate', direct[4], direct[5]),
    };
  }

  const reverse = matrix.records.get(`${toId}>>${fromId}`);
  if (!reverse) return null;
  const primary = makeOption(matrix, 'primary', reverse[2], reverse[3]);
  if (!primary) return null;
  const alternate = makeOption(matrix, 'alternate', reverse[4], reverse[5]);
  return {
    primary: reverseOption(primary),
    alternate: alternate ? reverseOption(alternate) : null,
  };
}
