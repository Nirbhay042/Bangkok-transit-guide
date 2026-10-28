export type MetroRouteStation = {
  name: string;
  aliases: string[];
  lines: Array<{ name: string }>;
};

type RouteKey =
  | 'bts-sukhumvit'
  | 'bts-silom'
  | 'brt-bangkok'
  | 'arl'
  | 'mrt-purple'
  | 'mrt-blue'
  | 'bts-gold'
  | 'srt-dark-red'
  | 'srt-light-red'
  | 'mrt-yellow'
  | 'mrt-pink';

type MapPoint = { x: number; y: number };
type RoutePath = {
  path: SVGPathElement;
  matrix: DOMMatrix;
  length: number;
  start: MapPoint;
  end: MapPoint;
  samples?: Array<{ distanceAlong: number; point: MapPoint }>;
  startNode?: string;
  endNode?: string;
};
type StationAnchor = {
  routePath: RoutePath;
  distanceAlong: number;
  point: MapPoint;
  labelPoint: MapPoint;
  labelDistance: number;
};
type RouteTraversal = {
  routePath: RoutePath;
  fromLength: number;
  toLength: number;
};
type RouteLeg = { key: RouteKey; fromStation: string; toStation: string };
type RouteTransfer = {
  left: RouteKey;
  right: RouteKey;
  leftStation: string;
  rightStation: string;
};

const LINE_ROUTE_KEYS: Record<string, RouteKey> = {
  'bts sukhumvit line': 'bts-sukhumvit',
  'sukhumvit line': 'bts-sukhumvit',
  'bts silom line': 'bts-silom',
  'silom line': 'bts-silom',
  'brt bangkok': 'brt-bangkok',
  'airport city line': 'arl',
  'airport rail link': 'arl',
  'mrt purple line': 'mrt-purple',
  'mrt blue line': 'mrt-blue',
  'apm gold line': 'bts-gold',
  'bts gold line': 'bts-gold',
  'srt dark red line': 'srt-dark-red',
  'srt light red line': 'srt-light-red',
  'mrt yellow line': 'mrt-yellow',
  'mrt pink line': 'mrt-pink',
};

// The source map uses its own printed colors, which differ from the search swatches.
const SOURCE_STROKE_COLORS: Record<RouteKey, string[]> = {
  'bts-sukhumvit': ['#78bd43'],
  'bts-silom': ['#097976'],
  'brt-bangkok': ['#f5821f'],
  arl: ['#a41e2b'],
  'mrt-purple': ['#813d97'],
  'mrt-blue': ['#0064a8'],
  'bts-gold': ['#c3a030'],
  'srt-dark-red': ['#f0493e', '#961a4b'],
  'srt-light-red': ['#f16278'],
  'mrt-yellow': ['#fbdd03'],
  'mrt-pink': ['#f599b0'],
};

const ROUTE_TRANSFERS: RouteTransfer[] = [
  { left: 'bts-sukhumvit', right: 'bts-silom', leftStation: 'Siam', rightStation: 'Siam' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Asok', rightStation: 'Sukhumvit' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Mo Chit', rightStation: 'Chatuchak Park' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Ha Yaek Lat Phrao', rightStation: 'Phahon Yothin' },
  { left: 'bts-silom', right: 'mrt-blue', leftStation: 'Sala Daeng', rightStation: 'Si Lom' },
  { left: 'bts-silom', right: 'bts-gold', leftStation: 'Krung Thon Buri', rightStation: 'Krung Thon Buri' },
  { left: 'bts-silom', right: 'brt-bangkok', leftStation: 'Chong Nonsi', rightStation: 'Sathon' },
  { left: 'bts-sukhumvit', right: 'arl', leftStation: 'Phaya Thai', rightStation: 'Phaya Thai' },
  { left: 'arl', right: 'mrt-blue', leftStation: 'Makkasan', rightStation: 'Phetchaburi' },
  { left: 'mrt-blue', right: 'mrt-purple', leftStation: 'Tao Poon', rightStation: 'Tao Poon' },
  { left: 'mrt-blue', right: 'mrt-yellow', leftStation: 'Lat Phrao', rightStation: 'Lat Phrao' },
  { left: 'bts-sukhumvit', right: 'mrt-yellow', leftStation: 'Samrong', rightStation: 'Samrong' },
  { left: 'bts-sukhumvit', right: 'mrt-pink', leftStation: 'Wat Phra Sri Mahathat', rightStation: 'Wat Phra Sri Mahathat' },
  { left: 'mrt-purple', right: 'mrt-pink', leftStation: 'Nonthaburi Civic Center', rightStation: 'Nonthaburi Civic Center' },
  { left: 'mrt-blue', right: 'srt-dark-red', leftStation: 'Bang Sue', rightStation: 'Krung Thep Aphiwat' },
  { left: 'srt-dark-red', right: 'srt-light-red', leftStation: 'Krung Thep Aphiwat', rightStation: 'Krung Thep Aphiwat' },
];

const ROUTE_PATH_GROUPS_CACHE = new WeakMap<SVGSVGElement, Map<string, RoutePath[]>>();
const ROUTE_COLOR_CACHE = new WeakMap<SVGSVGElement, Map<RouteKey, string[]>>();
const MAX_STATION_LABEL_DISTANCE = 48;
const MAP_WIDTH = 841.89;
const MAP_HEIGHT = 841.89;
const MAP_STATION_NAME_ALIASES: Record<string, string[]> = {
  'charoen rat': ['Charoenrat'],
  'queen sirikit national convention centre': ['QSNCC', 'Queen Sirikit'],
  qsncc: ['Queen Sirikit'],
  'ram inthra kor mor 9': ['Ram Inthra Km 9'],
  'outer ring road ram inthra': ['Outer Ring Rd-Ram Inthra'],
  nopparat: ['Noppharat'],
  setthabutbamphen: ['Settabut Bamphen'],
  'vacharaphol': ['Vatcharaphol'],
  'nararam iii': ['Nararam 3'],
  'wat samian nari': ['Wat Samien Nari'],
  ratchaphruek: ['Ratchapruek'],
  ratchaprarop: ['Ratcha-prarop'],
  'tha phra': ['Tha Phra U'],
};

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function routeKeysForStation(station: MetroRouteStation): RouteKey[] {
  return [...new Set(station.lines.flatMap(({ name }) => {
    const key = LINE_ROUTE_KEYS[name.toLocaleLowerCase()];
    return key ? [key] : [];
  }))];
}

function findRouteCandidates(fromKeys: RouteKey[], toKeys: RouteKey[]): RouteKey[][] {
  if (!fromKeys.length || !toKeys.length) return [];
  const destination = new Set(toKeys);
  const candidates = fromKeys.filter((key) => destination.has(key)).map((key) => [key]);
  const queue = fromKeys.map((key) => [key]);
  const visited = new Set<RouteKey>();
  let connected: RouteKey[] = [];

  while (queue.length && !connected.length) {
    const path = queue.shift();
    if (!path?.length) continue;
    const current = path[path.length - 1]!;
    if (destination.has(current)) {
      connected = path;
      break;
    }
    if (visited.has(current)) continue;
    visited.add(current);
    ROUTE_TRANSFERS.forEach((transfer) => {
      const next = transfer.left === current
        ? transfer.right
        : transfer.right === current
          ? transfer.left
          : null;
      if (next && !visited.has(next) && !path.includes(next)) queue.push([...path, next]);
    });
  }

  if (
    connected.length
    && !candidates.some((candidate) => candidate.length === connected.length
      && candidate.every((key, index) => key === connected[index]))
  ) {
    candidates.push(connected);
  }
  return candidates;
}

function buildRouteLegs(keys: RouteKey[], from: string, to: string): RouteLeg[] {
  if (!keys.length) return [];
  const legs: RouteLeg[] = [];
  let currentStation = from;
  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      legs.push({ key, fromStation: currentStation, toStation: to });
      return;
    }
    const nextKey = keys[index + 1]!;
    const transfer = ROUTE_TRANSFERS.find((candidate) =>
      (candidate.left === key && candidate.right === nextKey)
      || (candidate.left === nextKey && candidate.right === key),
    );
    if (!transfer) return;
    const stationOnCurrentLine = transfer.left === key ? transfer.leftStation : transfer.rightStation;
    legs.push({ key, fromStation: currentStation, toStation: stationOnCurrentLine });
    currentStation = transfer.left === nextKey ? transfer.leftStation : transfer.rightStation;
  });
  return legs.length === keys.length ? legs : [];
}

function strokeColor(path: SVGPathElement): string {
  const value = getComputedStyle(path).stroke.trim().toLowerCase();
  if (value.startsWith('#')) return value;
  const rgb = value.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!rgb) return value;
  return `#${rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
}

function routePathGroups(svg: SVGSVGElement): Map<string, RoutePath[]> {
  const cached = ROUTE_PATH_GROUPS_CACHE.get(svg);
  if (cached) return cached;
  const groups = new Map<string, RoutePath[]>();
  svg.querySelectorAll<SVGPathElement>('path').forEach((path) => {
    if (path.closest('defs,clipPath,mask,symbol')) return;
    const style = getComputedStyle(path);
    if (style.display === 'none') return;
    const color = strokeColor(path);
    if (!color.startsWith('#')) return;
    const width = Number.parseFloat(style.strokeWidth);
    if (!Number.isFinite(width) || width < 1.2 || width > 6.2) return;
    try {
      const matrix = path.getCTM();
      const length = path.getTotalLength();
      if (!matrix || !Number.isFinite(length) || length < 8) return;
      const start = path.getPointAtLength(0).matrixTransform(matrix);
      const end = path.getPointAtLength(length).matrixTransform(matrix);
      const paths = groups.get(color) ?? [];
      paths.push({
        path,
        matrix,
        length,
        start: { x: start.x, y: start.y },
        end: { x: end.x, y: end.y },
      });
      groups.set(color, paths);
    } catch {
      // Skip decorative SVG paths without available geometry.
    }
  });
  ROUTE_PATH_GROUPS_CACHE.set(svg, groups);
  return groups;
}

function routePathsForColor(svg: SVGSVGElement, color: string): RoutePath[] {
  return routePathGroups(svg).get(color) ?? [];
}

function labelPoints(labelSvg: SVGSVGElement, station: MetroRouteStation) {
  const normalizedStationName = normalizeName(station.name);
  const targets = [
    station.name,
    ...station.aliases,
    ...(MAP_STATION_NAME_ALIASES[normalizedStationName] ?? []),
  ]
    .map(normalizeName)
    .filter((value) => value.length >= 3);
  const results: Array<{ point: MapPoint; score: number }> = [];
  labelSvg.querySelectorAll<SVGTextElement>('[data-map-copy]').forEach((element) => {
    const label = normalizeName(element.getAttribute('data-map-copy') ?? element.textContent ?? '');
    if (!label) return;
    const compactLabel = label.replace(/\s+/g, '');
    let score: number | null = null;
    targets.forEach((target) => {
      const compactTarget = target.replace(/\s+/g, '');
      const matchScore = label === target
        ? 0
        : compactLabel === compactTarget
          ? 0
        : label.length >= 4 && label.includes(target)
          ? 1
          : compactLabel.length >= 4 && compactLabel.includes(compactTarget)
            ? 1
          : target.length >= 4 && target.includes(label)
            ? 2
            : compactTarget.length >= 4 && compactTarget.includes(compactLabel)
              ? 2
            : null;
      if (matchScore !== null && (score === null || matchScore < score)) score = matchScore;
    });
    if (score === null) return;

    const x0 = Number(element.getAttribute('data-map-x0'));
    const y0 = Number(element.getAttribute('data-map-y0'));
    const x1 = Number(element.getAttribute('data-map-x1'));
    const y1 = Number(element.getAttribute('data-map-y1'));
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;
    results.push({ point: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, score });
  });
  return results;
}

function routeSamples(routePath: RoutePath) {
  if (routePath.samples) return routePath.samples;
  const count = Math.min(240, Math.max(24, Math.ceil(routePath.length / 3)));
  routePath.samples = Array.from({ length: count + 1 }, (_, index) => {
    const distanceAlong = routePath.length * index / count;
    const local = routePath.path.getPointAtLength(distanceAlong);
    return { distanceAlong, point: { x: local.x, y: local.y } };
  });
  return routePath.samples;
}

function mappedPoint(routePath: RoutePath, point: MapPoint): MapPoint {
  const source = routePath.path.ownerSVGElement;
  const svgPoint = source?.createSVGPoint();
  if (!svgPoint) return point;
  svgPoint.x = point.x;
  svgPoint.y = point.y;
  const mapped = svgPoint.matrixTransform(routePath.matrix);
  return { x: mapped.x, y: mapped.y };
}

function nearestStationAnchor(
  labelSvg: SVGSVGElement,
  station: MetroRouteStation,
  paths: RoutePath[],
): StationAnchor | null {
  const labels = labelPoints(labelSvg, station);
  let best: StationAnchor | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const label of labels) {
    for (const routePath of paths) {
      for (const { distanceAlong, point } of routeSamples(routePath)) {
        const mapped = mappedPoint(routePath, point);
        const distance = Math.hypot(mapped.x - label.point.x, mapped.y - label.point.y);
        const score = label.score * 1000 + distance;
        if (score < bestScore) {
          bestScore = score;
          best = {
            routePath,
            distanceAlong,
            point: mapped,
            labelPoint: label.point,
            labelDistance: distance,
          };
        }
      }
    }
  }

  if (!best || best.labelDistance > MAX_STATION_LABEL_DISTANCE) return null;

  let nearestLength = best.distanceAlong;
  let nearestPoint = best.point;
  let nearestDistance = best.labelDistance;
  let radius = best.routePath.length / Math.max(1, routeSamples(best.routePath).length - 1);
  for (let pass = 0; pass < 3; pass += 1) {
    const low = Math.max(0, nearestLength - radius);
    const high = Math.min(best.routePath.length, nearestLength + radius);
    for (let index = 0; index <= 8; index += 1) {
      const distanceAlong = low + (high - low) * index / 8;
      const local = best.routePath.path.getPointAtLength(distanceAlong);
      const mapped = mappedPoint(best.routePath, { x: local.x, y: local.y });
      const distance = Math.hypot(mapped.x - best.labelPoint.x, mapped.y - best.labelPoint.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestLength = distanceAlong;
        nearestPoint = mapped;
      }
    }
    radius = (high - low) / 8;
  }

  return { ...best, distanceAlong: nearestLength, point: nearestPoint, labelDistance: nearestDistance };
}

function findRouteSegment(
  labelSvg: SVGSVGElement,
  from: MetroRouteStation,
  to: MetroRouteStation,
  paths: RoutePath[],
): { traversals: RouteTraversal[]; start: StationAnchor; end: StationAnchor } | null {
  const start = nearestStationAnchor(labelSvg, from, paths);
  const end = nearestStationAnchor(labelSvg, to, paths);
  if (!start || !end) return null;

  const nodes: Array<{ id: string; point: MapPoint }> = [];
  const nodeFor = (point: MapPoint) => {
    const existing = nodes.find((node) => Math.hypot(node.point.x - point.x, node.point.y - point.y) <= 4.5);
    if (existing) return existing.id;
    const id = `junction-${nodes.length}`;
    nodes.push({ id, point });
    return id;
  };
  paths.forEach((routePath) => {
    routePath.startNode = nodeFor(routePath.start);
    routePath.endNode = nodeFor(routePath.end);
  });

  const startId = 'route-start';
  const endId = 'route-end';
  const graph = new Map<string, Array<{ to: string; weight: number; traversal: RouteTraversal }>>();
  const addEdge = (fromId: string, toId: string, traversal: RouteTraversal) => {
    const edges = graph.get(fromId) ?? [];
    edges.push({ to: toId, weight: Math.abs(traversal.toLength - traversal.fromLength), traversal });
    graph.set(fromId, edges);
  };

  paths.forEach((routePath) => {
    addEdge(routePath.startNode!, routePath.endNode!, { routePath, fromLength: 0, toLength: routePath.length });
    addEdge(routePath.endNode!, routePath.startNode!, { routePath, fromLength: routePath.length, toLength: 0 });
  });
  addEdge(startId, start.routePath.startNode!, {
    routePath: start.routePath, fromLength: start.distanceAlong, toLength: 0,
  });
  addEdge(startId, start.routePath.endNode!, {
    routePath: start.routePath, fromLength: start.distanceAlong, toLength: start.routePath.length,
  });
  addEdge(start.routePath.startNode!, endId, {
    routePath: start.routePath, fromLength: 0, toLength: end.distanceAlong,
  });
  addEdge(start.routePath.endNode!, endId, {
    routePath: start.routePath, fromLength: start.routePath.length, toLength: end.distanceAlong,
  });
  if (start.routePath === end.routePath) {
    addEdge(startId, endId, {
      routePath: start.routePath, fromLength: start.distanceAlong, toLength: end.distanceAlong,
    });
  }

  const distances = new Map<string, number>([[startId, 0]]);
  const previous = new Map<string, { from: string; traversal: RouteTraversal }>();
  const pending = new Set<string>([...graph.keys(), startId, endId]);
  while (pending.size) {
    let current: string | null = null;
    let currentDistance = Number.POSITIVE_INFINITY;
    pending.forEach((id) => {
      const distance = distances.get(id) ?? Number.POSITIVE_INFINITY;
      if (distance < currentDistance) {
        current = id;
        currentDistance = distance;
      }
    });
    if (!current || current === endId || currentDistance === Number.POSITIVE_INFINITY) break;
    pending.delete(current);
    (graph.get(current) ?? []).forEach((edge) => {
      const nextDistance = currentDistance + edge.weight;
      if (nextDistance < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        distances.set(edge.to, nextDistance);
        previous.set(edge.to, { from: current!, traversal: edge.traversal });
      }
    });
  }

  if (!previous.has(endId)) return null;
  const traversals: RouteTraversal[] = [];
  let cursor = endId;
  while (cursor !== startId) {
    const step = previous.get(cursor);
    if (!step) return null;
    traversals.push(step.traversal);
    cursor = step.from;
  }
  return {
    traversals: traversals.reverse().filter((item) => Math.abs(item.toLength - item.fromLength) > 0.5),
    start,
    end,
  };
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]!);
}

function pathMarkup(traversal: RouteTraversal, color: string): string {
  const { routePath, fromLength, toLength } = traversal;
  const start = Math.min(fromLength, toLength);
  const end = Math.max(fromLength, toLength);
  const visibleLength = end - start;
  if (visibleLength <= 0.5) return '';
  const d = escapeXml(routePath.path.getAttribute('d') ?? '');
  const matrix = routePath.matrix;
  const transform = `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`;
  const dash = visibleLength < routePath.length - 0.5
    ? ` stroke-dasharray="${visibleLength} ${Math.max(0.1, routePath.length - visibleLength)}" stroke-dashoffset="${-start}"`
    : '';
  return `
    <path d="${d}" transform="${transform}" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".88"${dash}/>
    <path d="${d}" transform="${transform}" fill="none" stroke="${color}" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" opacity=".62" style="filter:drop-shadow(0 0 5px ${color})"${dash}/>
    <path d="${d}" transform="${transform}" fill="none" stroke="${color}" stroke-width="5.3" stroke-linecap="round" stroke-linejoin="round"${dash}/>
  `;
}

function stationPopup(
  point: MapPoint,
  stationName: string,
  role: 'START' | 'END',
  color: string,
): string {
  const width = Math.min(170, Math.max(86, stationName.length * 4.6 + 20));
  const height = 33;
  const side = role === 'START'
    ? (point.x < MAP_WIDTH * 0.58 ? 1 : -1)
    : (point.x < MAP_WIDTH * 0.58 ? -1 : 1);
  const x = Math.max(4, Math.min(
    point.x + (side > 0 ? 12 : -width - 12),
    MAP_WIDTH - width - 4,
  ));
  const y = Math.max(4, Math.min(
    point.y + (role === 'START' ? -height - 9 : 9),
    MAP_HEIGHT - height - 4,
  ));
  const safeName = escapeXml(stationName);
  return `
    <g pointer-events="none" aria-label="${role === 'START' ? 'Starting' : 'Ending'} station: ${safeName}">
      <title>${role === 'START' ? 'Starting' : 'Ending'} station: ${safeName}</title>
      <circle cx="${point.x}" cy="${point.y}" r="8" fill="#fff" opacity=".98"/>
      <circle cx="${point.x}" cy="${point.y}" r="5" fill="${color}"/>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="#fff" stroke="${color}" stroke-width="1.5"/>
      <text x="${x + 7}" y="${y + 11}" font-family="DM Sans, sans-serif" font-size="5.8" font-weight="700" letter-spacing=".6" fill="${color}">${role}</text>
      <text x="${x + 7}" y="${y + 24}" font-family="DM Sans, sans-serif" font-size="8.5" font-weight="700" fill="#20202a">${safeName}</text>
    </g>
  `;
}

function lineColor(svg: SVGSVGElement, labels: SVGSVGElement, key: RouteKey, stations: MetroRouteStation[]): string[] {
  const cachedByLine = ROUTE_COLOR_CACHE.get(svg) ?? new Map<RouteKey, string[]>();
  const cached = cachedByLine.get(key);
  if (cached) return cached;

  const lineName = Object.entries(LINE_ROUTE_KEYS).find(([, routeKey]) => routeKey === key)?.[0];
  const lineStations = stations.filter((station) =>
    station.lines.some((line) => LINE_ROUTE_KEYS[line.name.toLocaleLowerCase()] === key),
  );
  let selected = SOURCE_STROKE_COLORS[key];
  if (lineName && lineStations.length >= 3) {
    let bestColor = '';
    let bestScore = Number.POSITIVE_INFINITY;
    routePathGroups(svg).forEach((paths, color) => {
      if (!paths.length) return;
      let distanceSum = 0;
      let matchedStations = 0;
      lineStations.forEach((station) => {
        const labelsForStation = labelPoints(labels, station);
        if (!labelsForStation.length) return;
        let stationDistance = Number.POSITIVE_INFINITY;
        labelsForStation.forEach((label) => {
          paths.forEach((routePath) => {
            routeSamples(routePath).forEach(({ point }) => {
              const mapped = mappedPoint(routePath, point);
              stationDistance = Math.min(
                stationDistance,
                Math.hypot(mapped.x - label.point.x, mapped.y - label.point.y),
              );
            });
          });
        });
        if (Number.isFinite(stationDistance) && stationDistance <= MAX_STATION_LABEL_DISTANCE) {
          matchedStations += 1;
          distanceSum += stationDistance;
        }
      });
      const coverage = matchedStations / lineStations.length;
      if (matchedStations < 3 || coverage < 0.25) return;
      const score = distanceSum / matchedStations;
      if (score < bestScore) {
        bestScore = score;
        bestColor = color;
      }
    });
    if (bestColor) {
      selected = [bestColor, ...selected.filter((color) => color !== bestColor)];
    }
  }

  cachedByLine.set(key, selected);
  ROUTE_COLOR_CACHE.set(svg, cachedByLine);
  return selected;
}

function routeSegmentForLine(
  svg: SVGSVGElement,
  labels: SVGSVGElement,
  key: RouteKey,
  from: MetroRouteStation,
  to: MetroRouteStation,
  stations: MetroRouteStation[],
) {
  for (const color of lineColor(svg, labels, key, stations)) {
    const paths = routePathsForColor(svg, color);
    const result = findRouteSegment(labels, from, to, paths);
    if (result?.traversals.length) return { color, result };
  }
  return null;
}

export function buildMetroRouteHighlightMarkup(
  svg: SVGSVGElement,
  labels: SVGSVGElement,
  stations: MetroRouteStation[],
  from: MetroRouteStation,
  to: MetroRouteStation,
): string | null {
  if (normalizeName(from.name) === normalizeName(to.name)) return null;
  const candidates = findRouteCandidates(routeKeysForStation(from), routeKeysForStation(to));

  for (const keys of candidates) {
    const legs = buildRouteLegs(keys, from.name, to.name);
    if (!legs.length) continue;
    const results = legs.map((leg) => {
      const routeFrom = leg.fromStation === from.name
        ? from
        : stations.find((station) => normalizeName(station.name) === normalizeName(leg.fromStation));
      const routeTo = leg.toStation === to.name
        ? to
        : stations.find((station) => normalizeName(station.name) === normalizeName(leg.toStation));
      if (!routeFrom || !routeTo) return null;
      const found = routeSegmentForLine(svg, labels, leg.key, routeFrom, routeTo, stations);
      return found ? { ...found, leg } : null;
    });
    if (results.some((result) => !result)) continue;

    const complete = results as Array<NonNullable<(typeof results)[number]>>;
    const first = complete[0]!;
    const last = complete[complete.length - 1]!;
    const paths = complete.flatMap(({ color, result }) =>
      result.traversals.map((traversal) => pathMarkup(traversal, color)),
    ).join('');
    const startColor = first.color;
    const endColor = last.color;
    return `${paths}${stationPopup(first.result.start.point, from.name, 'START', startColor)}${stationPopup(last.result.end.point, to.name, 'END', endColor)}`;
  }
  return null;
}
