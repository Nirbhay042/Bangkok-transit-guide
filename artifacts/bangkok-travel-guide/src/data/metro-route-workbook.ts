import routeWorkbook from './metro-route-workbook.json';

type WorkbookRouteRecord = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

type WorkbookRouteData = {
  stations: string[];
  lines: string[];
  paths: string[];
  routes: WorkbookRouteRecord[];
};

export type MetroWorkbookPathStep = {
  stations: string[];
  transferToLine?: string;
};

export type MetroWorkbookRoute = {
  from: string;
  to: string;
  fromLine: string;
  toLine: string;
  fareTHB: number;
  timeMinutes: number;
  distanceKm: number;
  transfers: number;
  intermediateCount: number;
  intermediatePath: MetroWorkbookPathStep[];
  intermediateStations: string;
};

export type MetroWorkbookRouteOptions = {
  primary: MetroWorkbookRoute;
  alternate: MetroWorkbookRoute | null;
};

const data = routeWorkbook as unknown as WorkbookRouteData;
function normalizeWorkbookStationName(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

const stationIds = new Map(
  data.stations.map((station, index) => [normalizeWorkbookStationName(station), index] as const),
);
const WORKBOOK_STATION_ALIASES = new Map([
  ['Krung Thep Aphiwat', 'Bang Sue'],
  ['Krung Thep Aphiwat Central Terminal', 'Bang Sue'],
].map(([alias, station]) => [
  normalizeWorkbookStationName(alias),
  normalizeWorkbookStationName(station),
]));
function getWorkbookStationId(name: string) {
  const normalized = normalizeWorkbookStationName(name);
  return stationIds.get(WORKBOOK_STATION_ALIASES.get(normalized) ?? normalized);
}
const routesByPair = new Map<string, WorkbookRouteRecord[]>();
const routeStationsById = new Map<number, Set<number>>();
const decodedPaths = new Map<number, MetroWorkbookPathStep[]>();

function decodePath(pathId: number): MetroWorkbookPathStep[] {
  const cached = decodedPaths.get(pathId);
  if (cached) return cached;
  const encoded = data.paths[pathId];
  if (encoded === undefined) return [];
  const path = encoded
    ? encoded.split(';').map((token) => {
      const [stationPart, transferPart] = token.split('>');
      const stationIds = stationPart!.split('/').map((id) => Number.parseInt(id, 36));
      return {
        stations: stationIds.map((id) => data.stations[id]!).filter(Boolean),
        ...(transferPart === undefined
          ? {}
          : { transferToLine: data.lines[Number.parseInt(transferPart, 36)] }),
      };
    })
    : [];
  decodedPaths.set(pathId, path);
  return path;
}

function formatIntermediatePath(path: MetroWorkbookPathStep[]): string {
  if (!path.length) return 'Direct (No intermediate stations)';
  return path.map(({ stations, transferToLine }) => (
    `${stations.join(' / ')}${transferToLine ? ` [Transfer to ${transferToLine}]` : ''}`
  )).join(' → ');
}

for (const route of data.routes) {
  const [fromId, toId] = route;
  const key = `${fromId}>>${toId}`;
  const routes = routesByPair.get(key) ?? [];
  routes.push(route);
  routesByPair.set(key, routes);

  const fromStations = routeStationsById.get(fromId) ?? new Set<number>();
  fromStations.add(toId);
  routeStationsById.set(fromId, fromStations);
  const toStations = routeStationsById.get(toId) ?? new Set<number>();
  toStations.add(fromId);
  routeStationsById.set(toId, toStations);
}

function mapRoute(record: WorkbookRouteRecord): MetroWorkbookRoute {
  const [
    fromId,
    toId,
    fromLineId,
    toLineId,
    fareTHB,
    timeMinutes,
    distanceTenthsKm,
    transfers,
    intermediateCount,
    pathId,
  ] = record;
  const intermediatePath = decodePath(pathId);
  return {
    from: data.stations[fromId]!,
    to: data.stations[toId]!,
    fromLine: data.lines[fromLineId]!,
    toLine: data.lines[toLineId]!,
    fareTHB,
    timeMinutes,
    distanceKm: distanceTenthsKm / 10,
    transfers,
    intermediateCount,
    intermediatePath,
    intermediateStations: formatIntermediatePath(intermediatePath),
  };
}

function compareRoutes(left: MetroWorkbookRoute, right: MetroWorkbookRoute): number {
  const priority = [
    left.transfers - right.transfers,
    left.fareTHB - right.fareTHB,
    left.intermediateCount - right.intermediateCount,
    left.timeMinutes - right.timeMinutes,
    left.distanceKm - right.distanceKm,
  ];
  const firstDifference = priority.find((difference) => difference !== 0);
  if (firstDifference !== undefined) return firstDifference;
  return [
    left.fromLine,
    left.intermediateStations,
    left.toLine,
  ].join('\u0000').localeCompare([
    right.fromLine,
    right.intermediateStations,
    right.toLine,
  ].join('\u0000'));
}

/** Returns the two best distinct workbook itineraries for a directed station pair. */
export function getMetroWorkbookRouteCandidates(from: string, to: string): MetroWorkbookRoute[] {
  const fromId = getWorkbookStationId(from);
  const toId = getWorkbookStationId(to);
  if (fromId === undefined || toId === undefined || fromId === toId) return [];

  const records = routesByPair.get(`${fromId}>>${toId}`);
  if (!records?.length) return [];
  return records.map(mapRoute).sort(compareRoutes);
}

export function getMetroWorkbookRouteOptions(from: string, to: string): MetroWorkbookRouteOptions | null {
  const ranked = getMetroWorkbookRouteCandidates(from, to);
  if (!ranked.length) return null;
  const distinct: MetroWorkbookRoute[] = [];
  const signatures = new Set<string>();
  for (const route of ranked) {
    const signature = [
      route.fromLine,
      route.toLine,
      route.fareTHB,
      route.timeMinutes,
      route.distanceKm,
      route.transfers,
      route.intermediateCount,
      route.intermediateStations,
    ].join('\u0000');
    if (signatures.has(signature)) continue;
    signatures.add(signature);
    distinct.push(route);
    if (distinct.length === 2) break;
  }

  return { primary: distinct[0]!, alternate: distinct[1] ?? null };
}

/** Returns workbook-covered stations, optionally limited to pairs with one station. */
export function getMetroWorkbookStations(connectedStation?: string): string[] {
  if (!connectedStation) return data.stations;
  const connectedId = getWorkbookStationId(connectedStation);
  if (connectedId === undefined) return [];
  const adjacent = routeStationsById.get(connectedId);
  return adjacent ? [...adjacent].sort((left, right) => left - right).map((id) => data.stations[id]!) : [];
}
