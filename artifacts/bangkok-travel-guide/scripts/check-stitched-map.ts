import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STITCHED_MAP_HEIGHT,
  STITCHED_MAP_LINES,
  STITCHED_MAP_WIDTH,
} from '../src/data/stitched-map-geometry';
import {
  findMissingStations,
  findRankedStitchedRoutes,
  findStitchedRoute,
  getStationAnchor,
  listStationAnchors,
} from '../src/lib/stitched-map-route';
import { calculateMetroAdultFare } from '../src/lib/metro-fares';

const catalog = readFileSync(new URL('../src/data/metro-station-catalog.txt', import.meta.url), 'utf8');
const headings = new Set(STITCHED_MAP_LINES.map((line) => line.key));
const stationNames = [...new Set(catalog.split(/\r?\n/)
  .map((row) => row.trim())
  .filter((row) => row && !headings.has(row) && !/[\u0e00-\u0e7f]/.test(row)))];

assert.deepEqual(findMissingStations(stationNames), [], 'Every picker station must have a map anchor');
for (const anchor of listStationAnchors()) {
  assert(anchor.x >= 0 && anchor.x <= STITCHED_MAP_WIDTH, `${anchor.name}: x outside image`);
  assert(anchor.y >= 0 && anchor.y <= STITCHED_MAP_HEIGHT, `${anchor.name}: y outside image`);
}

function checkRoute(from: string, to: string) {
  const route = findStitchedRoute(from, to);
  assert(route?.length, `No connected route: ${from} → ${to}`);
  assert.equal(route[0]!.from.toLocaleLowerCase(), from.toLocaleLowerCase());
  assert.equal(route.at(-1)!.to.toLocaleLowerCase(), to.toLocaleLowerCase());
  for (const [index, edge] of route.entries()) {
    assert(edge.points.length >= 2, `Empty route segment: ${edge.from} → ${edge.to}`);
    for (const point of edge.points) assert(Number.isFinite(point.x) && Number.isFinite(point.y));
    if (index) {
      assert.deepEqual(route[index - 1]!.points.at(-1), edge.points[0],
        `Visible gap at ${edge.from} on ${from} → ${to}`);
    }
  }
  return route;
}

// Every selectable station belongs to the connected network, in both directions.
for (const name of stationNames) {
  if (name === 'Siam') continue;
  checkRoute('Siam', name);
  checkRoute(name, 'Siam');
}

const shortGreen = checkRoute('Chit Lom', 'Asok');
assert.equal(shortGreen.length, 3, 'A short selection must not glow the whole green line');
assert(shortGreen.every((edge) => edge.line === 'Sukhumvit Line'));

const shortPink = checkRoute('Nonthaburi Civic Center', 'Khae Rai');
assert.equal(shortPink.length, 1);
assert.equal(shortPink[0]!.line, 'MRT Pink Line');
const verifiedFareChecks = [
  { route: checkRoute('Charan 13', 'Bang Khun Non'), fare: 20 },
  { route: checkRoute('Khlong Bang Phai', 'Bang Phlu'), fare: 23 },
  { route: shortPink, fare: 18 },
  { route: checkRoute('Lat Phrao', 'Phawana'), fare: 19 },
  { route: checkRoute('Khu Khot', 'Yaek Kor Por Aor'), fare: 17 },
  { route: checkRoute('Rangsit', 'Lak Hok'), fare: 17 },
];
for (const { route, fare: expectedFare } of verifiedFareChecks) {
  const fare = calculateMetroAdultFare(route);
  assert.equal(fare?.status, 'available');
  assert.equal(fare?.status === 'available' ? fare.total : null, expectedFare);
  assert.equal(fare?.status === 'available' ? fare.accuracy : null, 'verified');
}
const airportRoute = checkRoute('Phaya Thai', 'Ratcha-prarop');
const airportFare = calculateMetroAdultFare(airportRoute);
assert.equal(airportFare?.status, 'available');
assert.equal(airportFare?.status === 'available' ? airportFare.total : null, 15);
assert.equal(airportFare?.status === 'available' ? airportFare.accuracy : null, 'verified');
const estimatedFare = calculateMetroAdultFare([
  { line: 'BRT Bangkok', color: '#fab600', from: 'Sathon', to: 'Akhan Songkhro', points: [] },
]);
assert.equal(estimatedFare?.status, 'available');
assert.equal(estimatedFare?.status === 'available' ? estimatedFare.total : null, 15);
assert.equal(estimatedFare?.status === 'available' ? estimatedFare.accuracy : null, 'estimated');
const shortPinkAnchor = getStationAnchor('Nonthaburi Civic Center');
assert(shortPinkAnchor);
assert(
  Math.hypot(shortPink[0]!.points[0]!.x - shortPinkAnchor.x, shortPink[0]!.points[0]!.y - shortPinkAnchor.y) <= 12,
  'Pink Line route must start near the calibrated station anchor',
);

const blueInterchange = checkRoute('Bang Wa', 'Charan 13');
assert(blueInterchange.length < 8, 'Tha Phra platform interchange must not circle the whole Blue Line');
assert(blueInterchange.some((edge) => edge.line === 'transfer'));

const rankedBlueRoute = findRankedStitchedRoutes('Bang Wa', 'Charan 13');
assert(rankedBlueRoute.primary && rankedBlueRoute.alternate, 'Expected two ranked Blue Line options');
const routePriority = (route: NonNullable<typeof rankedBlueRoute.primary>) => {
  const hops = route.filter((edge) => edge.line !== 'transfer').length;
  const fare = calculateMetroAdultFare(route);
  return [
    route.filter((edge) => edge.line === 'transfer').length,
    fare?.status === 'available' ? fare.total : Number.POSITIVE_INFINITY,
    Math.max(0, hops - 1),
  ] as const;
};
const compareRoutePriority = (
  left: ReturnType<typeof routePriority>,
  right: ReturnType<typeof routePriority>,
) => {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index]! < right[index]! ? -1 : 1;
  }
  return 0;
};
assert(
  compareRoutePriority(routePriority(rankedBlueRoute.primary), routePriority(rankedBlueRoute.alternate)) <= 0,
  'Primary and alternate routes must follow interchange, fare and stop priorities',
);
assert(
  routePriority(rankedBlueRoute.primary)[0] < routePriority(blueInterchange)[0],
  'A no-interchange route must rank ahead of a cheaper route with an interchange',
);
assert(
  routePriority(rankedBlueRoute.primary)[1] > routePriority(blueInterchange)[1],
  'The route ranking must keep interchange priority ahead of fare',
);
assert(
  routePriority(rankedBlueRoute.primary)[2] > routePriority(blueInterchange)[2],
  'The route ranking must keep interchange priority ahead of stop count',
);
for (const route of [rankedBlueRoute.primary, rankedBlueRoute.alternate]) {
  assert(route.length > 0);
  for (const [index, edge] of route.entries()) {
    if (index) assert.deepEqual(route[index - 1]!.points.at(-1), edge.points[0]);
  }
}
checkRoute('Khlong San', 'Mo Chit');
checkRoute('Min Buri', 'Suvarnabhumi (Airport)');
for (const [from, to] of [['Samakkhi', 'Sai Luat'], ['Sai Luat', 'Samakkhi']]) {
  const pinkAndGreen = checkRoute(from!, to!);
  assert(pinkAndGreen.every((edge) => ['MRT Pink Line', 'Sukhumvit Line', 'transfer'].includes(edge.line)),
    `${from} → ${to} must stay on Pink and Green Lines`);
  const transferEdges = pinkAndGreen.filter((edge) => edge.line === 'transfer');
  assert.equal(transferEdges.length, 1, `${from} → ${to} must transfer only at the shared interchange`);
  assert.equal(transferEdges[0]!.from.toLocaleLowerCase(), 'wat phra sri mahathat');
  assert.equal(transferEdges[0]!.to.toLocaleLowerCase(), 'wat phra sri mahathat');
}
assert.equal(findStitchedRoute('Siam', 'Siam'), null);
assert.equal(findStitchedRoute('Unknown station', 'Siam'), null);
console.log(`Stitched map: ${stationNames.length} picker stations, all connected; partial routes, transfers and continuous geometry passed.`);
