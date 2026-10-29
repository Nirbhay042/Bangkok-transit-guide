import {
  STITCHED_MAP_ABSENT_STATIONS,
  STITCHED_MAP_ALIAS_LINKS,
  STITCHED_MAP_LINES,
} from '../data/stitched-map-geometry';
import { STITCHED_MAP_LABEL_BOXES } from '../data/stitched-map-labels';
import { STITCHED_MAP_MANUAL_LABEL_BOXES } from '../data/stitched-map-label-adjustments';

export type Point = { x: number; y: number };
export type RouteEdge = { line: string; color: string; from: string; to: string; points: Point[] };
export type PlannedRouteSegment = { line: string; from: string; to: string };
type GraphEdge = { to: string; weight: number; line: string | null; color: string; points: Point[] };

const key = (line: string, name: string) => `${line}::${name.toLocaleLowerCase()}`;
const stationOf = (nodeId: string) => nodeId.split('::')[1]!;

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
      if (!anchors.has(lower)) anchors.set(lower, { x: node.x, y: node.y });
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

export function getStationAnchor(name: string): Point | null {
  return getStitchedMapGraph().anchors.get(name.toLocaleLowerCase()) ?? null;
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

let anchorList: StationAnchor[] | null = null;

/** All anchors (one per station name) for click hit-testing / text overlay. */
export function listStationAnchors(): StationAnchor[] {
  if (anchorList) return anchorList;
  const graph = getStitchedMapGraph();
  anchorList = [...graph.anchors.entries()].map(([lower, p]) => {
    const name = graph.displayNames.get(lower)!;
    const box = STITCHED_MAP_LABEL_BOXES[name] ?? STITCHED_MAP_MANUAL_LABEL_BOXES[name] ?? null;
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

/** Ordered route edges (line segments + transfer hops) between two stations. */
export function findStitchedRoute(fromName: string, toName: string): RouteEdge[] | null {
  const cacheKey = `${fromName}>>${toName}`;
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey)!;
  const { adjacency, byStation } = getStitchedMapGraph();
  const fromKey = fromName.toLocaleLowerCase();
  const toKey = toName.toLocaleLowerCase();
  const sources = byStation.get(fromKey);
  const targets = new Set(byStation.get(toKey) ?? []);
  if (!sources || !targets.size || fromName === toName) return null;
  const usePinkAndGreenOnly = new Set([fromKey, toKey]).size === 2
    && new Set([fromKey, toKey]).has('samakkhi')
    && new Set([fromKey, toKey]).has('sai luat');
  const canUseEdge = (from: string, edge: GraphEdge) => {
    if (!usePinkAndGreenOnly) return true;
    if (edge.line === 'MRT Pink Line' || edge.line === 'Sukhumvit Line') return true;
    return edge.line === null
      && stationOf(from) === 'wat phra sri mahathat'
      && stationOf(edge.to) === 'wat phra sri mahathat';
  };

  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; edge: GraphEdge }>();
  const open = new Set<string>();
  for (const s of sources) { dist.set(s, 0); open.add(s); }
  let reached: string | null = null;
  while (open.size) {
    let current = '';
    let best = Infinity;
    for (const id of open) { const d = dist.get(id)!; if (d < best) { best = d; current = id; } }
    open.delete(current);
    if (targets.has(current)) { reached = current; break; }
    for (const edge of adjacency.get(current) ?? []) {
      if (!canUseEdge(current, edge)) continue;
      const nd = best + edge.weight;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { from: current, edge });
        open.add(edge.to);
      }
    }
  }
  if (!reached) { routeCache.set(cacheKey, null); return null; }
  const edges: RouteEdge[] = [];
  let cursor = reached;
  while (prev.has(cursor)) {
    const step = prev.get(cursor)!;
    edges.unshift({
      line: step.edge.line ?? 'transfer', color: step.edge.color,
      from: stationOf(step.from), to: stationOf(cursor), points: step.edge.points,
    });
    cursor = step.from;
  }
  routeCache.set(cacheKey, edges);
  return edges;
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
