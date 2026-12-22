import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inputPath = path.join(projectRoot, 'src/data/bangkok-bus-routes.json');
const outputPath = path.join(projectRoot, 'src/data/bangkok-bus-routes-public.json');
const sourceData = JSON.parse(await readFile(inputPath, 'utf8'));

const guideRows = sourceData.operatorGuideRows
  .filter(({ topic }) => !/transit bangkok|source url/i.test(topic))
  .map((row) => ({
    topic: row.topic,
    value: row.value
      .replace(/^Status on transitbangkok\.com$/i, 'Status')
      .replace(/Not published on site/gi, 'Not available'),
    notes: row.notes
      .replace(/All lines listed on bangkok_buses\.html/gi, 'All lines are included in this directory')
      .replace(/No operator tag shown on site/gi, 'Operator information is unavailable')
      .replace(/Overview states /gi, '')
      .replace(/Mapped per line by operator in Sheet 1 \+ full table here/gi, 'General operator fare guidance; not route-specific')
      .replace(/Per-line Operating Hours included in Sheet 1/gi, 'Operating hours appear where available'),
  }));

const publicData = {
  directoryCount: sourceData.directoryCount,
  summaryCount: sourceData.summaryCount,
  routes: sourceData.routes.map(({ detailUrl: _detailUrl, ...route }) => ({
    ...route,
    stops: route.stops.map(({ sourceUrl: _sourceUrl, ...stop }) => stop),
  })),
  directoryStops: (sourceData.directoryStops ?? []).map(({ name, routeCodes, latitude, longitude }) => ({
    name,
    routeCodes,
    ...(Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : {}),
  })),
  operatorGuideRows: guideRows,
};

const serialized = JSON.stringify(publicData);
if (/transitbangkok|source url|source workbook|bangkok_buses\.html|sheet 1|not published on site|overview states/i.test(serialized)) {
  throw new Error('Public bus data still contains source references.');
}

await writeFile(outputPath, `${serialized}\n`);
console.log(`Generated public bus data: ${publicData.routes.length} routes, ${guideRows.length} operator-guide rows; source URLs removed.`);
