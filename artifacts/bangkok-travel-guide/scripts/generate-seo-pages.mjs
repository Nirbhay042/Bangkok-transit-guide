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
    ['/guide/metro', 'Metro'],
    ['/guide/hotels', 'Hotels'],
    ['/guide/restaurants', 'Restaurants'],
    ['/guide/attractions', 'Attractions'],
    ['/guide/markets', 'Markets'],
    ['/guide', 'Guide'],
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
        : page.path === '/guide'
          ? `<section><h2>Explore Bangkok by place</h2><p>Browse public locations and directions. Sign in only when you want to save personal places.</p>${link('/guide/hotels', 'Browse hotels')} · ${link('/guide/restaurants', 'Browse restaurants')}</section>`
          : page.path === '/plan-a-trip'
            ? `<section><h2>Build a personal itinerary</h2><p>Review Bangkok guides before creating a private trip plan.</p>${link('/guide/metro', 'Plan a Metro journey')} · ${link('/guide/attractions', 'Browse attractions')}</section>`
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

try {
  const [{ SEO_PAGES, SEO_ROUTE_REDIRECTS, PROGRAMMATIC_GUIDE_ENTRIES, AREA_GUIDE_SEO_ENTRIES, SITE_ORIGIN, buildStructuredData, canonicalUrlForPath, getGuideDetailPath, getSeoPage, getSeoRouteRedirect }, { guideEntries }, { seoFaqTranslations }] = await Promise.all([
    vite.ssrLoadModule('/src/lib/seo.ts'),
    vite.ssrLoadModule('/src/data/guide.ts'),
    vite.ssrLoadModule('/src/i18n/seoFaqTranslations.ts'),
  ]);

  const indexablePages = SEO_PAGES
    .filter((page) => page.indexable !== false)
    .map((page) => getSeoPage(page.path));
  const programmaticPages = PROGRAMMATIC_GUIDE_ENTRIES.map((entry) => getSeoPage(getGuideDetailPath(entry)));
  const areaGuidePages = AREA_GUIDE_SEO_ENTRIES.map((area) => getSeoPage(`/guide/areas/${area.slug}`));
  const pages = [...indexablePages, ...programmaticPages, ...areaGuidePages];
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
  console.log(`Generated ${pages.length} indexable route pages and sitemap.xml (${programmaticPages.length} data-backed detail pages).`);
} finally {
  await vite.close();
}
