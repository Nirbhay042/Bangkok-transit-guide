import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STITCHED_MAP_HEIGHT,
  STITCHED_MAP_LINES,
  STITCHED_MAP_WIDTH,
} from '../src/data/stitched-map-geometry';
import {
  findMissingStations,
  findStitchedRoute,
  getStationAnchor,
  listStationAnchors,
} from '../src/lib/stitched-map-route';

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
  assert.equal(route[0]!.from, from.toLocaleLowerCase());
  assert.equal(route.at(-1)!.to, to.toLocaleLowerCase());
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
assert.deepEqual(shortPink[0]!.points[0], getStationAnchor('Nonthaburi Civic Center'));

const blueInterchange = checkRoute('Bang Wa', 'Charan 13');
assert(blueInterchange.length < 8, 'Tha Phra platform interchange must not circle the whole Blue Line');
assert(blueInterchange.some((edge) => edge.line === 'transfer'));
checkRoute('Khlong San', 'Mo Chit');
checkRoute('Min Buri', 'Suvarnabhumi (Airport)');
for (const [from, to] of [['Samakkhi', 'Sai Luat'], ['Sai Luat', 'Samakkhi']]) {
  const pinkAndGreen = checkRoute(from!, to!);
  assert(pinkAndGreen.every((edge) => ['MRT Pink Line', 'Sukhumvit Line', 'transfer'].includes(edge.line)),
    `${from} → ${to} must stay on Pink and Green Lines`);
  const transferEdges = pinkAndGreen.filter((edge) => edge.line === 'transfer');
  assert.equal(transferEdges.length, 1, `${from} → ${to} must transfer only at the shared interchange`);
  assert.equal(transferEdges[0]!.from, 'wat phra sri mahathat');
  assert.equal(transferEdges[0]!.to, 'wat phra sri mahathat');
}
assert.equal(findStitchedRoute('Siam', 'Siam'), null);
assert.equal(findStitchedRoute('Unknown station', 'Siam'), null);
console.log(`Stitched map: ${stationNames.length} picker stations, all connected; partial routes, transfers and continuous geometry passed.`);
