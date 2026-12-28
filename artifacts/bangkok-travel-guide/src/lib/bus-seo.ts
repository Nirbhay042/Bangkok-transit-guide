import { DEFAULT_SOCIAL_IMAGE, SITE_ORIGIN, canonicalUrlForPath } from './seo';

export type BusStop = {
  direction: string;
  sequence: number;
  name: string;
};

export type BusSummary = {
  displayName: string;
  alternateNumber: string;
  operator: string;
  fareNote: string;
  routeType: string;
  frequent: boolean | null;
  operatingHours: string;
  inboundStopCount: number;
  outboundStopCount: number;
  totalStopCount: number;
  inboundRoute: string;
  outboundRoute: string;
};

export type BusRoute = {
  code: string;
  summary: BusSummary | null;
  stops: BusStop[];
};

export type BusData = {
  directoryCount: number;
  summaryCount: number;
  routes: BusRoute[];
  directoryStops?: {
    name: string;
    routeCodes: string[];
    latitude?: number;
    longitude?: number;
  }[];
  operatorGuideRows: { topic: string; value: string; notes: string }[];
};

export type BusRoutePage = {
  route: BusRoute;
  slug: string;
  path: string;
  indexable: boolean;
  title: string;
  description: string;
  heading: string;
  intro: string;
  relatedRoutes: BusRoute[];
};

export type BusStopService = {
  route: BusRoute;
  direction: string;
  sequence: number;
  previousStop?: BusStop;
  nextStop?: BusStop;
};

export type BusStopPage = {
  slug: string;
  path: string;
  name: string;
  services: BusStopService[];
  relatedRoutes: BusRoute[];
  routeCount: number;
  indexable: boolean;
  title: string;
  description: string;
  heading: string;
  intro: string;
};

export type BusJourneyService = {
  route: BusRoute;
  direction: string;
  fromStop: BusStop;
  toStop: BusStop;
};

export type BusJourneyPage = {
  slug: string;
  path: string;
  fromStop: BusStop;
  toStop: BusStop;
  matches: BusJourneyService[];
  title: string;
  description: string;
  heading: string;
  intro: string;
};

export type BusSeoLinkGroup = {
  title: string;
  links: { path: string; label: string }[];
};

export type BusSeoIndex = {
  routePages: BusRoutePage[];
  stopPages: BusStopPage[];
  journeyPages: BusJourneyPage[];
  featuredLinks: BusSeoLinkGroup[];
};

export type BusSeoMetadata = {
  path: string;
  title: string;
  description: string;
  heading: string;
  indexable: boolean;
  breadcrumbs: { name: string; path: string }[];
};

export type BusDirectorySeoPage = {
  path: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
};

export const BUS_DIRECTORY_SEO_PAGES: BusDirectorySeoPage[] = [
  {
    path: '/bus/routes',
    title: 'Bangkok Bus Routes | Bangkok Transit Guide',
    description: 'Search Bangkok bus routes by number, alternate number, route name, or operator. Open listings to review stops, directions, and service info for your trip.',
    heading: 'Bus Routes',
    intro: 'Browse bus route listings by number, alternate number, route name, or operator.',
  },
  {
    path: '/bus/stops',
    title: 'Bangkok Bus Stops | Bangkok Transit Guide',
    description: 'Find Bangkok bus stops and the routes serving each location. Open a stop page to review directions, adjacent stops, and listed route details for a city trip.',
    heading: 'Bus Stops',
    intro: 'Browse bus stop names and open a stop page to see its listed routes.',
  },
  {
    path: '/bus/fares',
    title: 'Bangkok Bus Fares & Operators | Bangkok Transit Guide',
    description: 'Review Bangkok bus operator fares and passenger details for BMTA and Thai Smile Bus. Confirm fare rules and listed service details before travelling in Bangkok.',
    heading: 'Fares & Operators',
    intro: 'View the fare and passenger information listed for BMTA and Thai Smile Bus.',
  },
];

function busMetaDescription(value: string, continuation: string) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  const combined = normalized.length < 150 ? `${normalized} ${continuation}` : normalized;
  if (combined.length <= 155) return combined;
  const limit = combined.slice(0, 154);
  const wordBoundary = limit.lastIndexOf(' ');
  const shortened = wordBoundary >= 149 ? limit.slice(0, wordBoundary) : limit;
  return `${shortened.trimEnd()}…`;
}

export function getBusDirectorySeoMetadata(pathname: string): BusSeoMetadata | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = BUS_DIRECTORY_SEO_PAGES.find((candidate) => candidate.path === path);
  if (!page) return null;
  return {
    ...page,
    indexable: true,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Bus routes', path: '/bus' },
      { name: page.heading, path: page.path },
    ],
  };
}

export function normalizeBusStopName(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function busStopSlug(name: string) {
  const normalized = normalizeBusStopName(name).replace(/\s+/g, '-');
  if (encodeURIComponent(normalized).length <= 120) return normalized;

  let hash = 2166136261;
  for (const character of Array.from(normalized)) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  }
  const prefix = Array.from(normalized).slice(0, 8).join('').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  return `${prefix || 'stop'}-${(hash >>> 0).toString(36)}`;
}

export function busRouteSlug(code: string) {
  let slug = '';
  for (const character of Array.from(code.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim())) {
    if (/[a-z0-9]/.test(character)) {
      slug += character;
    } else if (character === '-' || /\s/.test(character)) {
      slug += '-';
    } else {
      slug += `-u${character.codePointAt(0)?.toString(16) ?? '0'}-`;
    }
  }
  return slug.replace(/-+/g, '-').replace(/^-+|-+$/g, '');
}

export function busRoutePath(code: string) {
  return `/bus/route/${busRouteSlug(code)}/`;
}

export function busStopPath(name: string) {
  return `/bus/stop/${encodeURIComponent(busStopSlug(name))}/`;
}

export function busJourneyPath(fromName: string, toName: string) {
  return `/bus/from/${encodeURIComponent(busStopSlug(fromName))}/to/${encodeURIComponent(busStopSlug(toName))}/`;
}

function compareRouteCodes(left: string, right: string) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

function stopDirections(route: BusRoute) {
  const groups = new Map<string, BusStop[]>();
  for (const stop of route.stops) {
    const group = groups.get(stop.direction) ?? [];
    group.push(stop);
    groups.set(stop.direction, group);
  }
  return [...groups.entries()].map(([direction, stops]) => ({
    direction,
    stops: stops.slice().sort((left, right) => left.sequence - right.sequence),
  }));
}

function selectDisplayName(counts: Map<string, number>) {
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], undefined, { sensitivity: 'base' }) || left[0].localeCompare(right[0]))[0]?.[0] ?? '';
}

function routeName(route: BusRoute) {
  return route.summary?.displayName || `Bus line ${route.code}`;
}

function uniqueRoutes(routes: BusRoute[]) {
  return [...new Map(routes.map((route) => [route.code, route])).values()]
    .sort((left, right) => compareRouteCodes(left.code, right.code));
}

function makeRoutePages(routes: BusRoute[]) {
  const relatedScores = new Map<string, Map<string, number>>();
  const stopRoutes = new Map<string, Set<string>>();
  const routeByCode = new Map(routes.map((route) => [route.code, route]));

  for (const route of routes) {
    for (const stop of route.stops) {
      const key = busStopSlug(stop.name);
      const serving = stopRoutes.get(key) ?? new Set<string>();
      serving.add(route.code);
      stopRoutes.set(key, serving);
    }
  }

  for (const routeCodes of stopRoutes.values()) {
    const codes = [...routeCodes];
    for (const code of codes) {
      const scores = relatedScores.get(code) ?? new Map<string, number>();
      for (const otherCode of codes) {
        if (otherCode === code) continue;
        scores.set(otherCode, (scores.get(otherCode) ?? 0) + 1);
      }
      relatedScores.set(code, scores);
    }
  }

  return routes.map((route): BusRoutePage => {
    const related = [...(relatedScores.get(route.code) ?? new Map()).entries()]
      .sort((left, right) => right[1] - left[1] || compareRouteCodes(left[0], right[0]))
      .slice(0, 6)
      .map(([code]) => routeByCode.get(code))
      .filter((candidate): candidate is BusRoute => Boolean(candidate));
    const directions = stopDirections(route);
    const endpoints = directions
      .filter((direction) => direction.stops.length > 0)
      .map((direction) => `${direction.stops[0].name} to ${direction.stops[direction.stops.length - 1].name}`);
    const heading = `Bangkok Bus ${route.code} Route`;
    const description = route.stops.length
      ? `See the listed stop order for Bangkok bus ${route.code}${endpoints[0] ? `, including ${endpoints[0]}` : ''}.`
      : route.summary
        ? `See the operator, operating hours, fare note, and route type listed for Bangkok bus ${route.code}.`
        : `See the bus ${route.code} route listing in the Bangkok bus directory.`;
    const intro = route.stops.length
      ? `View bus ${route.code} details and the listed stop order for each direction.`
      : route.summary
        ? `View the operator and service details listed for bus ${route.code}.`
        : `View the bus ${route.code} listing in the route directory.`;
    return {
      route,
      slug: busRouteSlug(route.code),
      path: busRoutePath(route.code),
      indexable: Boolean(route.summary || route.stops.length > 1),
      title: `Bangkok Bus ${route.code} Route – Stops & Operator | Bangkok Transit Guide`,
      description: busMetaDescription(
        description,
        'Review direction-by-direction stops, operator information, and available fare notes before planning your Bangkok trip.',
      ),
      heading,
      intro,
      relatedRoutes: uniqueRoutes(related),
    };
  });
}

function makeStopPages(routes: BusRoute[]) {
  const groups = new Map<string, {
    nameCounts: Map<string, number>;
    services: BusStopService[];
  }>();

  for (const route of routes) {
    for (const { direction, stops } of stopDirections(route)) {
      stops.forEach((stop, index) => {
        const slug = busStopSlug(stop.name);
        const group = groups.get(slug) ?? { nameCounts: new Map<string, number>(), services: [] };
        group.nameCounts.set(stop.name, (group.nameCounts.get(stop.name) ?? 0) + 1);
        group.services.push({
          route,
          direction,
          sequence: stop.sequence,
          previousStop: stops[index - 1],
          nextStop: stops[index + 1],
        });
        groups.set(slug, group);
      });
    }
  }

  return [...groups.entries()]
    .map(([slug, group]): BusStopPage => {
      const name = selectDisplayName(group.nameCounts);
      const services = group.services
        .slice()
        .sort((left, right) => compareRouteCodes(left.route.code, right.route.code)
          || left.direction.localeCompare(right.direction)
          || left.sequence - right.sequence);
      const relatedRoutes = uniqueRoutes(services.map((service) => service.route));
      const routeCount = relatedRoutes.length;
      const title = `${name} Bus Stop – Routes & Adjacent Stops | Bangkok Transit Guide`;
      const routePreview = relatedRoutes.slice(0, 4).map((route) => route.code).join(', ');
      const description = `Find bus routes serving ${name}${routePreview ? `, including ${routePreview}` : ''}, with direction and stop order.`;
      return {
        slug,
        path: `/bus/stop/${encodeURIComponent(slug)}/`,
        name,
        services,
        relatedRoutes,
        routeCount,
        indexable: routeCount >= 2,
        title,
        description: busMetaDescription(
          description,
          'Compare nearby stops, directions, and available operator details to plan your Bangkok trip.',
        ),
        heading: `${name} Bus Stop`,
        intro: `See the bus routes serving ${name}, with each route's direction and stop order.`,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }));
}

function makeJourneyPages(routes: BusRoute[], stopPages: BusStopPage[]) {
  const stopBySlug = new Map(stopPages.map((stop) => [stop.slug, stop]));
  const journeys = new Map<string, BusJourneyPage>();
  const frequentRoutes = routes
    .filter((route) => route.summary?.frequent)
    .sort((left, right) => compareRouteCodes(left.code, right.code));

  for (const route of frequentRoutes) {
    for (const direction of ['Inbound', 'Outbound']) {
      const stops = stopDirections(route).find((group) => group.direction === direction)?.stops ?? [];
      if (stops.length < 2) continue;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const fromSlug = busStopSlug(first.name);
      const toSlug = busStopSlug(last.name);
      if (!fromSlug || !toSlug || fromSlug === toSlug) continue;
      const key = `${fromSlug}\u0000${toSlug}`;
      const fromStop = { ...first, name: stopBySlug.get(fromSlug)?.name ?? first.name };
      const toStop = { ...last, name: stopBySlug.get(toSlug)?.name ?? last.name };
      const existing = journeys.get(key);
      const match = { route, direction, fromStop, toStop };
      if (existing) {
        if (!existing.matches.some((item) => item.route.code === route.code && item.direction === direction)) {
          existing.matches.push(match);
        }
        continue;
      }
      const heading = `${fromStop.name} to ${toStop.name} by Bus`;
      const description = `Find bus routes from ${fromStop.name} to ${toStop.name} where both stops appear in the same direction, with the origin first.`;
      journeys.set(key, {
        slug: `${encodeURIComponent(fromSlug)}/to/${encodeURIComponent(toSlug)}`,
        path: busJourneyPath(fromStop.name, toStop.name),
        fromStop,
        toStop,
        matches: [match],
        title: `${fromStop.name} to ${toStop.name} by Bus | Bangkok Transit Guide`,
        description: busMetaDescription(
          description,
          'Compare listed routes and review stop order and direction before planning your Bangkok trip.',
        ),
        heading,
        intro: 'Routes appear here only when both stops are listed in the same direction, with the origin first.',
      });
    }
  }
  return [...journeys.values()].sort((left, right) =>
    left.fromStop.name.localeCompare(right.fromStop.name, undefined, { sensitivity: 'base' })
    || left.toStop.name.localeCompare(right.toStop.name, undefined, { sensitivity: 'base' }));
}

export function buildBusSeoIndex(data: BusData): BusSeoIndex {
  const routePages = makeRoutePages(
    data.routes
      .slice()
      .sort((left, right) => compareRouteCodes(left.code, right.code)),
  );
  const routeSlugs = new Set<string>();
  for (const page of routePages) {
    if (routeSlugs.has(page.slug)) throw new Error(`Bus route codes collide after URL normalization: ${page.route.code}`);
    routeSlugs.add(page.slug);
  }
  const stopPages = makeStopPages(routePages.map((page) => page.route).filter((route) => route.stops.length > 1));
  const journeyPages = makeJourneyPages(routePages.map((page) => page.route), stopPages);
  const featuredLinks: BusSeoLinkGroup[] = [
    {
      title: 'Frequent bus routes',
      links: routePages
        .filter((page) => page.route.summary?.frequent)
        .slice(0, 5)
        .map((page) => ({ path: page.path, label: routeName(page.route) })),
    },
    {
      title: 'Stops served by multiple listed routes',
      links: stopPages
        .filter((page) => page.indexable)
        .slice()
        .sort((left, right) => right.routeCount - left.routeCount
          || left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }))
        .slice(0, 5)
        .map((page) => ({ path: page.path, label: `${page.name} · ${page.routeCount} routes` })),
    },
    {
      title: 'Journeys on frequent routes',
      links: journeyPages
        .slice(0, 5)
        .map((page) => ({ path: page.path, label: `${page.fromStop.name} to ${page.toStop.name}` })),
    },
  ];
  return { routePages, stopPages, journeyPages, featuredLinks };
}

export function busSeoMetadata(entry: BusRoutePage | BusStopPage | BusJourneyPage): BusSeoMetadata {
  return {
    path: entry.path,
    title: entry.title,
    description: entry.description,
    heading: entry.heading,
    indexable: 'indexable' in entry ? entry.indexable : true,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Bus routes', path: '/bus' },
      { name: entry.heading, path: entry.path },
    ],
  };
}

export function busPageStructuredData(metadata: BusSeoMetadata) {
  const pageUrl = canonicalUrlForPath(metadata.path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Bangkok Transit Guide',
        url: SITE_ORIGIN,
        logo: `${SITE_ORIGIN}/bangkok-transit-guide-logo.png`,
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: 'Bangkok Transit Guide',
        url: SITE_ORIGIN,
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        inLanguage: 'en',
      },
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: metadata.title,
        description: metadata.description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        inLanguage: 'en',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: metadata.breadcrumbs.map((breadcrumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: breadcrumb.name,
          item: canonicalUrlForPath(breadcrumb.path),
        })),
      },
    ],
  };
}

export function applyBusSeoMetadata(metadata: BusSeoMetadata) {
  document.title = metadata.title;
  const setMeta = (selector: string, attribute: string, key: string, value: string) => {
    let element = document.head.querySelector<HTMLMetaElement>(selector);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attribute, key);
      document.head.append(element);
    }
    element.content = value;
  };
  const canonicalUrl = canonicalUrlForPath(metadata.path);
  setMeta('meta[name="description"]', 'name', 'description', metadata.description);
  setMeta('meta[name="robots"]', 'name', 'robots', metadata.indexable ? 'index,follow' : 'noindex,follow');
  setMeta('meta[property="og:title"]', 'property', 'og:title', metadata.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', metadata.description);
  setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMeta('meta[property="og:image"]', 'property', 'og:image', DEFAULT_SOCIAL_IMAGE);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', metadata.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', metadata.description);
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_SOCIAL_IMAGE);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.append(canonical);
  }
  canonical.href = canonicalUrl;

  let structuredData = document.head.querySelector<HTMLScriptElement>('#route-structured-data');
  if (!structuredData) {
    structuredData = document.createElement('script');
    structuredData.id = 'route-structured-data';
    structuredData.type = 'application/ld+json';
    document.head.append(structuredData);
  }
  structuredData.textContent = JSON.stringify(busPageStructuredData(metadata));
}

export function isBusSeoDetailPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return /^\/bus\/route\/[^/]+$/.test(path)
    || /^\/bus\/stop\/[^/]+$/.test(path)
    || /^\/bus\/from\/[^/]+\/to\/[^/]+$/.test(path);
}
