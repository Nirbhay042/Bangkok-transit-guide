import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inputPath = path.join(projectRoot, 'src/data/bangkok-bus-routes.json');
const outputPath = path.join(projectRoot, 'src/data/bangkok-bus-routes-public.json');
const sourceData = JSON.parse(await readFile(inputPath, 'utf8'));

const stopNameCorrections = new Map([
  ['Across From Nakhon Luang Shoppositeing', 'Opposite Nakhon Luang Shopping Center'],
  ['Nakorn Luang Shoppositeing', 'Nakhon Luang Shopping Center'],
  ['Wararat Shoppositeing Center', 'Wararat Shopping Center'],
  ['Worarat Shoppositeing Center', 'Opposite Wararat Shopping Center'],
  ['Oodland Supermarket, Phleng', 'Foodland Supermarket, Wat Phleng'],
  ['Hospital Srivijaya, Wadrwk', 'Srivichai Hospital, Wat Ruak'],
  ['Opposite The Hospital Srivijaya, Wadrwk', 'Opposite Srivichai Hospital, Wat Ruak'],
  ['Phong Estate Opposite, The Opposite. Pharmaceuticals, Wadrwk', 'Wat Ruak Bang Bamru, Baan Banharn Silpa-archa'],
  ['Village Market, Opposite The School Construction Drawings And Engineering', 'Khlong Tan Market, opposite the school of construction drafting and mechanics'],
  ['Chok Opposite Lotus, Revenue Office, Nong Chok, Co. In. Connect Interview Thousand Grant', 'Opposite Lotus Nong Chok, Nong Chok Revenue Office, Chueam Samphan'],
  ['Oposite Phutthamonthon 3 Soi 2', 'Opposite Phutthamonthon Sai 3 Soi 2'],
  ['Many Place Coffee&Bekery', 'Many Place Coffee & Bakery'],
]);
const publicLabel = (value) => {
  let label = String(value ?? '');
  for (const [sourceName, displayName] of [...stopNameCorrections].sort((left, right) => right[0].length - left[0].length)) {
    label = label.replaceAll(sourceName, displayName);
  }
  return label
    .replace(/(\d+)(st|nd|rd|th)\b/gi, (_, number, suffix) => `${number}${suffix.toLowerCase()}`)
    .replace(/(['’])S\b/g, '$1s');
};
const isExpresswayAnnotation = (name) => /^\(?\s*บนทางด่วน\s*\)?$/u.test(name.trim());
const routes = sourceData.routes.map((route) => {
  const { detailUrl: _detailUrl, ...publicRoute } = route;
  const nextSequenceByDirection = new Map();
  const stops = route.stops
    .filter((stop) => !isExpresswayAnnotation(stop.name))
    .map((stop) => {
      const { sourceUrl: _sourceUrl, ...publicStop } = stop;
      const sequence = (nextSequenceByDirection.get(stop.direction) ?? 0) + 1;
      nextSequenceByDirection.set(stop.direction, sequence);
      return {
        ...publicStop,
        name: publicLabel(stop.name),
        sequence,
      };
    });

  const summary = route.summary ? { ...route.summary } : null;
  if (summary) {
    for (const field of ['inboundRoute', 'outboundRoute']) {
      if (typeof summary[field] === 'string') summary[field] = publicLabel(summary[field]);
    }
    if ('inboundStopCount' in summary) {
      summary.inboundStopCount = stops.filter((stop) => stop.direction === 'Inbound').length;
    }
    if ('outboundStopCount' in summary) {
      summary.outboundStopCount = stops.filter((stop) => stop.direction === 'Outbound').length;
    }
    if ('totalStopCount' in summary) summary.totalStopCount = stops.length;
  }

  return { ...publicRoute, summary, stops };
});

const hasPublishedHours = (value) => typeof value === 'string'
  && !/not listed|not available/i.test(value)
  && /(?:\b\d{1,2}[.:]\d{2}\s*(?:-|–|to)\s*\d{1,2}[.:]\d{2}\b|24\s*ชั่วโมง)/i.test(value);
const listedStopEntries = routes.reduce((total, route) => total + route.stops.length, 0);
const routeCounts = {
  routes: routes.length,
  bmta: routes.filter((route) => route.summary?.operator === 'BMTA').length,
  thaiSmileBus: routes.filter((route) => route.summary?.operator === 'TSB').length,
  operatorNotListed: routes.filter((route) => !['BMTA', 'TSB'].includes(route.summary?.operator)).length,
  frequent: routes.filter((route) => route.summary?.frequent === true).length,
  hours: routes.filter((route) => hasPublishedHours(route.summary?.operatingHours)).length,
  stopEntries: listedStopEntries,
};
const summaryOverrides = new Map([
  ['Total Unique Bus Lines', {
    topic: 'Route Listings',
    value: String(routeCounts.routes),
    notes: 'Bus route listings included in this guide.',
  }],
  ['BMTA Bus Lines (tagged)', {
    value: String(routeCounts.bmta),
    notes: 'Routes listed under BMTA.',
  }],
  ['Thai Smile Bus / TSB Lines (tagged)', {
    value: String(routeCounts.thaiSmileBus),
    notes: 'Routes listed under Thai Smile Bus.',
  }],
  ['Unspecified Operator Lines', {
    value: String(routeCounts.operatorNotListed),
    notes: 'Routes without a listed operator.',
  }],
  ['Frequent Lines (Starred)', {
    topic: 'Frequent Routes',
    value: String(routeCounts.frequent),
    notes: 'Routes marked as frequent.',
  }],
  ['Lines with Operating Hours Listed', {
    topic: 'Routes with Hours Shown',
    value: String(routeCounts.hours),
    notes: 'Routes with operating hours shown.',
  }],
  ['Total Bus Stop Entries', {
    value: String(routeCounts.stopEntries),
    notes: 'Ordered stop entries across the listed routes.',
  }],
]);

const guideRows = [];
let inAvailabilityNotes = false;
for (const row of sourceData.operatorGuideRows) {
  const heading = row.topic.match(/^\d+\.\s*(.+)$/);
  if (heading) inAvailabilityNotes = /DATA AVAILABILITY/i.test(heading[1]);
  if (inAvailabilityNotes || /transit bangkok|source url/i.test(row.topic)) continue;
  const override = summaryOverrides.get(row.topic);
  guideRows.push({
    ...row,
    ...(override ?? {}),
    value: (override?.value ?? row.value)
      .replace(/^Status on transitbangkok\.com$/i, 'Status')
      .replace(/Not published on site/gi, 'Not available'),
    notes: (override?.notes ?? row.notes)
      .replace(/All lines listed on bangkok_buses\.html/gi, 'All routes are included in this guide')
      .replace(/No operator tag shown on site/gi, 'Operator information is unavailable')
      .replace(/Overview states /gi, '')
      .replace(/Mapped per line by operator in Sheet 1 \+ full table here/gi, 'General operator fare guidance; not route-specific')
      .replace(/Per-line Operating Hours included in Sheet 1/gi, 'Operating hours appear where available'),
  });
}

const directoryStops = (sourceData.directoryStops ?? [])
  .filter(({ name }) => !isExpresswayAnnotation(name))
  .map(({ name, routeCodes, latitude, longitude }) => ({
    name: publicLabel(name),
    routeCodes,
    ...(Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : {}),
  }));

const publicData = {
  directoryCount: routes.length,
  summaryCount: routes.filter((route) => Boolean(route.summary)).length,
  routes,
  directoryStops,
  operatorGuideRows: guideRows,
};

const serialized = JSON.stringify(publicData);
if (/transitbangkok|transit\s+bangkok|sourceurl|detailurl|sourceworkbook|directorysource|overviewsource|source url|source workbook|bangkok_buses\.html|sheet\s*1|not published on site|overview states|https?:\/\//i.test(serialized)) {
  throw new Error('Public bus data still contains source references.');
}
if (/shoppositeing|connect interview thousand grant|\bwadrwk\b|\boodland\b|\boposite\b|\bbekery\b|\d+(?:ST|ND|RD|TH)\b|['’]S\b/.test(serialized)) {
  throw new Error('A verified malformed stop label is still published.');
}
if (routes.some((route) => route.stops.some((stop) => isExpresswayAnnotation(stop.name)))) {
  throw new Error('An expressway marker is still published as a bus stop.');
}
for (const route of routes) {
  for (const direction of new Set(route.stops.map((stop) => stop.direction))) {
    const sequence = route.stops.filter((stop) => stop.direction === direction).map((stop) => stop.sequence);
    if (sequence.some((value, index) => value !== index + 1)) {
      throw new Error(`Route ${route.code} has a non-contiguous ${direction} stop sequence.`);
    }
  }
  if (route.summary) {
    const actualInbound = route.stops.filter((stop) => stop.direction === 'Inbound').length;
    const actualOutbound = route.stops.filter((stop) => stop.direction === 'Outbound').length;
    if (route.summary.inboundStopCount !== actualInbound
      || route.summary.outboundStopCount !== actualOutbound
      || route.summary.totalStopCount !== route.stops.length) {
      throw new Error(`Route ${route.code} summary counts do not match its published stop sequence.`);
    }
  }
}

await writeFile(outputPath, `${serialized}\n`);
console.log(`Generated public bus data: ${routes.length} routes, ${directoryStops.length} additional stop names; source references removed.`);
