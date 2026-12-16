import {
  STITCHED_MAP_ABSENT_STATIONS,
  STITCHED_MAP_ALIAS_LINKS,
  STITCHED_MAP_HEIGHT,
  STITCHED_MAP_LINE_CALIBRATIONS,
  STITCHED_MAP_LINES,
  STITCHED_MAP_WIDTH,
} from '../data/stitched-map-geometry';
import { STITCHED_MAP_LABEL_BOXES } from '../data/stitched-map-labels';
import { STITCHED_MAP_MANUAL_LABEL_BOXES } from '../data/stitched-map-label-adjustments';
import { calculateOfficialAdultFare } from './metro-fares';

export type Point = { x: number; y: number };
export type RouteEdge = { line: string; color: string; from: string; to: string; points: Point[] };
export type PlannedRouteSegment = { line: string; from: string; to: string };
export type PlannedRouteLineGroups = {
  /** Each group lists the spreadsheet-approved line choice(s) for that route leg. */
  lineGroups: string[][];
  /** A station name restricts that leg boundary; null permits any valid interchange. */
  transferStations: (string | null)[];
};
type GraphEdge = { to: string; weight: number; line: string | null; color: string; points: Point[] };
type RouteQueueItem = { id: string; distance: number };

const key = (line: string, name: string) => `${line}::${name.toLocaleLowerCase()}`;
const stationOf = (nodeId: string) => nodeId.split('::')[1]!;

function pushRouteQueue(heap: RouteQueueItem[], item: RouteQueueItem) {
  heap.push(item);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (heap[parent]!.distance <= item.distance) break;
    heap[index] = heap[parent]!;
    index = parent;
  }
  heap[index] = item;
}

function popRouteQueue(heap: RouteQueueItem[]): RouteQueueItem | undefined {
  if (!heap.length) return undefined;
  const first = heap[0]!;
  const last = heap.pop()!;
  if (heap.length) {
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= heap.length) break;
      const child = right < heap.length && heap[right]!.distance < heap[left]!.distance
        ? right
        : left;
      if (heap[child]!.distance >= last.distance) break;
      heap[index] = heap[child]!;
      index = child;
    }
    heap[index] = last;
  }
  return first;
}

let cached: {
  adjacency: Map<string, GraphEdge[]>;
  byStation: Map<string, string[]>;
  anchors: Map<string, Point>;
  displayNames: Map<string, string>;
} | null = null;

export function getStitchedMapGraph() {
  if (cached) return cached;
  const adjacency = new Map<string, GraphEdge[]>();
  const byStation = new Map<string, string[]>();
  const anchors = new Map<string, Point>();
  const displayNames = new Map<string, string>();
  const positions = new Map<string, Point>();
  const anchorPoints = new Map<string, Point[]>();
  const add = (a: string, edge: GraphEdge) => {
    const list = adjacency.get(a) ?? [];
    list.push(edge);
    adjacency.set(a, list);
  };

  for (const line of STITCHED_MAP_LINES) {
    let prev: string | null = null;
    let path: Point[] = [];
    for (const node of line.nodes) {
      path.push({ x: node.x, y: node.y });
      if (!node.name) continue;
      const id = key(line.key, node.name);
      const lower = node.name.toLocaleLowerCase();
      positions.set(id, { x: node.x, y: node.y });
      const stationAnchors = anchorPoints.get(lower) ?? [];
      stationAnchors.push({ x: node.x, y: node.y });
      anchorPoints.set(lower, stationAnchors);
      displayNames.set(lower, node.name);
      const ids = byStation.get(lower) ?? [];
      if (!ids.includes(id)) ids.push(id);
      byStation.set(lower, ids);
      if (prev) {
        let length = 0;
        for (let i = 1; i < path.length; i += 1) {
          length += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
        }
        add(prev, { to: id, weight: length, line: line.key, color: line.color, points: path });
        add(id, { to: prev, weight: length, line: line.key, color: line.color, points: [...path].reverse() });
      }
      prev = id;
      path = [{ x: node.x, y: node.y }];
    }
  }

  for (const [name, points] of anchorPoints) {
    anchors.set(name, {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    });
  }

  const TRANSFER = 120;
  const link = (a: string, b: string) => {
    const pa = positions.get(a)!;
    const pb = positions.get(b)!;
    const pts = [pa, pb];
    add(a, { to: b, weight: TRANSFER, line: null, color: '#5b4b72', points: pts });
    add(b, { to: a, weight: TRANSFER, line: null, color: '#5b4b72', points: [pb, pa] });
  };
  for (const ids of byStation.values()) {
    for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) link(ids[i]!, ids[j]!);
  }
  for (const [a, b] of STITCHED_MAP_ALIAS_LINKS) {
    for (const ia of byStation.get(a.toLocaleLowerCase()) ?? []) {
      for (const ib of byStation.get(b.toLocaleLowerCase()) ?? []) link(ia, ib);
    }
  }
  cached = { adjacency, byStation, anchors, displayNames };
  return cached;
}

export function getStitchedMapStationNames(): string[] {
  const { byStation, displayNames } = getStitchedMapGraph();
  const absent = new Set(STITCHED_MAP_ABSENT_STATIONS.map((name) => name.toLocaleLowerCase()));
  return [...byStation.keys()]
    .filter((name) => !absent.has(name))
    .map((name) => displayNames.get(name) ?? name);
}

export function getConnectedStitchedMapStationNames(name: string): string[] {
  const start = name.trim().toLocaleLowerCase();
  const { adjacency, byStation, displayNames } = getStitchedMapGraph();
  const startNodes = byStation.get(start);
  if (!startNodes?.length) return [];

  const visited = new Set(startNodes);
  const queue = [...startNodes];
  while (queue.length) {
    const current = queue.pop()!;
    for (const edge of adjacency.get(current) ?? []) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      queue.push(edge.to);
    }
  }

  const absent = new Set(STITCHED_MAP_ABSENT_STATIONS.map((station) => station.toLocaleLowerCase()));
  return [...new Set([...visited].map(stationOf))]
    .filter((station) => !absent.has(station))
    .map((station) => displayNames.get(station) ?? station);
}

export function getStationAnchor(name: string): Point | null {
  const anchors = getStitchedMapGraph().anchors;
  for (const alias of namesConnectedByAlias(name)) {
    const anchor = anchors.get(alias);
    if (anchor) return anchor;
  }
  return null;
}

export function isStationOnStitchedMap(name: string): boolean {
  return !STITCHED_MAP_ABSENT_STATIONS.includes(name) && getStationAnchor(name) !== null;
}

/** Catalog names not represented in the stitched-map dataset. */
export function findMissingStations(names: string[]): string[] {
  return names.filter((name) => !isStationOnStitchedMap(name));
}

export type StationAnchor = {
  name: string;
  /** station node centre, source pixels */
  x: number;
  y: number;
  /** printed English label centre, source pixels (falls back to node when unmeasured) */
  labelX: number;
  labelY: number;
  /** label box [x, y, w, h] in source pixels, null when not OCR-measured */
  labelBox: [number, number, number, number] | null;
};

const LABEL_SOURCE_WIDTH = 1860;
const LABEL_SOURCE_HEIGHT = 1915;

let anchorList: StationAnchor[] | null = null;

/** All anchors (one per station name) for click hit-testing / text overlay. */
export function listStationAnchors(): StationAnchor[] {
  if (anchorList) return anchorList;
  const graph = getStitchedMapGraph();
  anchorList = [...graph.anchors.entries()].map(([lower, p]) => {
    const name = graph.displayNames.get(lower)!;
    const stationLine = STITCHED_MAP_LINES.find((line) =>
      line.nodes.some((node) => node.name?.toLocaleLowerCase() === lower));
    const calibration = stationLine
      ? STITCHED_MAP_LINE_CALIBRATIONS[stationLine.key]
      : null;
    const sourceBox = STITCHED_MAP_LABEL_BOXES[name] ?? STITCHED_MAP_MANUAL_LABEL_BOXES[name] ?? null;
    let box: [number, number, number, number] | null = null;
    if (sourceBox) {
      const sourceX = sourceBox[0] * STITCHED_MAP_WIDTH / LABEL_SOURCE_WIDTH;
      const sourceY = sourceBox[1] * STITCHED_MAP_HEIGHT / LABEL_SOURCE_HEIGHT;
      const sourceWidth = sourceBox[2] * STITCHED_MAP_WIDTH / LABEL_SOURCE_WIDTH;
      const sourceHeight = sourceBox[3] * STITCHED_MAP_HEIGHT / LABEL_SOURCE_HEIGHT;
      const scaleX = calibration?.scaleX ?? 1;
      const scaleY = calibration?.scaleY ?? 1;
      const centerX = (sourceX + sourceWidth / 2 - STITCHED_MAP_WIDTH / 2) * scaleX
        + STITCHED_MAP_WIDTH / 2 + (calibration?.offsetX ?? 0);
      const centerY = (sourceY + sourceHeight / 2 - STITCHED_MAP_HEIGHT / 2) * scaleY
        + STITCHED_MAP_HEIGHT / 2 + (calibration?.offsetY ?? 0);
      box = [
        centerX - sourceWidth * scaleX / 2,
        centerY - sourceHeight * scaleY / 2,
        sourceWidth * scaleX,
        sourceHeight * scaleY,
      ];
    }
    return {
      name, x: p.x, y: p.y,
      labelX: box ? box[0] + box[2] / 2 : p.x,
      labelY: box ? box[1] + box[3] / 2 : p.y,
      labelBox: box,
    };
  });
  return anchorList;
}

const routeCache = new Map<string, RouteEdge[] | null>();
const secondRouteCache = new Map<string, RouteEdge[] | null>();

type GraphPathResult = {
  route: RouteEdge[];
  edgeKeys: string[];
  weight: number;
};

function physicalEdgeKey(from: string, edge: GraphEdge): string {
  const [first, second] = from < edge.to ? [from, edge.to] : [edge.to, from];
  return `${edge.line ?? 'transfer'}::${first}<->${second}`;
}

function findShortestGraphPath(
  fromName: string,
  toName: string,
  excludedEdgeKey?: string,
): GraphPathResult | null {
  const fromKey = fromName.trim().toLocaleLowerCase();
  const toKey = toName.trim().toLocaleLowerCase();
  const { adjacency, byStation, displayNames } = getStitchedMapGraph();
  const sources = [...new Set(
    [...namesConnectedByAlias(fromName)].flatMap((name) => byStation.get(name) ?? []),
  )];
  const targets = new Set(
    [...namesConnectedByAlias(toName)].flatMap((name) => byStation.get(name) ?? []),
  );
  if (!sources.length || !targets.size || fromKey === toKey
    || sources.some((source) => targets.has(source))) return null;

  const usePinkAndGreenOnly = new Set([fromKey, toKey]).size === 2
    && new Set([fromKey, toKey]).has('samakkhi')
    && new Set([fromKey, toKey]).has('sai luat');
  const canUseEdge = (from: string, edge: GraphEdge) => {
    if (excludedEdgeKey && physicalEdgeKey(from, edge) === excludedEdgeKey) return false;
    if (!usePinkAndGreenOnly) return true;
    if (edge.line === 'MRT Pink Line' || edge.line === 'Sukhumvit Line') return true;
    return edge.line === null
      && stationOf(from) === 'wat phra sri mahathat'
      && stationOf(edge.to) === 'wat phra sri mahathat';
  };

  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; edge: GraphEdge }>();
  const open: RouteQueueItem[] = [];
  for (const source of sources) {
    dist.set(source, 0);
    pushRouteQueue(open, { id: source, distance: 0 });
  }
  let reached: string | null = null;
  while (open.length) {
    const item = popRouteQueue(open);
    if (!item || item.distance !== dist.get(item.id)) continue;
    if (targets.has(item.id)) {
      reached = item.id;
      break;
    }
    for (const edge of adjacency.get(item.id) ?? []) {
      if (!canUseEdge(item.id, edge)) continue;
      const nextDistance = item.distance + edge.weight;
      if (nextDistance >= (dist.get(edge.to) ?? Infinity)) continue;
      dist.set(edge.to, nextDistance);
      prev.set(edge.to, { from: item.id, edge });
      pushRouteQueue(open, { id: edge.to, distance: nextDistance });
    }
  }
  if (!reached) return null;

  const path: Array<{ from: string; to: string; edge: GraphEdge }> = [];
  let cursor = reached;
  while (prev.has(cursor)) {
    const step = prev.get(cursor)!;
    path.unshift({ from: step.from, to: cursor, edge: step.edge });
    cursor = step.from;
  }
  const displayStationName = (nodeId: string) => {
    const name = stationOf(nodeId);
    return displayNames.get(name.toLocaleLowerCase()) ?? name;
  };
  return {
    route: path.map(({ from, to, edge }) => ({
      line: edge.line ?? 'transfer',
      color: edge.color,
      from: displayStationName(from),
      to: displayStationName(to),
      points: edge.points,
    })),
    edgeKeys: path.map(({ from, edge }) => physicalEdgeKey(from, edge)),
    weight: dist.get(reached)!,
  };
}

/** Ordered route edges (line segments + transfer hops) between two stations. */
export function findStitchedRoute(fromName: string, toName: string): RouteEdge[] | null {
  const fromKey = fromName.trim().toLocaleLowerCase();
  const toKey = toName.trim().toLocaleLowerCase();
  const cacheKey = `${fromKey}>>${toKey}`;
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey)!;
  const route = findShortestGraphPath(fromName, toName)?.route ?? null;
  routeCache.set(cacheKey, route);
  return route;
}

/**
 * Returns the next distinct simple route after the shortest one, measured by
 * the same map-geometry and transfer weights as the primary route.
 */
export function findSecondShortestStitchedRoute(fromName: string, toName: string): RouteEdge[] | null {
  const fromKey = fromName.trim().toLocaleLowerCase();
  const toKey = toName.trim().toLocaleLowerCase();
  const cacheKey = `${fromKey}>>${toKey}`;
  if (secondRouteCache.has(cacheKey)) return secondRouteCache.get(cacheKey)!;

  const shortest = findShortestGraphPath(fromName, toName);
  if (!shortest?.route.length) {
    secondRouteCache.set(cacheKey, null);
    return null;
  }

  let best: GraphPathResult | null = null;
  const seen = new Set<string>([shortest.edgeKeys.join('|')]);
  for (const edgeKey of new Set(shortest.edgeKeys)) {
    const candidate = findShortestGraphPath(fromName, toName, edgeKey);
    if (!candidate?.route.length) continue;
    const signature = candidate.edgeKeys.join('|');
    if (seen.has(signature)) continue;
    seen.add(signature);
    if (!best || candidate.weight < best.weight) best = candidate;
  }
  const route = best?.route ?? null;
  secondRouteCache.set(cacheKey, route);
  return route;
}

export type RankedStitchedRoutes = {
  primary: RouteEdge[] | null;
  alternate: RouteEdge[] | null;
};

type RankedPathCandidate = {
  current: string;
  route: RouteEdge[];
  edgeKeys: string[];
  visited: Set<string>;
  transfers: number;
  hops: number;
  fare: number;
  mapDistance: number;
};

const rankedRouteCache = new Map<string, RankedStitchedRoutes>();

function compareRankedPathCandidates(left: RankedPathCandidate, right: RankedPathCandidate): number {
  const leftValues = [left.transfers, left.fare, Math.max(0, left.hops - 1), left.mapDistance];
  const rightValues = [right.transfers, right.fare, Math.max(0, right.hops - 1), right.mapDistance];
  for (let index = 0; index < leftValues.length; index += 1) {
    const leftValue = leftValues[index]!;
    const rightValue = rightValues[index]!;
    if (leftValue !== rightValue) return leftValue < rightValue ? -1 : 1;
  }
  return left.edgeKeys.join('|').localeCompare(right.edgeKeys.join('|'));
}

function pushRankedPathCandidate(heap: RankedPathCandidate[], candidate: RankedPathCandidate) {
  heap.push(candidate);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (compareRankedPathCandidates(heap[parent]!, candidate) <= 0) break;
    heap[index] = heap[parent]!;
    index = parent;
  }
  heap[index] = candidate;
}

function popRankedPathCandidate(heap: RankedPathCandidate[]): RankedPathCandidate | undefined {
  if (!heap.length) return undefined;
  const first = heap[0]!;
  const last = heap.pop()!;
  if (heap.length) {
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= heap.length) break;
      const child = right < heap.length
        && compareRankedPathCandidates(heap[right]!, heap[left]!) < 0
        ? right
        : left;
      if (compareRankedPathCandidates(heap[child]!, last) >= 0) break;
      heap[index] = heap[child]!;
      index = child;
    }
    heap[index] = last;
  }
  return first;
}

function fareRank(route: RouteEdge[], hops: number): number {
  if (!hops) return 0;
  const fare = calculateOfficialAdultFare(route);
  if (!fare) return 0;
  return fare.status === 'available' ? fare.total : Number.POSITIVE_INFINITY;
}

/**
 * Returns the best two distinct map paths, ranked by fewer interchanges,
 * lower known fare, fewer intermediate stops, then map geometry as a stable
 * tie-breaker. Google time is endpoint-level, so it is not used to rank paths.
 */
export function findRankedStitchedRoutes(fromName: string, toName: string): RankedStitchedRoutes {
  const fromKey = fromName.trim().toLocaleLowerCase();
  const toKey = toName.trim().toLocaleLowerCase();
  const cacheKey = `${fromKey}>>${toKey}`;
  const cachedRoutes = rankedRouteCache.get(cacheKey);
  if (cachedRoutes) return cachedRoutes;
  if (fromKey === toKey) {
    const empty = { primary: null, alternate: null };
    rankedRouteCache.set(cacheKey, empty);
    return empty;
  }

  const { adjacency, byStation, displayNames } = getStitchedMapGraph();
  const sources = byStation.get(fromKey);
  const targets = new Set(byStation.get(toKey) ?? []);
  if (!sources?.length || !targets.size) {
    const empty = { primary: null, alternate: null };
    rankedRouteCache.set(cacheKey, empty);
    return empty;
  }

  const pair = new Set([fromKey, toKey]);
  const usePinkAndGreenOnly = pair.size === 2 && pair.has('samakkhi') && pair.has('sai luat');
  const canUseEdge = (from: string, edge: GraphEdge) => {
    if (!usePinkAndGreenOnly) return true;
    if (edge.line === 'MRT Pink Line' || edge.line === 'Sukhumvit Line') return true;
    return edge.line === null
      && stationOf(from) === 'wat phra sri mahathat'
      && stationOf(edge.to) === 'wat phra sri mahathat';
  };
  const displayStationName = (nodeId: string) => {
    const name = stationOf(nodeId);
    return displayNames.get(name.toLocaleLowerCase()) ?? name;
  };

  const pending: RankedPathCandidate[] = [];
  for (const source of sources) {
    pushRankedPathCandidate(pending, {
      current: source,
      route: [],
      edgeKeys: [],
      visited: new Set([source]),
      transfers: 0,
      hops: 0,
      fare: 0,
      mapDistance: 0,
    });
  }

  const results: RouteEdge[][] = [];
  const seenRoutes = new Set<string>();
  while (pending.length && results.length < 2) {
    const candidate = popRankedPathCandidate(pending)!;
    if (targets.has(candidate.current) && candidate.route.length) {
      if (candidate.hops > 0) {
        const signature = candidate.edgeKeys.join('|');
        if (!seenRoutes.has(signature)) {
          seenRoutes.add(signature);
          results.push(candidate.route);
        }
      }
      continue;
    }

    for (const edge of adjacency.get(candidate.current) ?? []) {
      if (!canUseEdge(candidate.current, edge) || candidate.visited.has(edge.to)) continue;
      const nextRoute = [...candidate.route, {
        line: edge.line ?? 'transfer',
        color: edge.color,
        from: displayStationName(candidate.current),
        to: displayStationName(edge.to),
        points: edge.points,
      }];
      const isTransfer = edge.line === null;
      const hops = candidate.hops + (isTransfer ? 0 : 1);
      pushRankedPathCandidate(pending, {
        current: edge.to,
        route: nextRoute,
        edgeKeys: [...candidate.edgeKeys, physicalEdgeKey(candidate.current, edge)],
        visited: new Set([...candidate.visited, edge.to]),
        transfers: candidate.transfers + (isTransfer ? 1 : 0),
        hops,
        fare: fareRank(nextRoute, hops),
        mapDistance: candidate.mapDistance + edge.weight,
      });
    }
  }

  const ranked = {
    primary: results[0] ?? null,
    alternate: results[1] ?? null,
  };
  rankedRouteCache.set(cacheKey, ranked);
  return ranked;
}

const lineRouteCache = new Map<string, RouteEdge[] | null>();

function namesConnectedByAlias(name: string): Set<string> {
  const names = new Set([name.toLocaleLowerCase()]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const [left, right] of STITCHED_MAP_ALIAS_LINKS) {
      const a = left.toLocaleLowerCase();
      const b = right.toLocaleLowerCase();
      if (names.has(a) && !names.has(b)) {
        names.add(b);
        expanded = true;
      } else if (names.has(b) && !names.has(a)) {
        names.add(a);
        expanded = true;
      }
    }
  }
  return names;
}

function stationIdsOnLine(name: string, line: string): string[] {
  const { byStation } = getStitchedMapGraph();
  const ids = new Set<string>();
  for (const alias of namesConnectedByAlias(name)) {
    for (const id of byStation.get(alias) ?? []) {
      if (id.startsWith(`${line}::`)) ids.add(id);
    }
  }
  return [...ids];
}

function findStitchedRouteOnLine(fromName: string, toName: string, line: string): RouteEdge[] | null {
  const cacheKey = `${line}::${fromName}>>${toName}`;
  if (lineRouteCache.has(cacheKey)) return lineRouteCache.get(cacheKey)!;

  const { adjacency } = getStitchedMapGraph();
  const sources = stationIdsOnLine(fromName, line);
  const targets = new Set(stationIdsOnLine(toName, line));
  if (!sources.length || !targets.size) {
    lineRouteCache.set(cacheKey, null);
    return null;
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; edge: GraphEdge }>();
  const open = new Set<string>();
  for (const source of sources) {
    dist.set(source, 0);
    open.add(source);
  }

  let reached: string | null = null;
  while (open.size) {
    let current = '';
    let best = Infinity;
    for (const id of open) {
      const distance = dist.get(id)!;
      if (distance < best) {
        best = distance;
        current = id;
      }
    }
    open.delete(current);
    if (targets.has(current)) {
      reached = current;
      break;
    }
    for (const edge of adjacency.get(current) ?? []) {
      if (edge.line !== line) continue;
      const nextDistance = best + edge.weight;
      if (nextDistance < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nextDistance);
        prev.set(edge.to, { from: current, edge });
        open.add(edge.to);
      }
    }
  }

  if (!reached) {
    lineRouteCache.set(cacheKey, null);
    return null;
  }

  const route: RouteEdge[] = [];
  let cursor = reached;
  while (prev.has(cursor)) {
    const step = prev.get(cursor)!;
    route.unshift({
      line,
      color: step.edge.color,
      from: stationOf(step.from),
      to: stationOf(cursor),
      points: step.edge.points,
    });
    cursor = step.from;
  }
  lineRouteCache.set(cacheKey, route);
  return route;
}

function findTransferBetween(
  fromLine: string,
  fromName: string,
  toLine: string,
  toName: string,
): RouteEdge | null {
  const { adjacency } = getStitchedMapGraph();
  const targets = new Set(stationIdsOnLine(toName, toLine));
  for (const from of stationIdsOnLine(fromName, fromLine)) {
    const edge = (adjacency.get(from) ?? []).find((candidate) => candidate.line === null && targets.has(candidate.to));
    if (edge) {
      return {
        line: 'transfer',
        color: edge.color,
        from: stationOf(from),
        to: stationOf(edge.to),
        points: edge.points,
      };
    }
  }
  return null;
}

/** Builds an explicit route from line-restricted segments and mapped interchange links. */
export function findStitchedRouteBySegments(segments: PlannedRouteSegment[]): RouteEdge[] | null {
  if (!segments.length) return null;
  const route: RouteEdge[] = [];
  let previousSegment: PlannedRouteSegment | null = null;

  for (const segment of segments) {
    const lineRoute = findStitchedRouteOnLine(segment.from, segment.to, segment.line);
    if (!lineRoute?.length) return null;

    if (previousSegment) {
      const transfer = findTransferBetween(
        previousSegment.line,
        previousSegment.to,
        segment.line,
        lineRoute[0]!.from,
      );
      if (!transfer) return null;
      route.push(transfer);
    }

    route.push(...lineRoute);
    previousSegment = segment;
  }

  return route;
}

const groupedRouteCache = new Map<string, RouteEdge[] | null>();

function findRouteForLineSequence(
  fromName: string,
  toName: string,
  lineSequence: string[],
  transferStations: (string | null)[],
): { route: RouteEdge[]; weight: number } | null {
  const { adjacency } = getStitchedMapGraph();
  const sources = stationIdsOnLine(fromName, lineSequence[0]!);
  const targets = new Set(stationIdsOnLine(toName, lineSequence[lineSequence.length - 1]!));
  if (!sources.length || !targets.size) return null;

  type SearchState = { node: string; groupIndex: number };
  type SearchStep = { previous: string; edge: GraphEdge };
  const stateKey = (node: string, groupIndex: number) => `${groupIndex}|${node}`;
  const states = new Map<string, SearchState>();
  const distance = new Map<string, number>();
  const previous = new Map<string, SearchStep>();
  const open: RouteQueueItem[] = [];

  for (const source of sources) {
    const id = stateKey(source, 0);
    states.set(id, { node: source, groupIndex: 0 });
    distance.set(id, 0);
    pushRouteQueue(open, { id, distance: 0 });
  }

  let reached: string | null = null;
  while (open.length) {
    const currentItem = popRouteQueue(open);
    if (!currentItem || currentItem.distance !== distance.get(currentItem.id)) continue;
    const current = currentItem.id;
    const best = currentItem.distance;
    const state = states.get(current)!;
    const lastGroup = state.groupIndex === lineSequence.length - 1;
    if (lastGroup && targets.has(state.node)) {
      reached = current;
      break;
    }

    for (const edge of adjacency.get(state.node) ?? []) {
      let nextGroup = state.groupIndex;
      if (edge.line === lineSequence[state.groupIndex]) {
        // Continue along the line explicitly named for this route leg.
      } else if (
        edge.line === null
        && !lastGroup
        && edge.to.startsWith(`${lineSequence[state.groupIndex + 1]}::`)
      ) {
        const requiredStation = transferStations[state.groupIndex];
        if (requiredStation) {
          const allowedNames = namesConnectedByAlias(requiredStation);
          const currentName = stationOf(state.node).toLocaleLowerCase();
          const nextName = stationOf(edge.to).toLocaleLowerCase();
          if (!allowedNames.has(currentName) && !allowedNames.has(nextName)) continue;
        }
        nextGroup += 1;
      } else {
        continue;
      }

      const nextId = stateKey(edge.to, nextGroup);
      const nextDistance = best + edge.weight;
      if (nextDistance >= (distance.get(nextId) ?? Infinity)) continue;
      states.set(nextId, { node: edge.to, groupIndex: nextGroup });
      distance.set(nextId, nextDistance);
      previous.set(nextId, { previous: current, edge });
      pushRouteQueue(open, { id: nextId, distance: nextDistance });
    }
  }

  if (!reached) return null;
  const route: RouteEdge[] = [];
  let cursor = reached;
  while (previous.has(cursor)) {
    const step = previous.get(cursor)!;
    const previousState = states.get(step.previous)!;
    const currentState = states.get(cursor)!;
    route.unshift({
      line: step.edge.line ?? 'transfer',
      color: step.edge.color,
      from: stationOf(previousState.node),
      to: stationOf(currentState.node),
      points: step.edge.points,
    });
    cursor = step.previous;
  }
  return { route, weight: distance.get(reached)! };
}

/** Finds the shortest connected map path without leaving the route's listed line groups. */
export function findStitchedRouteByLineGroups(
  fromName: string,
  toName: string,
  pattern: PlannedRouteLineGroups,
): RouteEdge[] | null {
  const fromKey = fromName.trim().toLocaleLowerCase();
  const toKey = toName.trim().toLocaleLowerCase();
  if (!pattern.lineGroups.length || fromKey === toKey) return null;
  const cacheKey = `${fromKey}>>${toKey}::${JSON.stringify(pattern)}`;
  if (groupedRouteCache.has(cacheKey)) return groupedRouteCache.get(cacheKey)!;

  const choices = pattern.lineGroups.map((group) => [...new Set(group)]);
  if (choices.some((group) => group.length === 0)) {
    groupedRouteCache.set(cacheKey, null);
    return null;
  }

  const best: { candidate: { route: RouteEdge[]; weight: number } | null } = { candidate: null };
  const selected: string[] = [];
  const visit = (groupIndex: number) => {
    if (groupIndex === choices.length) {
      const candidate = findRouteForLineSequence(
        fromName,
        toName,
        selected,
        pattern.transferStations,
      );
      if (candidate && (!best.candidate || candidate.weight < best.candidate.weight)) {
        best.candidate = candidate;
      }
      return;
    }
    for (const line of choices[groupIndex]!) {
      selected.push(line);
      visit(groupIndex + 1);
      selected.pop();
    }
  };
  visit(0);

  const route = best.candidate?.route ?? null;
  groupedRouteCache.set(cacheKey, route);
  return route;
}

export type WorkbookRoutePathStep = {
  stations: string[];
  transferToLine?: string;
};

function stationNameOnLine(names: string[], line: string): string | null {
  const { byStation } = getStitchedMapGraph();
  const linePrefix = `${line}::`;
  for (const name of names) {
    const direct = byStation.get(name.toLocaleLowerCase())?.find((id) => id.startsWith(linePrefix));
    if (direct) return stationOf(direct);
  }
  for (const name of names) {
    for (const alias of namesConnectedByAlias(name)) {
      const linked = byStation.get(alias)?.find((id) => id.startsWith(linePrefix));
      if (linked) return stationOf(linked);
    }
  }
  return null;
}

function appendWorkbookLineLeg(
  route: RouteEdge[],
  fromName: string,
  toName: string,
  line: string,
): { line: string; station: string } | null {
  const exactFromName = stationNameOnLine([fromName], line);
  const exactToName = stationNameOnLine([toName], line);
  const direct = findStitchedRouteOnLine(fromName, toName, line);
  if (direct) {
    if (!direct.length && exactFromName && exactToName && exactFromName !== exactToName) {
      const aliasTransfer = findTransferBetween(line, exactFromName, line, exactToName);
      if (aliasTransfer) {
        route.push(aliasTransfer);
        return { line, station: exactToName };
      }
    }
    if (direct.length && exactFromName && direct[0]!.from.toLocaleLowerCase() !== exactFromName) {
      const aliasTransfer = findTransferBetween(line, exactFromName, line, direct[0]!.from);
      if (!aliasTransfer) return null;
      route.push(aliasTransfer);
    }
    route.push(...direct);
    const reached = direct.at(-1)?.to ?? exactFromName ?? toName;
    if (exactToName && reached.toLocaleLowerCase() !== exactToName) {
      const aliasTransfer = findTransferBetween(line, reached, line, exactToName);
      if (!aliasTransfer) return null;
      route.push(aliasTransfer);
    }
    return { line, station: exactToName ?? direct.at(-1)?.to ?? stationNameOnLine([toName], line) ?? toName };
  }

  const alternativeLines = STITCHED_MAP_LINES
    .map((candidate) => candidate.key)
    .filter((candidate) => candidate !== line);
  const options = alternativeLines.flatMap((candidate) => {
    const fromStation = stationNameOnLine([fromName], candidate);
    const toStation = stationNameOnLine([toName], candidate);
    if (!fromStation || !toStation) return [];
    const candidateRoute = findStitchedRouteOnLine(fromStation, toStation, candidate);
    return candidateRoute ? [{ line: candidate, fromStation, route: candidateRoute }] : [];
  }).sort((left, right) => (
    left.route.length - right.route.length
    || left.line.localeCompare(right.line)
  ));
  const alternative = options[0];
  if (!alternative) return null;

  const currentStationOnNewLine = stationNameOnLine([fromName], alternative.line);
  if (!currentStationOnNewLine) return null;
  const transfer = findTransferBetween(line, fromName, alternative.line, currentStationOnNewLine);
  if (route.length && !transfer) return null;
  if (transfer) route.push(transfer);

  if (alternative.route.length) {
    const legFrom = alternative.route[0]!.from.toLocaleLowerCase();
    if (legFrom !== alternative.fromStation.toLocaleLowerCase()) return null;
    route.push(...alternative.route);
  }
  return {
    line: alternative.line,
    station: alternative.route.at(-1)?.to ?? alternative.fromStation,
  };
}

/**
 * Reconstructs the workbook's ordered station itinerary on the stitched map.
 * Fare, distance, time and transfer counts stay sourced from the workbook; this
 * function only resolves its listed station path into the map's original geometry.
 */
export function findWorkbookRouteOnStitchedMap(
  fromName: string,
  toName: string,
  fromLine: string,
  toLine: string,
  intermediatePath: WorkbookRoutePathStep[],
): RouteEdge[] | null {
  if (!fromName.trim() || !toName.trim() || fromName.toLocaleLowerCase() === toName.toLocaleLowerCase()) {
    return null;
  }

  const route: RouteEdge[] = [];
  let currentLine = fromLine;
  let currentStation = stationNameOnLine([fromName], currentLine) ?? fromName.toLocaleLowerCase();
  let started = false;

  for (const step of intermediatePath) {
    if (!step.stations.length) continue;
    if (step.transferToLine) {
      let transferFrom = stationNameOnLine(step.stations, currentLine);
      const transferTo = stationNameOnLine(step.stations, step.transferToLine);
      if (!transferFrom || !transferTo) return null;
      const before = appendWorkbookLineLeg(route, currentStation, transferFrom, currentLine);
      if (!before) return null;
      currentLine = before.line;
      currentStation = before.station;
      transferFrom = stationNameOnLine(step.stations, currentLine);
      if (!transferFrom) return null;
      const transfer = findTransferBetween(currentLine, transferFrom, step.transferToLine, transferTo);
      if (!transfer) return null;
      route.push(transfer);
      currentLine = step.transferToLine;
      currentStation = transferTo;
      started = true;
      continue;
    }

    const nextStation = stationNameOnLine(step.stations, currentLine);
    if (nextStation) {
      const next = appendWorkbookLineLeg(route, currentStation, nextStation, currentLine);
      if (!next) return null;
      currentLine = next.line;
      currentStation = next.station;
      started ||= route.length > 0;
      continue;
    }

    const alternative = STITCHED_MAP_LINES
      .map((candidate) => candidate.key)
      .filter((candidate) => candidate !== currentLine)
      .map((candidate) => ({
        line: candidate,
        fromStation: stationNameOnLine([currentStation], candidate),
        toStation: stationNameOnLine(step.stations, candidate),
      }))
      .filter((candidate): candidate is { line: string; fromStation: string; toStation: string } => (
        Boolean(candidate.fromStation && candidate.toStation)
      ))
      .map((candidate) => ({
        ...candidate,
        path: findStitchedRouteOnLine(candidate.fromStation, candidate.toStation, candidate.line),
      }))
      .filter((candidate) => candidate.path !== null)
      .sort((left, right) => (
        left.path!.length - right.path!.length || left.line.localeCompare(right.line)
      ))[0];
    if (!alternative) return null;

    const transfer = findTransferBetween(currentLine, currentStation, alternative.line, alternative.fromStation);
    if (started && !transfer) return null;
    if (transfer) route.push(transfer);
    route.push(...alternative.path!);
    currentLine = alternative.line;
    currentStation = alternative.path!.at(-1)?.to ?? alternative.fromStation;
    started ||= route.length > 0;
  }

  const destinationOnCurrentLine = stationNameOnLine([toName], currentLine);
  if (destinationOnCurrentLine) {
    const finalLeg = appendWorkbookLineLeg(route, currentStation, destinationOnCurrentLine, currentLine);
    if (finalLeg) return route;
  }

  const destinationOnWorkbookLine = stationNameOnLine([toName], toLine);
  if (!destinationOnWorkbookLine) return null;
  const transferFrom = stationNameOnLine([...namesConnectedByAlias(toName)], currentLine);
  if (!transferFrom) return null;
  const finalLeg = appendWorkbookLineLeg(route, currentStation, transferFrom, currentLine);
  if (!finalLeg) return null;
  const transfer = findTransferBetween(finalLeg.line, transferFrom, toLine, destinationOnWorkbookLine);
  if (!transfer) return null;
  route.push(transfer);
  return route;
}
