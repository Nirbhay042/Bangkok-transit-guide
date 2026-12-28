import { guideEntries, type GuideEntry } from '../data/guide';
import { areaGuideEditorial, type AreaGuideEditorial, type AreaGuideSlug } from '../data/area-guide-editorial';

export const SITE_ORIGIN = 'https://bangkoktransitguide.com';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/og-image.png`;
export const SEO_ROUTE_REDIRECTS = [
  { from: '/guide', to: '/guide/metro', exactOnly: true },
  { from: '/guide/food', to: '/guide/restaurants' },
  { from: '/guide/streets', to: '/guide/areas', dropTail: true },
  { from: '/guide/places', to: '/guide/areas', dropTail: true },
  { from: '/guide/markets', to: '/guide/areas', dropTail: true },
  { from: '/guide/attractions', to: '/guide/areas', dropTail: true },
  { from: '/guide/metro/timings', to: '/guide/metro' },
  { from: '/map', to: '/guide/metro' },
  { from: '/dashboard', to: '/guide/metro' },
  { from: '/trips', to: '/plan-a-trip' },
];

export type SeoFaq = {
  question: string;
  answer: string;
};

export function canonicalUrlForPath(pathname: string) {
  const path = normalizedPath(pathname);
  return `${SITE_ORIGIN}${path === '/' ? '/' : `${path}/`}`;
}

export type SeoPageDefinition = {
  path: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  faqs?: SeoFaq[];
  note?: string;
  indexable?: boolean;
};

export type SeoAreaGuideEntry = AreaGuideEditorial & { slug: AreaGuideSlug };

export const AREA_GUIDE_SEO_ENTRIES = (Object.entries(areaGuideEditorial) as [AreaGuideSlug, AreaGuideEditorial][])
  .map(([slug, editorial]) => ({ ...editorial, slug }));

export const SEO_PAGES: SeoPageDefinition[] = [
  {
    path: '/',
    title: 'Bangkok Travel Guide | BTS, MRT, Buses, Hotels & More',
    description: 'Plan Bangkok trips with BTS, MRT and bus routes, fares, station guides, hotels and restaurants. Get practical local travel tips and clear city guidance.',
    heading: 'Bangkok Travel Guide | BTS, MRT, Buses, Hotels & More',
    intro: 'Plan Bangkok trips with BTS, MRT and bus routes, fares, station guides, hotels and restaurants. Get practical local travel tips and clear city guidance.',
  },
  {
    path: '/about',
    title: 'About Bangkok Transit Guide',
    description: 'Explore BTS, MRT and rail routes, Bangkok bus stops, hotel and restaurant guides, neighborhood notes, and practical visitor tips for planning a Bangkok trip.',
    heading: 'About Bangkok Transit Guide',
    intro: 'Explore rail lines, station connections and timetables; search buses by route or stop; compare hotel and dining options; and browse area guides and maps.',
  },
  {
    path: '/privacy-policy',
    title: 'Privacy Policy | Bangkok Transit Guide',
    description: 'Read how Bangkok Transit Guide handles account details, saved places, trip plans, uploaded photos, and information collected when you use the website.',
    heading: 'Privacy Policy',
    intro: 'This page explains how account and trip information is handled when you use Bangkok Transit Guide.',
  },
  {
    path: '/privacy-preferences',
    title: 'Privacy Preferences | Bangkok Transit Guide',
    description: 'Manage this device’s choice for anonymous, daily aggregate usage analytics.',
    heading: 'Privacy Preferences',
    intro: 'Choose whether this device sends anonymous, daily aggregate usage analytics.',
    indexable: false,
  },
  {
    path: '/photo-credits',
    title: 'Photo Credits | Bangkok Transit Guide',
    description: 'See photo credits and usage details for images across Bangkok Transit Guide, including public hotel, restaurant, neighborhood, and destination guides.',
    heading: 'Photo Credits',
    intro: 'Image credits and usage details for photos shown in Bangkok Transit Guide.',
  },
  {
    path: '/guide/hotels',
    title: 'Bangkok Hotels by Area | Bangkok Transit Guide',
    description: 'Browse Bangkok hotels by neighborhood and nearby transit, with practical location notes. Prices are estimates or dated snapshots, not live booking rates.',
    heading: 'Hotels in Bangkok',
    intro: 'Compare places to stay across Bangkok neighborhoods. Hotel listings show the location information available for each stay; any displayed price is an estimate or dated snapshot, not a live booking quote.',
    note: 'Prices may not be accurate and can change over time. Please confirm the current price directly with the hotel.',
  },
  {
    path: '/guide/restaurants',
    title: 'Bangkok Restaurants & Street Food | Bangkok Transit Guide',
    description: 'Explore Bangkok restaurants, cafés, and street food by area and food preferences. Review each listing for venue details and any dietary information provided.',
    heading: 'Restaurants in Bangkok',
    intro: 'Browse Bangkok restaurants, cafés, and street food by location and preference. Check each listing for its own details; dietary labels are shown only when the listing provides them.',
  },
  {
    path: '/guide/metro',
    title: 'Bangkok Metro & Rail Route Planner',
    description: 'Plan Bangkok rail journeys between stations with route maps, transfers, distances, estimated travel times, and line-based fare calculations for your trip.',
    heading: 'Bangkok Metro Route Planner',
    intro: 'Choose a starting station and destination to see a route on the Bangkok transit map, along with the route details available in the planner.',
  },
  {
    path: '/guide/metro/info',
    title: 'Bangkok Transit Lines & Station Map',
    description: 'Explore Bangkok rail lines, station labels, and interchanges on the schematic map. Then use the route planner to select stations and compare trip details.',
    heading: 'Bangkok Transit Lines',
    intro: 'Use the schematic map to orient yourself among Bangkok’s rail lines and station interchanges. The route planner is available on the timings page.',
  },
  {
    path: '/bus',
    title: 'Bangkok Bus Guide | Bangkok Transit Guide',
    description: 'Search Bangkok bus routes by number or stop, then review directions, listed stops, fare guidance, and operator details to plan a local trip around the city.',
    heading: 'Find a bus route',
    intro: 'Search between two listed stops or look up a bus number.',
  },
  {
    path: '/guide/areas',
    title: 'Bangkok Neighborhood Guides | Bangkok Transit Guide',
    description: 'Choose from eight Bangkok neighborhood guides with station, airport, attraction, timing, and visitor advice. Compare rail links and details before your stay.',
    heading: 'Bangkok Neighborhood Guides',
    intro: 'Compare eight Bangkok areas by rail access, nearby sights, airport connections and the small details that make a visit easier.',
  },
  {
    path: '/plan-a-trip',
    title: 'Plan a Bangkok Trip | Bangkok Transit Guide',
    description: 'Explore Bangkok trip-planning guidance and create a personal itinerary with hotels, restaurants, markets, attractions, and transit details.',
    heading: 'Plan a trip to Bangkok',
    intro: 'Build an editable Bangkok itinerary without an account. Guest trips stay in this browser and can be edited later.',
    indexable: false,
  },
];

export const PROGRAMMATIC_GUIDE_ENTRIES = guideEntries.filter((entry) =>
  entry.category === 'Hotels'
  || entry.category === 'Food & drink'
);

export function isProgrammaticGuideEntry(entry: GuideEntry) {
  return PROGRAMMATIC_GUIDE_ENTRIES.some((candidate) => candidate.id === entry.id);
}

export function getGuideDetailPath(entry: GuideEntry) {
  if (!isProgrammaticGuideEntry(entry)) return undefined;
  if (entry.category === 'Hotels') return `/guide/hotels/${encodeURIComponent(entry.id)}`;
  if (entry.category === 'Food & drink') return `/guide/restaurants/${encodeURIComponent(entry.id)}`;
  return undefined;
}

function normalizedPath(pathname: string) {
  const pathWithoutQuery = pathname.split('?')[0] || '/';
  const withLeadingSlash = pathWithoutQuery.startsWith('/') ? pathWithoutQuery : `/${pathWithoutQuery}`;
  const trimmed = withLeadingSlash.replace(/\/+$/, '');
  return trimmed || '/';
}

export function getSeoRouteRedirect(pathname: string) {
  const path = normalizedPath(pathname);
  const redirect = [...SEO_ROUTE_REDIRECTS]
    .sort((left, right) => right.from.length - left.from.length)
    .find(({ from, exactOnly }) => path === from || (!exactOnly && path.startsWith(`${from}/`)));
  return redirect
    ? `${redirect.to}${'dropTail' in redirect && redirect.dropTail ? '' : path.slice(redirect.from.length)}`
    : null;
}

function conciseDescription(value: string, maximumLength = 155) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maximumLength) return normalized;
  const limit = normalized.slice(0, maximumLength - 1);
  const wordBoundary = limit.lastIndexOf(' ');
  const shortened = wordBoundary >= 149 ? limit.slice(0, wordBoundary) : limit;
  return `${shortened.trimEnd()}…`;
}

function completeDescription(value: string, continuation: string) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return conciseDescription(
    normalized.length < 150 ? `${normalized} ${continuation}` : normalized,
  );
}

function guideEntryForDetailPath(path: string) {
  const match = path.match(/^\/guide\/(hotels|restaurants)\/([^/]+)$/);
  if (!match) return undefined;
  const id = decodeURIComponent(match[2]);
  const category = match[1] === 'hotels' ? 'Hotels' : 'Food & drink';
  return PROGRAMMATIC_GUIDE_ENTRIES.find((entry) => entry.id === id && entry.category === category);
}

export type ResolvedSeoPage = {
  path: string;
  canonicalPath: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  faqs?: SeoFaq[];
  note?: string;
  indexable: boolean;
  entry?: GuideEntry;
  areaGuide?: SeoAreaGuideEntry;
};

export function getSeoPage(pathname: string): ResolvedSeoPage {
  const path = normalizedPath(pathname);
  const redirectPath = getSeoRouteRedirect(path);
  if (redirectPath) {
    const destination = getSeoPage(redirectPath);
    return { ...destination, path, canonicalPath: redirectPath, indexable: false };
  }
  const staticPage = SEO_PAGES.find((page) => page.path === path);
  if (staticPage) {
    return {
      ...staticPage,
      canonicalPath: path,
      indexable: staticPage.indexable !== false,
    };
  }

  const areaGuideMatch = path.match(/^\/guide\/areas\/([^/]+)$/);
  if (areaGuideMatch) {
    let slug = areaGuideMatch[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      return {
        path,
        canonicalPath: path,
        title: 'Guide details | Bangkok Transit Guide',
        description: 'Explore practical Bangkok neighborhood guidance.',
        heading: 'Bangkok Transit Guide',
        intro: 'Explore practical Bangkok neighborhood guidance.',
        indexable: false,
      };
    }
    const areaGuide = AREA_GUIDE_SEO_ENTRIES.find((candidate) => candidate.slug === slug);
    if (areaGuide) {
      const description = completeDescription(
        areaGuide.seoDescription,
        'Use station links and local planning notes to compare the neighborhood for your Bangkok visit.',
      );
      return {
        path,
        canonicalPath: path,
        title: `${areaGuide.name} Bangkok Area Guide | Bangkok Transit Guide`,
        description,
        heading: `${areaGuide.name} neighborhood guide`,
        intro: description,
        indexable: true,
        areaGuide,
      };
    }
  }

  const entry = guideEntryForDetailPath(path);
  if (entry) {
    const stationText = entry.station ? ` Nearby transit: ${entry.station}.` : '';
    const continuation = entry.category === 'Hotels'
      ? 'Check the location and nearby transit notes before choosing where to stay in Bangkok.'
      : 'Check the location, nearby transit, and available venue details before visiting in Bangkok.';
    return {
      path,
      canonicalPath: path,
      title: `${entry.name} | Bangkok Transit Guide`,
      description: completeDescription(`${entry.detail} Location: ${entry.location}.${stationText}`, continuation),
      heading: entry.name,
      intro: entry.detail,
      indexable: true,
      entry,
    };
  }

  const uncuratedDetailPath = /^\/guide\/(hotels|restaurants|attractions)\//.test(path);
  return {
    path,
    canonicalPath: path,
    title: uncuratedDetailPath ? 'Guide details | Bangkok Transit Guide' : 'Bangkok Transit Guide',
    description: 'Explore practical Bangkok transit and city guides.',
    heading: 'Bangkok Transit Guide',
    intro: 'Explore practical Bangkok transit and city guides.',
    indexable: false,
  };
}

export function buildStructuredData(page: ResolvedSeoPage) {
  const pageUrl = canonicalUrlForPath(page.canonicalPath);
  const isCollectionPage = ['/guide/hotels', '/guide/restaurants', '/guide/areas', '/bus'].includes(page.path);
  const breadcrumbs = page.path === '/'
    ? [{ name: 'Home', path: '/' }]
    : [
        { name: 'Home', path: '/' },
        ...(page.areaGuide ? [{ name: 'Area guides', path: '/guide/areas' }] : []),
        ...(page.entry ? [{
          name: page.entry.category === 'Food & drink' ? 'Restaurants' : page.entry.category === 'Places to see' ? 'Attractions' : page.entry.category,
          path: page.entry.category === 'Hotels' ? '/guide/hotels' : page.entry.category === 'Food & drink' ? '/guide/restaurants' : '/guide/attractions',
        }] : []),
        { name: page.heading, path: page.path },
      ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Bangkok Transit Guide',
        url: SITE_ORIGIN,
        logo: `${SITE_ORIGIN}/bangkok-transit-guide-logo.png`,
        email: 'bangkoktransitguide06@gmail.com',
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
        '@type': isCollectionPage ? 'CollectionPage' : 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: page.title,
        description: page.description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        about: page.areaGuide
          ? { '@type': 'Place', name: page.areaGuide.name, description: page.areaGuide.seoDescription }
          : page.entry
            ? { '@type': 'Place', name: page.entry.name, description: page.entry.detail }
            : undefined,
        inLanguage: 'en',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          item: canonicalUrlForPath(item.path),
        })),
      },
      ...(page.faqs?.length
        ? [{
            '@type': 'FAQPage',
            '@id': `${pageUrl}#faq`,
            mainEntity: page.faqs.map((faq) => ({
              '@type': 'Question',
              name: faq.question,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.answer,
              },
            })),
          }]
        : []),
    ],
  };
}
