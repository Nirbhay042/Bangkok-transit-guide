import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

const outputRoot = path.join(process.cwd(), 'dist/public');
const sitemap = await readFile(path.join(outputRoot, 'sitemap.xml'), 'utf8');
const robots = await readFile(path.join(outputRoot, 'robots.txt'), 'utf8');
const llms = await readFile(path.join(outputRoot, 'llms.txt'), 'utf8');
const socialImage = await readFile(path.join(outputRoot, 'og-image.png'));
const busManifest = JSON.parse(await readFile(path.join(process.cwd(), 'dist/bus-seo-manifest.json'), 'utf8'));
const artifactToml = await readFile(path.join(process.cwd(), '.replit-artifact/artifact.toml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
if (urls.length < 20) throw new Error(`Expected at least 20 useful public URLs in sitemap; found ${urls.length}.`);
if (new Set(urls).size !== urls.length) throw new Error('Sitemap contains duplicate canonical URLs.');
if (!robots.includes('https://bangkoktransitguide.com/sitemap.xml')) throw new Error('robots.txt does not declare the production sitemap.');
if (!robots.includes('https://bangkoktransitguide.com/api/cms-sitemap.xml')) throw new Error('robots.txt does not declare the dynamic CMS sitemap.');
if (/replit\.(?:app|dev)/i.test(robots)) throw new Error('robots.txt contains a Replit hostname.');
const sitemapPaths = new Set(urls.map((url) => new URL(url).pathname.replace(/\/+$/, '') || '/'));
if (!llms.includes('https://bangkoktransitguide.com/sitemap.xml')
  || !llms.includes('https://bangkoktransitguide.com/api/cms-sitemap.xml')) {
  throw new Error('llms.txt must point to both public sitemaps.');
}
for (const detail of [
  '37,038 supported one-way station pairs',
  '193 stations and 11 rail lines',
  '29,143 station pairs are officially verified',
  '500+ Bangkok hotel listings',
  '500+ Bangkok restaurants',
  '377 bus routes',
  '42,653 route-stop entries',
  '7,293 stop names',
  '194 supported journey pages',
]) {
  if (!llms.includes(detail)) throw new Error(`llms.txt is missing a key product detail: ${detail}`);
}
if (/replit\.(?:app|dev)/i.test(llms)) throw new Error('llms.txt contains a Replit hostname.');
if (/\/(?:admin|account|photos|plan-a-trip)(?:\/|[?#)]|$)/i.test(llms)) {
  throw new Error('llms.txt must not include private or non-indexable pages.');
}
for (const [, link] of llms.matchAll(/\]\((https:\/\/bangkoktransitguide\.com\/[^)]+)\)/g)) {
  if (link.endsWith('.xml')) continue;
  if (!urls.includes(link)) throw new Error(`llms.txt links to a page outside the canonical sitemap: ${link}`);
}
const expectedBusIndexablePaths = [
  ...busManifest.directoryPaths,
  ...busManifest.routePaths,
  ...busManifest.indexableStopPaths,
  ...busManifest.journeyPaths,
].map((route) => route.replace(/\/+$/, '') || '/');
for (const route of expectedBusIndexablePaths) {
  if (!sitemapPaths.has(route)) throw new Error(`Data-backed bus page is missing from the sitemap: ${route}`);
}
for (const route of busManifest.nonIndexableStopPaths) {
  if (sitemapPaths.has(route.replace(/\/+$/, '') || '/')) {
    throw new Error(`A low-coverage bus stop page must not be in the sitemap: ${route}`);
  }
}
for (const route of busManifest.nonIndexableRoutePaths) {
  if (sitemapPaths.has(route.replace(/\/+$/, '') || '/')) {
    throw new Error(`A route with no substantive source details must not be in the sitemap: ${route}`);
  }
}
const busRouteUrls = [...sitemapPaths].filter((route) => route.startsWith('/bus/route/'));
const busStopUrls = [...sitemapPaths].filter((route) => route.startsWith('/bus/stop/'));
const busJourneyUrls = [...sitemapPaths].filter((route) => route.startsWith('/bus/from/'));
if (busRouteUrls.length !== busManifest.routePaths.length
  || busStopUrls.length !== busManifest.indexableStopPaths.length
  || busJourneyUrls.length !== busManifest.journeyPaths.length) {
  throw new Error('Bus sitemap counts do not match the generated eligible page counts.');
}
for (const [from, to] of [
  ['/bus/routes', '/bus/routes/index.html'],
  ['/bus/routes/', '/bus/routes/index.html'],
  ['/bus/stops', '/bus/stops/index.html'],
  ['/bus/stops/', '/bus/stops/index.html'],
  ['/bus/fares', '/bus/fares/index.html'],
  ['/bus/fares/', '/bus/fares/index.html'],
  ['/bus/search', '/bus/search/index.html'],
  ['/bus/search/', '/bus/search/index.html'],
  ['/bus/stop/*', '/bus/stop/*index.html'],
  ['/bus/from/*', '/bus/from/*index.html'],
]) {
  if (!artifactToml.includes(`from = "${from}"`) || !artifactToml.includes(`to = "${to}"`)) {
    throw new Error(`Missing static-host rewrite for data-backed bus URLs: ${from}`);
  }
}
for (const route of busManifest.generatedRoutePaths) {
  const canonicalPath = route.replace(/\/+$/, '');
  const destination = `${canonicalPath}/index.html`;
  for (const from of [canonicalPath, `${canonicalPath}/`]) {
    if (!artifactToml.includes(`from = "${from}"`) || !artifactToml.includes(`to = "${destination}"`)) {
      throw new Error(`Missing exact static-host rewrite for bus route page: ${from}`);
    }
  }
}
const notFoundHtml = await readFile(path.join(outputRoot, '404.html'), 'utf8');
if (!/name="robots" content="noindex,follow"/i.test(notFoundHtml) || !notFoundHtml.includes('/bus/')) {
  throw new Error('The custom 404 page must be noindex and link to the bus directory.');
}

const rootHtml = await readFile(path.join(outputRoot, 'index.html'), 'utf8');
const busHubHtml = await readFile(path.join(outputRoot, 'bus/index.html'), 'utf8');
const busDirectoryHtml = Object.fromEntries(await Promise.all(busManifest.directoryPaths.map(async (route) => [
  route,
  await readFile(path.join(outputRoot, route.replace(/^\/|\/$/g, ''), 'index.html'), 'utf8'),
])));
const busSearchHtml = await readFile(path.join(outputRoot, busManifest.searchPath.replace(/^\/|\/$/g, ''), 'index.html'), 'utf8');
const appSource = await readFile(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
const guideCategorySource = await readFile(path.join(process.cwd(), 'src/pages/GuideCategoryPage.tsx'), 'utf8');
const guideCardSource = await readFile(path.join(process.cwd(), 'src/components/GuideCard.tsx'), 'utf8');
const seoManagerSource = await readFile(path.join(process.cwd(), 'src/components/SeoManager.tsx'), 'utf8');
if (!seoManagerSource.includes('getBusDirectorySeoMetadata(pathname)')
  || !seoManagerSource.includes('applyBusSeoMetadata(busDirectoryMetadata)')) {
  throw new Error('The runtime SEO manager must preserve indexable metadata for bus directory pages.');
}
const getRouteMarkup = (route) => {
  const escapedRoute = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const markup = appSource.match(new RegExp(`<Route path="${escapedRoute}">([\\s\\S]*?)<\\/Route>`))?.[1];
  if (!markup) throw new Error(`Route is missing from the app: ${route}`);
  return markup;
};
for (const route of [
  '/guide/hotels',
  '/guide/hotels/:hotelId',
  '/guide/restaurants',
  '/guide/restaurants/:entryId',
  '/guide/markets',
  '/guide/attractions',
  '/guide/attractions/:entryId',
  '/guide/metro',
  '/guide/metro/info',
  '/guide/areas',
]) {
  if (getRouteMarkup(route).includes('FeatureAccessGate')) {
    throw new Error(`Public read-only guide is still gated behind sign-in: ${route}`);
  }
}
for (const route of ['/profile', '/notifications', '/settings', '/subscribe', '/shared-trips/:token', '/community']) {
  if (getRouteMarkup(route).includes('FeatureAccessGate')) {
    throw new Error(`A traveler page is still blocked by a forced sign-in gate: ${route}`);
  }
}
for (const route of ['/plan-a-trip', '/plan-a-trip/:id', '/photos']) {
  if (!getRouteMarkup(route).includes('AdminOnlyRoute')) {
    throw new Error(`An admin-only traveler page is missing its access guard: ${route}`);
  }
}
const favoriteHandler = guideCategorySource.match(/function toggleFavorite\(placeId: string\) \{([\s\S]*?)\n  \}/)?.[1];
if (!favoriteHandler?.includes('saveGuestFavoriteIds')) {
  throw new Error('Guests must be able to save guide favorites on this device.');
}
const guestTripsSource = await readFile(path.join(process.cwd(), 'src/lib/guestTrips.ts'), 'utf8');
if (!guestTripsSource.includes('localStorage') || !guestTripsSource.includes('createGuestTrip')) {
  throw new Error('Guest itineraries must be stored locally without an account.');
}
for (const prompt of [
  '!isSignedIn ? <SignInNudge>Sign in to leave a traveler note.',
  '!isSignedIn ? <SignInNudge>Sign in to rate this place.',
]) {
  if (!guideCardSource.includes(prompt)) {
    throw new Error(`Public guide write action lost its sign-in prompt: ${prompt}`);
  }
}
for (const route of ['/guide/restaurants', '/bus', '/guide/metro', '/guide/metro/info', '/guide/areas']) {
  if (!urls.some((url) => new URL(url).pathname.replace(/\/+$/, '') === route)) {
    throw new Error(`Expected public page is missing from the sitemap: ${route}`);
  }
}
if (sitemapPaths.has('/plan-a-trip')) {
  throw new Error('The admin-only trip planner must not appear in the public sitemap.');
}
for (const route of ['/plan-a-trip', '/photos', '/admin', '/moderation', '/profile', '/settings', '/notifications']) {
  const html = await readFile(path.join(outputRoot, route.slice(1), 'index.html'), 'utf8');
  if (!/name="robots" content="noindex,follow"/i.test(html)) {
    throw new Error(`A non-public account or admin page must be noindex: ${route}`);
  }
  if (sitemapPaths.has(route)) {
    throw new Error(`A non-public account or admin page must not appear in the sitemap: ${route}`);
  }
}
const areaGuideSlugs = ['siam', 'sukhumvit', 'silom', 'asok', 'chatuchak', 'pratunam', 'riverside', 'thonglor'];
for (const slug of areaGuideSlugs) {
  const route = `/guide/areas/${slug}`;
  if (!urls.some((url) => new URL(url).pathname.replace(/\/+$/, '') === route)) {
    throw new Error(`Expected area guide is missing from the sitemap: ${route}`);
  }
  const html = await readFile(path.join(outputRoot, route.slice(1), 'index.html'), 'utf8');
  if (!html.includes('Nearby rail stations') || !html.includes('From the airports') || !html.includes('Places to visit')) {
    throw new Error(`Area guide is missing its public planning content: ${route}`);
  }
}
for (const oldRoute of ['/guide', '/guide/food', '/guide/streets', '/guide/places', '/guide/markets', '/guide/attractions', '/guide/metro/timings', '/map', '/dashboard', '/trips']) {
  if (urls.some((url) => new URL(url).pathname.replace(/\/+$/, '') === oldRoute)) {
    throw new Error(`Legacy route must not appear in the public sitemap: ${oldRoute}`);
  }
}
const legacyRedirects = [
  ['/guide', '/guide/metro'],
  ['/guide/food', '/guide/restaurants'],
  ['/guide/streets', '/guide/areas'],
  ['/guide/places', '/guide/areas'],
  ['/guide/markets', '/guide/areas'],
  ['/guide/attractions', '/guide/areas'],
  ['/guide/metro/timings', '/guide/metro'],
  ['/map', '/guide/metro'],
  ['/dashboard', '/guide/metro'],
  ['/trips', '/plan-a-trip'],
];
const restaurantDetail = urls.find((url) => new URL(url).pathname.startsWith('/guide/restaurants/'));
if (restaurantDetail) {
  const newPath = new URL(restaurantDetail).pathname.replace(/\/+$/, '');
  legacyRedirects.push([newPath.replace('/guide/restaurants', '/guide/food'), newPath]);
}
for (const [oldPath, newPath] of legacyRedirects) {
  const route = oldPath.replace(/^\/|\/$/g, '');
  const html = await readFile(path.join(outputRoot, route, 'index.html'), 'utf8');
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  if (canonical !== `https://bangkoktransitguide.com${newPath}/`) {
    throw new Error(`Legacy URL does not canonicalize to its replacement: ${oldPath} -> ${canonical}`);
  }
  if (!/name="robots" content="noindex,follow"/i.test(html)) {
    throw new Error(`Legacy URL must be noindex: ${oldPath}`);
  }
  if (!html.includes(`window.location.replace("${newPath}/"+window.location.search+window.location.hash)`)) {
    throw new Error(`Legacy URL does not redirect with query and hash preserved: ${oldPath}`);
  }
}
const redirectScript = [...rootHtml.matchAll(/<script>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .find((script) => script.includes("window.location.hostname.toLowerCase() !== 'bangkoktransitguide.replit.app'"));
if (!redirectScript) throw new Error('Missing early Replit-alias redirect script.');
const runRedirect = (hostname) => {
  let destination = null;
  runInNewContext(redirectScript, {
    window: {
      location: {
        hostname,
        pathname: '/guide/restaurants/',
        search: '?source=share',
        hash: '#restaurant',
        replace(value) {
          destination = value;
        },
      },
    },
  });
  return destination;
};
if (
  runRedirect('BangkokTransitGuide.replit.app')
    !== 'https://bangkoktransitguide.com/guide/restaurants/?source=share#restaurant'
  || runRedirect('bangkoktransitguide.com') !== null
) {
  throw new Error('Replit-alias redirect does not preserve the route or incorrectly affects the canonical domain.');
}
if (socialImage.toString('ascii', 1, 4) !== 'PNG') throw new Error('Open Graph image is not a PNG file.');
if (socialImage.readUInt32BE(16) !== 1200 || socialImage.readUInt32BE(20) !== 630) {
  throw new Error('Open Graph image must be 1200×630 pixels.');
}
for (const group of busManifest.featuredLinks) {
  for (const item of group.links) {
    if (!busHubHtml.includes(`href="${item.path}"`)) {
      throw new Error(`Bus hub is missing an internal bus link: ${item.path}`);
    }
  }
}
for (const route of busManifest.generatedRoutePaths) {
  if (!busDirectoryHtml['/bus/routes'].includes(`href="${route}"`)) {
    throw new Error(`Bus directory raw HTML is missing a route record link: ${route}`);
  }
}
for (const route of busManifest.indexableStopPaths) {
  if (!busDirectoryHtml['/bus/stops'].includes(`href="${route}"`)) {
    throw new Error(`Bus stop directory raw HTML is missing an indexable stop link: ${route}`);
  }
}
for (const [route, expectedHeading] of [
  ['/bus/routes', 'Bus Routes'],
  ['/bus/stops', 'Bus Stops'],
  ['/bus/fares', 'Fares &amp; Operators'],
]) {
  const html = busDirectoryHtml[route];
  if (!html || !html.includes(`<h1>${expectedHeading}</h1>`)) {
    throw new Error(`Bus directory page is missing its page-specific heading: ${route}`);
  }
  const robotTags = [...html.matchAll(/<meta name="robots" content="([^"]*)"/gi)];
  if (robotTags.length !== 1 || robotTags[0][1] !== 'index,follow') {
    throw new Error(`Bus directory page must have one indexable robots tag: ${route}`);
  }
}
if (!/name="robots" content="noindex,follow"/i.test(busSearchHtml)
  || !busSearchHtml.includes('<h1>Search bus routes</h1>')
  || sitemapPaths.has('/bus/search')) {
  throw new Error('The bus search page must have its own raw heading, stay noindex, and remain out of the sitemap.');
}
if (!busDirectoryHtml['/bus/routes'].includes('<summary>Network overview</summary>')) {
  throw new Error('The bus route directory raw HTML is missing its network overview.');
}
if (!busDirectoryHtml['/bus/fares'].includes('8 Baht')
  || !busDirectoryHtml['/bus/fares'].includes('15 - 25 Baht')
  || !busDirectoryHtml['/bus/fares'].includes('Passenger guide')) {
  throw new Error('The bus fares page is missing operator or passenger-guide details.');
}
for (const route of busManifest.routePathsWithStops) {
  const routeFile = path.join(outputRoot, route.replace(/^\/|\/$/g, ''), 'index.html');
  const html = await readFile(routeFile, 'utf8');
  if (!html.includes('Stops by direction') || !html.includes('/bus/stop/')) {
    throw new Error(`Bus route page is missing crawlable stop links: ${route}`);
  }
}
const sampleDetailedRoute = busManifest.routePathsWithStops.find((route) => busManifest.routePaths.includes(route));
if (sampleDetailedRoute) {
  const html = await readFile(path.join(outputRoot, sampleDetailedRoute.replace(/^\/|\/$/g, ''), 'index.html'), 'utf8');
   if (!html.includes('Inbound stops') || !html.includes('Outbound stops') || !html.includes('Frequent route')) {
    throw new Error(`A bus route page is missing its direction counts or frequent-route value: ${sampleDetailedRoute}`);
  }
}
for (const route of busManifest.summaryOnlyRoutePaths) {
  const routeFile = path.join(outputRoot, route.replace(/^\/|\/$/g, ''), 'index.html');
  const html = await readFile(routeFile, 'utf8');
   if (!html.includes('No ordered stops are listed for this route.')) {
    throw new Error(`A summary-only route page must label its missing stop sequence: ${route}`);
  }
}
for (const route of busManifest.journeyPaths) {
  const journeyFile = path.join(outputRoot, route.replace(/^\/|\/$/g, ''), 'index.html');
  const html = await readFile(journeyFile, 'utf8');
  if (!html.includes('Routes serving this journey') || !html.includes('/bus/route/')) {
    throw new Error(`Journey page is missing crawlable route links: ${route}`);
  }
}
for (const route of [
  busManifest.routePaths[0],
  busManifest.indexableStopPaths[0],
  busManifest.journeyPaths[0],
].filter(Boolean)) {
  const normalized = route.replace(/^\/|\/$/g, '');
  const nestedFile = path.join(outputRoot, normalized, 'index.html');
  const flatFile = path.join(outputRoot, `${normalized}index.html`);
  await readFile(nestedFile, 'utf8');
  await readFile(flatFile, 'utf8');
}
const sampleNoIndexStop = busManifest.nonIndexableStopPaths[0];
if (sampleNoIndexStop) {
  const stopFile = path.join(outputRoot, sampleNoIndexStop.replace(/^\/|\/$/g, ''), 'index.html');
  const html = await readFile(stopFile, 'utf8');
  if (!/name="robots" content="noindex,follow"/i.test(html)
    || !html.includes(`href="https://bangkoktransitguide.com${sampleNoIndexStop}"`)) {
    throw new Error(`A low-coverage bus stop page should be noindex: ${sampleNoIndexStop}`);
  }
}
const sampleNoIndexRoute = busManifest.nonIndexableRoutePaths[0];
if (sampleNoIndexRoute) {
  const routeFile = path.join(outputRoot, sampleNoIndexRoute.replace(/^\/|\/$/g, ''), 'index.html');
  const html = await readFile(routeFile, 'utf8');
  if (!/name="robots" content="noindex,follow"/i.test(html)
    || !html.includes(`href="https://bangkoktransitguide.com${sampleNoIndexRoute}"`)) {
    throw new Error(`A route with no substantive detail should exist but be noindex: ${sampleNoIndexRoute}`);
  }
}

const titles = new Set();
const headings = new Set();
for (const url of urls) {
  const parsed = new URL(url);
  if (parsed.origin !== 'https://bangkoktransitguide.com') {
    throw new Error(`Sitemap contains a non-canonical host: ${url}`);
  }
  const route = decodeURIComponent(parsed.pathname).replace(/^\/|\/$/g, '');
  const htmlPath = route ? path.join(outputRoot, route, 'index.html') : path.join(outputRoot, 'index.html');
  const html = await readFile(htmlPath, 'utf8');
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1];
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  const ogUrl = html.match(/<meta property="og:url" content="([^"]*)"/i)?.[1];
  const robotsMeta = html.match(/<meta name="robots" content="([^"]*)"/i)?.[1];
  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/i)?.[1];
  const twitterImage = html.match(/<meta name="twitter:image" content="([^"]+)"/i)?.[1];
  const ogImageType = html.match(/<meta property="og:image:type" content="([^"]+)"/i)?.[1];
  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
    ?.replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title || !description || !canonical) throw new Error(`Missing title, description, or canonical on ${parsed.pathname}`);
  if (titles.has(title)) throw new Error(`Duplicate title in sitemap: ${title}`);
  titles.add(title);
  if (!heading) throw new Error(`Missing prerendered H1 text on ${parsed.pathname}`);
  if (headings.has(heading)) throw new Error(`Duplicate prerendered H1 in sitemap: ${heading}`);
  headings.add(heading);
  if (canonical !== url) throw new Error(`Canonical mismatch on ${parsed.pathname}: ${canonical}`);
  if (ogUrl !== url) throw new Error(`Open Graph URL mismatch on ${parsed.pathname}: ${ogUrl}`);
  if (robotsMeta !== 'index,follow') throw new Error(`Public guide is not indexable on ${parsed.pathname}: ${robotsMeta}`);
  if (!html.includes("window.location.hostname.toLowerCase() !== 'bangkoktransitguide.replit.app'")) {
    throw new Error(`Missing Replit-alias redirect guard on ${parsed.pathname}`);
  }
  if (h1Count !== 1) throw new Error(`Expected one prerendered H1 on ${parsed.pathname}; found ${h1Count}`);
  if (!html.includes('application/ld+json')) throw new Error(`Missing structured data on ${parsed.pathname}`);
  const structuredDataText = html.match(/<script id="route-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/i)?.[1];
  if (!structuredDataText) throw new Error(`Missing route structured data on ${parsed.pathname}`);
  const structuredData = JSON.parse(structuredDataText);
  const faqNode = structuredData['@graph']?.find((node) => node['@type'] === 'FAQPage');
  const renderedFaqCount = (html.match(/class="seo-faq-section__grid"/g) ?? []).length
    ? (html.match(/<article><h3>/g) ?? []).length
    : 0;
  const structuredFaqCount = faqNode?.mainEntity?.length ?? 0;
  if (renderedFaqCount !== structuredFaqCount) {
    throw new Error(`FAQ content and structured data do not match on ${parsed.pathname}.`);
  }
  if (ogImage !== 'https://bangkoktransitguide.com/og-image.png' || twitterImage !== ogImage || ogImageType !== 'image/png') {
    throw new Error(`Missing or inconsistent PNG social image tags on ${parsed.pathname}`);
  }

  for (const match of html.matchAll(/<a\b[^>]*href="([^"]+)"/gi)) {
    const href = match[1];
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    const route = decodeURIComponent(href.split(/[?#]/, 1)[0] || '/').replace(/^\/+|\/+$/g, '');
    const target = route && path.extname(route)
      ? path.join(outputRoot, route)
      : path.join(outputRoot, route, ...(route ? ['index.html'] : ['index.html']));
    try {
      await readFile(target);
    } catch {
      throw new Error(`Broken internal link on ${parsed.pathname}: ${href} -> ${target}`);
    }
  }
}

for (const route of ['/sign-in', '/sign-up', '/guide', '/map', '/dashboard', '/profile', '/settings', '/trips', '/notifications', '/moderation', '/community', '/photos', '/shared-trips', '/subscribe', '/guide/metro/timings']) {
  const html = await readFile(path.join(outputRoot, route.slice(1), 'index.html'), 'utf8');
  if (!html.includes("window.location.hostname.toLowerCase() !== 'bangkoktransitguide.replit.app'")) {
    throw new Error(`Missing Replit-alias redirect guard on private route ${route}`);
  }
  if (!/name="robots" content="noindex,follow"/i.test(html)) {
    throw new Error(`Private or legacy route should be noindex: ${route}`);
  }
  if (urls.some((url) => new URL(url).pathname.replace(/\/+$/, '') === route)) {
    throw new Error(`Private or legacy route must not appear in the sitemap: ${route}`);
  }
}

console.log(`SEO audit passed: ${urls.length} unique public pages, including ${busRouteUrls.length} bus routes, ${busStopUrls.length} indexable stops, and ${busJourneyUrls.length} journeys; metadata, links, redirects, 404 page, and structured data validated.`);
