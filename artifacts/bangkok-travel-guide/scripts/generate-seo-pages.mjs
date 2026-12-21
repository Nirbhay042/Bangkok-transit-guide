import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';

process.env.NODE_ENV = 'production';
process.env.PORT ||= '25833';
process.env.BASE_PATH ||= '/';

const projectRoot = process.cwd();
const outputRoot = path.join(projectRoot, 'dist/public');
const builtShell = await readFile(path.join(outputRoot, 'index.html'), 'utf8');
const vite = await createServer({
  configFile: path.join(projectRoot, 'vite.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');
const escapeJsonForHtml = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const routeFilePath = (route) => path.join(outputRoot, route === '/' ? 'index.html' : route.replace(/^\/|\/$/g, ''), ...(route === '/' ? [] : ['index.html']));
const routeUrl = (origin, route) => `${origin}${route === '/' ? '/' : `${route}/`}`;
const link = (pathName, label) => `<a href="${escapeHtml(pathName)}">${escapeHtml(label)}</a>`;

function replaceMeta(html, selector, content) {
  const [attribute, value] = selector;
  const expression = new RegExp(`<meta\\s+${attribute}="${value}"\\s+content="[^"]*"\\s*\\/?>`, 'i');
  const replacement = `<meta ${attribute}="${value}" content="${escapeHtml(content)}" />`;
  if (expression.test(html)) return html.replace(expression, replacement);
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

function bodyForPage(page, guideEntries, getGuideDetailPath, areaGuideEntries) {
  const navItems = [
    ['/bus', 'Bus routes'],
    ['/guide/metro', 'Metro'],
    ['/guide/hotels', 'Hotels'],
    ['/guide/restaurants', 'Restaurants'],
    ['/plan-a-trip', 'Plan a trip'],
  ];
  const navigation = `<nav aria-label="Bangkok guide">${navItems.map(([href, label]) => link(href, label)).join(' · ')}</nav>`;
  if (page.areaGuide) {
    const area = page.areaGuide;
    const stations = area.stationNotes.map((station) =>
      `<li><strong>${escapeHtml(station.name)}</strong> · ${escapeHtml(station.line)} — ${escapeHtml(station.note)}</li>`,
    ).join('');
    const airports = area.airportNotes.map((airport) =>
      `<li><strong>${escapeHtml(airport.airport)}</strong> — ${escapeHtml(airport.connection)}</li>`,
    ).join('');
    const places = area.places.map((place) => {
      const name = place.link
        ? `<a href="${escapeHtml(place.link)}" target="_blank" rel="noreferrer">${escapeHtml(place.name)}</a>`
        : escapeHtml(place.name);
      return `<li><strong>${name}</strong> — ${escapeHtml(place.note)}</li>`;
    }).join('');
    return `<main id="seo-prerender" class="seo-prerender"><p>Bangkok neighborhood guide</p><h1>${escapeHtml(area.name)} neighborhood guide</h1><p>${escapeHtml(area.seoDescription)}</p><img src="${escapeHtml(area.image.src)}" alt="${escapeHtml(area.image.alt)}" loading="eager" /><section><h2>Nearby rail stations</h2><ul>${stations}</ul></section><section><h2>From the airports</h2><ul>${airports}</ul></section><section><h2>Places to visit</h2><ul>${places}</ul></section><section><h2>Local timing</h2><h3>${escapeHtml(area.localMoment.title)}</h3><p>${escapeHtml(area.localMoment.note)}</p></section><section><h2>Practical details</h2><ul>${area.practicalNotes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul></section><p>${link('/guide/areas', 'All Bangkok area guides')} · ${link('/guide/metro', 'Open the Bangkok rail planner')}</p>${navigation}</main>`;
  }
  const entry = page.entry;
  if (entry) {
    const categoryLabel = entry.category === 'Food & drink' ? 'Restaurants' : entry.category === 'Places to see' ? 'Attractions' : entry.category;
    const categoryPath = entry.category === 'Hotels' ? '/guide/hotels' : entry.category === 'Food & drink' ? '/guide/restaurants' : '/guide/attractions';
    const station = entry.station ? `<p><strong>Nearby transit:</strong> ${escapeHtml(entry.station)}</p>` : '';
    const advice = entry.advice ? `<section><h2>Planning note</h2><p>${escapeHtml(entry.advice)}</p></section>` : '';
    const official = entry.officialSource && entry.link
      ? `<p><a href="${escapeHtml(entry.link)}" target="_blank" rel="noreferrer">${escapeHtml(entry.officialSource)} official information</a></p>`
      : '';
    return `<main id="seo-prerender" class="seo-prerender"><p>${escapeHtml(categoryLabel)} · Bangkok</p><h1>${escapeHtml(entry.name)}</h1><p>${escapeHtml(entry.detail)}</p><p><strong>Area:</strong> ${escapeHtml(entry.location)}</p>${station}${advice}${official}<p>${link(categoryPath, `Back to ${categoryLabel}`)} · ${link('/guide/metro', 'Open the Bangkok route planner')}</p>${navigation}</main>`;
  }

  if (page.busDirectoryMarkup) {
    return `<main id="seo-prerender" class="seo-prerender bus-seo-prerender"><p>Bangkok bus guide</p><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p>${page.busDirectoryMarkup}${navigation}</main>`;
  }

  let matchingEntries = [];
  if (page.path === '/guide/hotels') matchingEntries = guideEntries.filter((item) => item.category === 'Hotels');
  if (page.path === '/guide/restaurants') matchingEntries = guideEntries.filter((item) => item.category === 'Food & drink');
  if (page.path === '/guide/attractions') matchingEntries = guideEntries.filter((item) => item.category === 'Places to see');
  if (page.path === '/guide/markets') matchingEntries = guideEntries.filter((item) => item.category === 'Streets & neighborhoods');

  const entryList = matchingEntries.length
    ? `<ul>${matchingEntries.map((item) => {
        const destination = getGuideDetailPath(item);
        const name = destination ? link(destination, item.name) : escapeHtml(item.name);
        const extra = [item.location, item.station].filter(Boolean).map(escapeHtml).join(' · ');
        return `<li><strong>${name}</strong>${extra ? ` — ${extra}` : ''}${item.detail ? `<p>${escapeHtml(item.detail)}</p>` : ''}</li>`;
      }).join('')}</ul>`
    : '';

  const pageSpecific = page.path === '/guide/metro'
    ? `<section><h2>Plan a rail journey</h2><p>Choose origin and destination stations to view the route drawn on the transit map, with transfer, distance, estimated time, and fare details when available.</p>${link('/guide/metro/info', 'See the transit line map')}</section>`
    : page.path === '/guide/metro/info'
      ? `<section><h2>Use the line map with the route planner</h2><p>Review the schematic line layout, then open the route planner to select stations and see journey details.</p>${link('/guide/metro', 'Open the route planner')}</section>`
        : page.path === '/bus'
          ? renderBusLinkGroups(page.busLinkGroups ?? [])
        : page.path === '/plan-a-trip'
            ? `<section><h2>Build a personal itinerary</h2><p>Review Bangkok guides before creating a private trip plan.</p>${link('/guide/metro', 'Plan a Metro journey')} · ${link('/bus', 'Browse bus routes')}</section>`
            : page.path === '/guide/areas'
              ? `<section><h2>Eight areas, eight ways into the city</h2><ul>${areaGuideEntries.map((area) => `<li>${link(`/guide/areas/${area.slug}`, area.name)} — ${escapeHtml(area.shortLabel)}</li>`).join('')}</ul></section>`
      : '';

  const faqSection = page.note
    ? `<aside class="seo-price-note" aria-label="Note"><strong>Note</strong><p>${escapeHtml(page.note)}</p></aside>`
    : page.faqs?.length
      ? `<section class="seo-faq-section" aria-labelledby="seo-faq-heading"><h2 id="seo-faq-heading">Common questions</h2><div class="seo-faq-section__grid">${page.faqs.map((faq) => `<article><h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p></article>`).join('')}</div></section>`
      : '';

  return `<main id="seo-prerender" class="seo-prerender"><p>Bangkok Transit Guide</p><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p>${pageSpecific}${entryList}${faqSection}${navigation}</main>`;
}

function renderBusLinkGroups(groups = []) {
  if (!groups.length) return '';
  return `<section aria-labelledby="bus-pages-heading"><h2 id="bus-pages-heading">Explore listed bus routes, stops, and journeys</h2>${groups.map((group) => (
    `<section aria-labelledby="bus-links-${escapeHtml(group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}"><h3 id="bus-links-${escapeHtml(group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">${escapeHtml(group.title)}</h3><ul>${group.links.map((item) => `<li>${link(item.path, item.label)}</li>`).join('')}</ul></section>`
  )).join('')}</section>`;
}

function busNetworkLabel(topic) {
  const labels = {
    'Total Unique Bus Lines': 'Unique bus lines',
    'BMTA Bus Lines (tagged)': 'BMTA routes',
    'Thai Smile Bus / TSB Lines (tagged)': 'Thai Smile Bus routes',
    'Unspecified Operator Lines': 'Routes with no operator listed',
    'Frequent Lines (Starred)': 'Frequent routes',
    'Lines with Operating Hours Listed': 'Routes with operating hours',
    'Total Bus Stop Entries': 'Stop entries',
  };
  return labels[topic] || topic;
}

function createBusDirectoryPages(busIndex, rawBusData) {
  const summaryRows = [];
  let inSummary = false;
  for (const row of rawBusData.operatorGuideRows) {
    const heading = row.topic.match(/^\d+\.\s*(.+)$/);
    if (heading) {
      inSummary = /DATASET SUMMARY/i.test(heading[1]);
      continue;
    }
    if (inSummary) summaryRows.push(`<div><dt>${escapeHtml(busNetworkLabel(row.topic))}</dt><dd>${escapeHtml(row.value || 'Not listed')}</dd></div>`);
  }
  const networkMarkup = `<details><summary>Network overview</summary><dl>${summaryRows.join('')}</dl></details>`;
  const routesMarkup = `${networkMarkup}<ul>${busIndex.routePages.map((page) => (
    `<li>${link(page.path, `${page.route.code} — ${page.route.summary?.displayName || `Bus line ${page.route.code}`}`)}</li>`
  )).join('')}</ul>`;
  const stopMarkup = `<ul>${busIndex.stopPages.filter((page) => page.indexable).map((page) => (
    `<li>${link(page.path, `${page.name} — ${page.routeCount} routes`)}</li>`
  )).join('')}</ul>`;

  const fareGroups = [];
  let currentGroup = null;
  for (const row of rawBusData.operatorGuideRows) {
    const heading = row.topic.match(/^\d+\.\s*(.+)$/);
    if (heading) {
      const title = heading[1];
      if (/DATASET SUMMARY|DATA AVAILABILITY/i.test(title)) {
        currentGroup = null;
        continue;
      }
      const label = /BMTA/i.test(title) ? 'BMTA'
        : /THAI SMILE BUS/i.test(title) ? 'Thai Smile Bus'
          : /GENERAL BUS GUIDE/i.test(title) ? 'Passenger guide'
            : title;
      currentGroup = { title: label, rows: [] };
      fareGroups.push(currentGroup);
      continue;
    }
    currentGroup?.rows.push(row);
  }
  const faresMarkup = fareGroups.map((group) => (
    `<section><h2>${escapeHtml(group.title)}</h2><table><thead><tr><th scope="col">Topic</th><th scope="col">Value</th><th scope="col">Notes</th></tr></thead><tbody>${group.rows.map((row, rowIndex) => (
      `<tr><th scope="row">${escapeHtml(row.topic || 'Not listed')}</th><td>${escapeHtml(row.value || 'Not listed')}</td><td>${escapeHtml(row.notes || 'Not listed')}</td></tr>`
    )).join('')}</tbody></table></section>`
  )).join('');

  const pages = [
    {
      path: '/bus/routes',
      canonicalPath: '/bus/routes',
      title: 'Bangkok Bus Routes | Bangkok Transit Guide',
      description: 'Search Bangkok bus route numbers, alternate numbers, names, and operators.',
      heading: 'Bus Routes',
      intro: `Browse ${busIndex.routePages.length} route listings by number, alternate number, route name, or operator.`,
      indexable: true,
      busDirectoryMarkup: routesMarkup,
    },
    {
      path: '/bus/stops',
      canonicalPath: '/bus/stops',
      title: 'Bangkok Bus Stops | Bangkok Transit Guide',
      description: 'Find Bangkok bus stops and see the routes listed at each stop.',
      heading: 'Bus Stops',
      intro: 'Browse bus stop names and open a stop page to see its listed routes.',
      indexable: true,
      busDirectoryMarkup: stopMarkup,
    },
    {
      path: '/bus/fares',
      canonicalPath: '/bus/fares',
      title: 'Bangkok Bus Fares & Operators | Bangkok Transit Guide',
      description: 'View fare and passenger information for Bangkok bus operators.',
      heading: 'Fares & Operators',
      intro: 'View the fare and passenger information listed for BMTA and Thai Smile Bus.',
      indexable: true,
      busDirectoryMarkup: faresMarkup,
    },
  ];
  return pages;
}

function busDetailBody(entry, kind, busStopPath, busRoutePath) {
  const metadata = entry;
  const breadcrumbs = metadata.breadcrumbs
    .map((item) => link(item.path, item.name))
    .join(' <span aria-hidden="true">›</span> ');
  const breadcrumbNav = `<nav aria-label="Breadcrumb">${breadcrumbs}</nav>`;
  const detailsNote = '<p>Operating hours and fare notes are general guidance; check with the operator before travel.</p>';

  if (kind === 'route') {
    const route = entry.route;
    const summary = route.summary;
    const groups = new Map();
    for (const stop of route.stops) {
      const stops = groups.get(stop.direction) ?? [];
      stops.push(stop);
      groups.set(stop.direction, stops);
    }
    const orderedGroups = [...groups.entries()].map(([direction, stops]) => ({
      direction,
      stops: stops.slice().sort((left, right) => left.sequence - right.sequence),
    }));
    const directionNav = orderedGroups.length > 1
      ? `<nav aria-label="Route directions">${orderedGroups.map(({ direction }) => link(`#bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, direction)).join(' · ')}</nav>`
      : '';
    const facts = [
      ['Route number', route.code],
      ['Alternate number', summary?.alternateNumber],
      ['Operator', summary?.operator && summary.operator !== 'Unspecified' ? summary.operator : ''],
      ['Route type', summary?.routeType],
      ['Operating hours', summary?.operatingHours && !/^not listed$/i.test(summary.operatingHours) ? summary.operatingHours : ''],
      ['Fare note', summary?.fareNote && !/^not listed$/i.test(summary.fareNote) ? summary.fareNote : ''],
      ['Listed stop entries', String(summary?.totalStopCount ?? route.stops.length)],
      ['Inbound stop entries', summary ? String(summary.inboundStopCount) : ''],
      ['Outbound stop entries', summary ? String(summary.outboundStopCount) : ''],
      ['Inbound route', summary?.inboundRoute],
      ['Outbound route', summary?.outboundRoute],
      ['Frequent route', summary ? (summary.frequent ? 'Yes' : 'No') : ''],
    ].filter(([, value]) => value);
    const factsHtml = facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('');
    const directionHtml = orderedGroups.map(({ direction, stops }) => {
      const directionId = `bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const endpointMarkup = first && last
        ? `<p><strong>Starting stop:</strong> ${link(busStopPath(first.name), first.name)} · <strong>Final stop:</strong> ${link(busStopPath(last.name), last.name)}</p>`
        : '';
      const stopList = stops.map((stop) => `<li><span>${escapeHtml(stop.sequence)}</span> ${link(busStopPath(stop.name), stop.name)}</li>`).join('');
      return `<section id="${directionId}"><h2>${escapeHtml(direction === 'Main Route' ? 'Direction not specified' : direction)}</h2>${endpointMarkup}<ol>${stopList}</ol></section>`;
    }).join('');
    return `<main id="seo-prerender" class="seo-prerender bus-seo-prerender">${breadcrumbNav}<p>Bangkok bus route</p><h1>${escapeHtml(metadata.heading)}</h1><p>${escapeHtml(metadata.intro)}</p><section><h2>Route details</h2><dl>${factsHtml}</dl>${directionNav}</section><section><h2>Stops by direction</h2>${directionHtml || '<p>No stop sequence is listed for this route.</p>'}</section>${detailsNote}</main>`;
  }

  if (kind === 'stop') {
    const services = entry.services.map((service) => {
      const previous = service.previousStop ? `<span>Previous: ${link(busStopPath(service.previousStop.name), service.previousStop.name)}</span>` : '<span>No previous stop is listed.</span>';
      const next = service.nextStop ? `<span>Next: ${link(busStopPath(service.nextStop.name), service.nextStop.name)}</span>` : '<span>No next stop is listed.</span>';
      return `<article><h2>${link(busRoutePath(service.route.code), `${service.route.code} — ${service.route.summary?.displayName || `Bus line ${service.route.code}`}`)}</h2><p>${escapeHtml(service.direction)} · stop ${escapeHtml(service.sequence)}</p><nav aria-label="Adjacent stops on route ${escapeHtml(service.route.code)}">${previous} · ${next}</nav></article>`;
    }).join('');
    return `<main id="seo-prerender" class="seo-prerender bus-seo-prerender">${breadcrumbNav}<p>Bus stop</p><h1>${escapeHtml(metadata.heading)}</h1><p>${escapeHtml(metadata.intro)}</p><section><h2>Routes serving this stop</h2>${services || '<p>No routes are listed for this stop.</p>'}</section>${detailsNote}</main>`;
  }

  const journeyServices = entry.matches.map((match) => (
    `<article><h2>${link(busRoutePath(match.route.code), `${match.route.code} — ${match.route.summary?.displayName || `Bus line ${match.route.code}`}`)}</h2><p>${escapeHtml(match.direction)}: ${link(busStopPath(match.fromStop.name), match.fromStop.name)} (stop ${escapeHtml(match.fromStop.sequence)}) to ${link(busStopPath(match.toStop.name), match.toStop.name)} (stop ${escapeHtml(match.toStop.sequence)}).</p></article>`
  )).join('');
  return `<main id="seo-prerender" class="seo-prerender bus-seo-prerender">${breadcrumbNav}<p>Bus journey</p><h1>${escapeHtml(metadata.heading)}</h1><p>${escapeHtml(metadata.intro)}</p><section><h2>Routes serving this journey</h2><p>From ${link(busStopPath(entry.fromStop.name), entry.fromStop.name)} to ${link(busStopPath(entry.toStop.name), entry.toStop.name)}.</p>${journeyServices}</section>${detailsNote}</main>`;
}

async function writeBusPage(entry, kind, builtShell, busSeoMetadata, buildBusPageStructuredData, canonicalUrlForPath, busStopPath, busRoutePath, siteOrigin) {
  const metadata = busSeoMetadata(entry);
  const canonicalUrl = canonicalUrlForPath(metadata.path);
  let html = builtShell
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(metadata.title)}</title>`)
    .replace('<div id="root"></div>', `<div id="root">${busDetailBody({ ...entry, ...metadata }, kind, busStopPath, busRoutePath)}</div>`);
  html = replaceMeta(html, ['name', 'description'], metadata.description);
  html = replaceMeta(html, ['name', 'robots'], metadata.indexable ? 'index,follow' : 'noindex,follow');
  html = replaceMeta(html, ['property', 'og:title'], metadata.title);
  html = replaceMeta(html, ['property', 'og:description'], metadata.description);
  html = replaceMeta(html, ['property', 'og:type'], 'website');
  html = replaceMeta(html, ['property', 'og:url'], canonicalUrl);
  html = replaceMeta(html, ['property', 'og:image'], `${siteOrigin}/og-image.png`);
  html = replaceMeta(html, ['name', 'twitter:title'], metadata.title);
  html = replaceMeta(html, ['name', 'twitter:description'], metadata.description);
  html = replaceMeta(html, ['name', 'twitter:image'], `${siteOrigin}/og-image.png`);
  html = html.replace(/<link rel="canonical" href="[^"]*" \/>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
  html = html.replace(/<script id="route-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script id="route-structured-data" type="application/ld+json">${escapeJsonForHtml(buildBusPageStructuredData(metadata))}</script>`);
  const outputPath = routeFilePath(metadata.path);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, html);
  const flatAliasPath = path.join(outputRoot, `${metadata.path.replace(/^\/|\/$/g, '')}index.html`);
  await writeFile(flatAliasPath, html);
}

try {
  const [{ SEO_PAGES, SEO_ROUTE_REDIRECTS, PROGRAMMATIC_GUIDE_ENTRIES, AREA_GUIDE_SEO_ENTRIES, SITE_ORIGIN, buildStructuredData, canonicalUrlForPath, getGuideDetailPath, getSeoPage, getSeoRouteRedirect }, { guideEntries }, { seoFaqTranslations }, { buildBusSeoIndex, busSeoMetadata, busPageStructuredData, busStopPath, busRoutePath }, rawBusData] = await Promise.all([
    vite.ssrLoadModule('/src/lib/seo.ts'),
    vite.ssrLoadModule('/src/data/guide.ts'),
    vite.ssrLoadModule('/src/i18n/seoFaqTranslations.ts'),
    vite.ssrLoadModule('/src/lib/bus-seo.ts'),
    readFile(path.join(projectRoot, 'src/data/bangkok-bus-routes.json'), 'utf8').then((value) => JSON.parse(value)),
  ]);

  const indexablePages = SEO_PAGES
    .filter((page) => page.indexable !== false)
    .map((page) => getSeoPage(page.path));
  const programmaticPages = PROGRAMMATIC_GUIDE_ENTRIES.map((entry) => getSeoPage(getGuideDetailPath(entry)));
  const areaGuidePages = AREA_GUIDE_SEO_ENTRIES.map((area) => getSeoPage(`/guide/areas/${area.slug}`));
  const busIndex = buildBusSeoIndex(rawBusData);
  const busIndexablePages = [
    ...busIndex.routePages.filter((page) => page.indexable),
    ...busIndex.stopPages.filter((page) => page.indexable),
    ...busIndex.journeyPages,
  ];
  const busDirectoryPages = createBusDirectoryPages(busIndex, rawBusData);
  const busPages = [
    ...busIndex.routePages.map((entry) => ({ entry, kind: 'route' })),
    ...busIndex.stopPages.map((entry) => ({ entry, kind: 'stop' })),
    ...busIndex.journeyPages.map((entry) => ({ entry, kind: 'journey' })),
  ];
  const pages = [...indexablePages, ...programmaticPages, ...areaGuidePages, ...busDirectoryPages, ...busIndexablePages.map((page) => ({
    path: page.path,
    canonicalPath: page.path.replace(/\/+$/, ''),
    title: page.title,
    description: page.description,
    heading: page.heading,
    intro: page.intro,
    indexable: page.indexable !== false,
  }))];
  const busNavigationLinks = [
    { path: '/bus/routes', label: 'Browse bus routes' },
    { path: '/bus/stops', label: 'Find bus stops' },
    { path: '/bus/fares', label: 'Fares and operators' },
  ];
  const busHubPage = indexablePages.find((page) => page.path === '/bus');
  if (busHubPage) busHubPage.busLinkGroups = [
    { title: 'Browse the bus guide', links: busNavigationLinks },
  ];
  for (const [locale, dictionary] of Object.entries(seoFaqTranslations)) {
    for (const page of indexablePages) {
      for (const faq of page.faqs ?? []) {
        if (!dictionary[faq.question] || !dictionary[faq.answer]) {
          throw new Error(`Missing localized GEO answer text for ${locale} on ${page.path}.`);
        }
      }
    }
  }
  const privatePaths = ['/sign-in', '/sign-up', '/profile', '/settings', '/notifications', '/moderation', '/admin', '/community', '/photos', '/shared-trips', '/subscribe'];

  for (const page of pages) {
    const canonicalUrl = canonicalUrlForPath(page.canonicalPath);
    let html = builtShell
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`)
      .replace('<div id="root"></div>', `<div id="root">${bodyForPage(page, guideEntries, getGuideDetailPath, AREA_GUIDE_SEO_ENTRIES)}</div>`);
    html = replaceMeta(html, ['name', 'description'], page.description);
    html = replaceMeta(html, ['name', 'robots'], 'index,follow');
    html = replaceMeta(html, ['property', 'og:title'], page.title);
    html = replaceMeta(html, ['property', 'og:description'], page.description);
    html = replaceMeta(html, ['property', 'og:type'], page.entry ? 'article' : 'website');
    html = replaceMeta(html, ['property', 'og:url'], canonicalUrl);
    html = replaceMeta(html, ['property', 'og:image'], `${SITE_ORIGIN}/og-image.png`);
    html = replaceMeta(html, ['property', 'og:image:type'], 'image/png');
    html = replaceMeta(html, ['name', 'twitter:title'], page.title);
    html = replaceMeta(html, ['name', 'twitter:description'], page.description);
    html = replaceMeta(html, ['name', 'twitter:image'], `${SITE_ORIGIN}/og-image.png`);
    html = html.replace(/<link rel="canonical" href="[^"]*" \/>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    html = html.replace(/<script id="route-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script id="route-structured-data" type="application/ld+json">${escapeJsonForHtml(buildStructuredData(page))}</script>`);
    const outputPath = routeFilePath(page.path);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, html);
  }

  for (const { entry, kind } of busPages) {
    await writeBusPage(entry, kind, builtShell, busSeoMetadata, busPageStructuredData, canonicalUrlForPath, busStopPath, busRoutePath, SITE_ORIGIN);
  }

  const busSearchPage = {
    path: '/bus/search',
    canonicalPath: '/bus/search',
    title: 'Search Bangkok Bus Routes | Bangkok Transit Guide',
    description: 'Search for buses between two listed stops or by bus number.',
    heading: 'Search bus routes',
    intro: 'Enter two listed stops or a bus number to see matching routes.',
    indexable: false,
    busDirectoryMarkup: '<p>Search results depend on the stops or bus number entered.</p>',
  };
  let busSearchHtml = builtShell
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(busSearchPage.title)}</title>`)
    .replace('<div id="root"></div>', `<div id="root">${bodyForPage(busSearchPage, guideEntries, getGuideDetailPath, AREA_GUIDE_SEO_ENTRIES)}</div>`);
  busSearchHtml = replaceMeta(busSearchHtml, ['name', 'description'], busSearchPage.description);
  busSearchHtml = replaceMeta(busSearchHtml, ['name', 'robots'], 'noindex,follow');
  busSearchHtml = replaceMeta(busSearchHtml, ['property', 'og:title'], busSearchPage.title);
  busSearchHtml = replaceMeta(busSearchHtml, ['property', 'og:description'], busSearchPage.description);
  busSearchHtml = replaceMeta(busSearchHtml, ['property', 'og:url'], canonicalUrlForPath(busSearchPage.canonicalPath));
  busSearchHtml = busSearchHtml.replace(/<link rel="canonical" href="[^"]*" \/>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrlForPath(busSearchPage.canonicalPath))}" />`);
  const busSearchOutputPath = routeFilePath(busSearchPage.path);
  await mkdir(path.dirname(busSearchOutputPath), { recursive: true });
  await writeFile(busSearchOutputPath, busSearchHtml);

  for (const route of privatePaths) {
    const page = {
      path: route,
      canonicalPath: route,
      title: 'Sign in | Bangkok Transit Guide',
      description: 'Sign in to access your personal Bangkok Transit Guide account.',
      heading: 'Sign in to Bangkok Transit Guide',
      intro: 'Account and personal pages are not intended for public search results.',
      indexable: false,
    };
    const canonicalUrl = canonicalUrlForPath(route);
    let html = builtShell
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`)
      .replace('<div id="root"></div>', `<div id="root"><main id="seo-prerender"><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p></main></div>`);
    html = replaceMeta(html, ['name', 'description'], page.description);
    html = replaceMeta(html, ['name', 'robots'], 'noindex,follow');
    html = html.replace(/<link rel="canonical" href="[^"]*" \/>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    const outputPath = routeFilePath(route);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, html);
  }

  const legacyAliasPaths = new Set(SEO_ROUTE_REDIRECTS.map(({ from }) => from));
  for (const entry of PROGRAMMATIC_GUIDE_ENTRIES) {
    const destinationPath = getGuideDetailPath(entry);
    if (!destinationPath) continue;
    const redirect = SEO_ROUTE_REDIRECTS.find(({ to }) => destinationPath.startsWith(`${to}/`));
    if (redirect) legacyAliasPaths.add(`${redirect.from}${destinationPath.slice(redirect.to.length)}`);
  }
  for (const route of legacyAliasPaths) {
    const destinationPath = getSeoRouteRedirect(route);
    if (!destinationPath) throw new Error(`Missing destination for legacy URL ${route}.`);
    const page = getSeoPage(destinationPath);
    const canonicalUrl = canonicalUrlForPath(destinationPath);
    const redirectPath = destinationPath === '/' ? '/' : `${destinationPath}/`;
    const redirectScript = `<script>(function(){window.location.replace(${escapeJsonForHtml(redirectPath)}+window.location.search+window.location.hash)})();</script>`;
    let html = builtShell
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`)
      .replace('<div id="root"></div>', `<div id="root"><main id="seo-prerender"><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.intro)}</p>${link(destinationPath, 'Continue to the updated page')}</main></div>`);
    html = replaceMeta(html, ['name', 'description'], page.description);
    html = replaceMeta(html, ['name', 'robots'], 'noindex,follow');
    html = replaceMeta(html, ['property', 'og:title'], page.title);
    html = replaceMeta(html, ['property', 'og:description'], page.description);
    html = replaceMeta(html, ['property', 'og:url'], canonicalUrl);
    html = html.replace(/<link rel="canonical" href="[^"]*" \/>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    html = html.replace(/<script id="route-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script id="route-structured-data" type="application/ld+json">${escapeJsonForHtml(buildStructuredData(page))}</script>`);
    html = html.replace('</head>', `${redirectScript}</head>`);
    const outputPath = routeFilePath(route);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, html);
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${escapeHtml(routeUrl(SITE_ORIGIN, page.canonicalPath))}</loc></url>`).join('\n')}\n</urlset>\n`;
  await writeFile(path.join(outputRoot, 'sitemap.xml'), sitemap);
  await writeFile(path.join(projectRoot, 'dist/bus-seo-manifest.json'), `${JSON.stringify({
    routePaths: busIndex.routePages.filter((page) => page.indexable).map((page) => page.path),
    nonIndexableRoutePaths: busIndex.routePages.filter((page) => !page.indexable).map((page) => page.path),
    generatedRoutePaths: busIndex.routePages.map((page) => page.path),
    routePathsWithStops: busIndex.routePages.filter((page) => page.route.stops.length > 1).map((page) => page.path),
    summaryOnlyRoutePaths: busIndex.routePages.filter((page) => page.route.summary && page.route.stops.length < 2).map((page) => page.path),
    directoryPaths: busDirectoryPages.map((page) => page.path),
    searchPath: busSearchPage.path,
    indexableStopPaths: busIndex.stopPages.filter((page) => page.indexable).map((page) => page.path),
    nonIndexableStopPaths: busIndex.stopPages.filter((page) => !page.indexable).map((page) => page.path),
    journeyPaths: busIndex.journeyPages.map((page) => page.path),
    featuredLinks: [{ title: 'Browse the bus guide', links: busNavigationLinks }],
  }, null, 2)}\n`);
  console.log(`Generated ${pages.length} indexable pages and sitemap.xml, including ${busIndex.routePages.length} bus routes, ${busIndex.stopPages.filter((page) => page.indexable).length} stops, and ${busIndex.journeyPages.length} supported journeys. Wrote ${busIndex.stopPages.length} stop pages total.`);
} finally {
  await vite.close();
}
