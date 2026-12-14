import assert from 'node:assert/strict';
import workbookData from '../src/data/metro-route-workbook.json';
import {
  getMetroWorkbookRouteCandidates,
  getMetroWorkbookStations,
  type MetroWorkbookRoute,
} from '../src/data/metro-route-workbook';
import {
  findStitchedRoute,
  findWorkbookRouteOnStitchedMap,
  isStationOnStitchedMap,
  type RouteEdge,
} from '../src/lib/stitched-map-route';

const samplePairs = [
  ['Khlong Toei', 'Siam'],
  ['Bang Wa', 'Si La Salle'],
  ['Bang Wa', 'Samrong'],
  ['Siam', 'Charan 13'],
  ['Nonthaburi Civic Center', 'Tao Poon'],
  ['Bang Wa', 'Charan 13'],
  ['Khlong San', 'Ram Inthra Kor Mor 6'],
  ['Bang Wa', 'Mo Chit'],
  ['Suvarnabhumi (Airport)', 'Siam'],
  ['Wat Pariwat', 'Saint Louis'],
  ['Don Mueang', 'QSNCC'],
];

function compareWorkbookRoutes(left: MetroWorkbookRoute, right: MetroWorkbookRoute): number {
  return left.transfers - right.transfers
    || left.fareTHB - right.fareTHB
    || left.intermediateCount - right.intermediateCount
    || left.timeMinutes - right.timeMinutes
    || left.distanceKm - right.distanceKm;
}

function assertContinuousRoute(route: RouteEdge[], from: string, to: string) {
  assert(route.length > 0, `${from} → ${to}: workbook itinerary produced no map edges`);
  for (let index = 0; index < route.length; index += 1) {
    const edge = route[index]!;
    assert(edge.points.length >= 2, `${from} → ${to}: route segment has no map geometry`);
    if (index) {
      assert.deepEqual(
        route[index - 1]!.points.at(-1),
        edge.points[0],
        `${from} → ${to}: map geometry has a gap at ${edge.from}`,
      );
    }
  }
}

const checkedPairs = new Set<string>();
let mappedOptions = 0;
let mapUnavailableOptions = 0;
let inferredFallbackPairs = 0;
function checkPair(from: string, to: string) {
  const pairKey = `${from}>>${to}`;
  if (checkedPairs.has(pairKey)) return;
  checkedPairs.add(pairKey);
  const candidates = getMetroWorkbookRouteCandidates(from, to);
  if (!candidates.length) return;
  for (let index = 1; index < candidates.length; index += 1) {
    assert(
      compareWorkbookRoutes(candidates[index - 1]!, candidates[index]!) <= 0,
      `${from} → ${to}: workbook candidates are not correctly ranked`,
    );
  }
  const mapped: Array<{ data: MetroWorkbookRoute; route: RouteEdge[] }> = [];
  const seenRoutes = new Set<string>();
  let topSourceRoute: MetroWorkbookRoute | null = null;
  for (const option of candidates) {
    const route = findWorkbookRouteOnStitchedMap(
      from,
      to,
      option.fromLine,
      option.toLine,
      option.intermediatePath,
    );
    if (!topSourceRoute) topSourceRoute = option;
    if (!route?.length) continue;
    const signature = route.map((edge) => (
      `${edge.line}:${edge.from}>>${edge.to}:${edge.points[0]?.x},${edge.points[0]?.y}:${edge.points.at(-1)?.x},${edge.points.at(-1)?.y}`
    )).join('|');
    if (seenRoutes.has(signature)) continue;
    seenRoutes.add(signature);
    assertContinuousRoute(route, from, to);
    mappedOptions += 1;
    mapped.push({ data: option, route });
    if (mapped.length === 2) break;
  }
  assert(mapped[0]?.data || topSourceRoute, `${from} → ${to}: no workbook route record`);
  if (mapped.length === 0) {
    mapUnavailableOptions += 1;
    const inferredRoute = findStitchedRoute(from, to);
    assert(inferredRoute?.length, `${from} → ${to}: map fallback could not infer a connected route`);
    assertContinuousRoute(inferredRoute, from, to);
    inferredFallbackPairs += 1;
  }
}

for (const [from, to] of samplePairs) checkPair(from!, to!);

const stations = getMetroWorkbookStations();
assert.equal(stations.length, 193, 'Workbook station catalog should include every supplied station.');
assert.equal(workbookData.sourcePartCount, 22);
assert.equal(workbookData.sourceRowCount, 42_184);
assert.equal(workbookData.candidateCount, 42_184);
assert.equal(workbookData.directedPairCount, 37_038);
assert(stations.every(isStationOnStitchedMap), 'Every workbook station should be present on the stitched map.');
for (const from of stations) {
  for (const to of stations) {
    if (from !== to) checkPair(from, to);
  }
}

console.log(
  `Metro workbook: ${stations.length} stations present on the map; scanned ${checkedPairs.size} directed pairs; ${mappedOptions} workbook-ranked options mapped and ${inferredFallbackPairs} pairs passed inferred-path geometry checks.`,
);
