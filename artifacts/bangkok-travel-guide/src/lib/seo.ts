import { guideEntries, type GuideEntry } from '../data/guide';
import { areaGuideEditorial, type AreaGuideEditorial, type AreaGuideSlug } from '../data/area-guide-editorial';

export const SITE_ORIGIN = 'https://bangkoktransitguide.com';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/og-image.png`;
export const SEO_ROUTE_REDIRECTS = [
  { from: '/guide', to: '/guide/metro', exactOnly: true },
  { from: '/guide/food', to: '/guide/restaurants' },
  { from: '/guide/streets', to: '/guide/markets' },
  { from: '/guide/places', to: '/guide/attractions' },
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
    title: 'Bangkok Travel & Transit Planner | Bangkok Transit Guide',
    description: 'Plan Bangkok journeys, compare station-to-station transit routes, and browse practical guides to hotels, food, markets, and attractions.',
    heading: 'Bangkok Travel & Transit Planner',
    intro: 'Use Bangkok Transit Guide to plan journeys and explore practical city guides. Browse attractions, food, markets, hotel areas, and Bangkok transit information without creating an account.',
  },
  {
    path: '/about',
    title: 'About Bangkok Transit Guide',
    description: 'Meet Bangkok Transit Guide, a traveler-focused resource for planning rail journeys and finding practical information about hotels, food, markets, and attractions.',
    heading: 'About Bangkok Transit Guide',
    intro: 'Bangkok Transit Guide brings transit planning and city discovery together, with practical information for exploring Bangkok.',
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
    description: 'See image credits and usage information for photographs and illustrations displayed across Bangkok Transit Guide and its public destination guides.',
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
    description: 'Explore Bangkok restaurants, cafés, and street food by area and available food preferences. Dietary labels appear only when a listing provides them.',
    heading: 'Restaurants in Bangkok',
    intro: 'Browse Bangkok restaurants, cafés, and street food by location and preference. Check each listing for its own details; dietary labels are shown only when the listing provides them.',
  },
  {
    path: '/guide/metro',
    title: 'Bangkok Metro & Rail Route Planner',
    description: 'Plan Bangkok rail journeys between stations and view map routes, transfers, distance, estimated travel time, and line-based fare calculations.',
    heading: 'Bangkok Metro Route Planner',
    intro: 'Choose a starting station and destination to see a route on the Bangkok transit map, along with the route details available in the planner.',
  },
  {
    path: '/guide/metro/info',
    title: 'Bangkok Transit Lines & Station Map',
    description: 'Explore Bangkok rail lines, station labels, and interchange points on the schematic map, then open the route planner to choose stations.',
    heading: 'Bangkok Transit Lines',
    intro: 'Use the schematic map to orient yourself among Bangkok’s rail lines and station interchanges. The route planner is available on the timings page.',
  },
  {
    path: '/guide/markets',
    title: 'Bangkok Markets & Neighborhoods',
    description: 'Explore Bangkok markets and neighborhoods by name, area, or what they are known for, with practical notes and nearby transit details where available.',
    heading: 'Bangkok Markets',
    intro: 'Explore Bangkok markets and neighborhoods by area, with practical notes to help plan a visit.',
  },
  {
    path: '/guide/attractions',
    title: 'Bangkok Attractions & Places to Visit',
    description: 'Discover Bangkok temples, parks, museums, and other attractions, with location details and nearby transit notes where available.',
    heading: 'Bangkok Attractions',
    intro: 'Browse Bangkok attractions by place, area, and available transit information. Each guide includes the practical details currently available for that location.',
  },
  {
    path: '/guide/areas',
    title: 'Bangkok Neighborhood Guides | Bangkok Transit Guide',
    description: 'Choose a Bangkok neighborhood with practical station, airport, attraction, local timing and visitor advice for eight central areas.',
    heading: 'Bangkok Neighborhood Guides',
    intro: 'Compare eight Bangkok areas by rail access, nearby sights, airport connections and the small details that make a visit easier.',
  },
  {
    path: '/plan-a-trip',
    title: 'Plan a Bangkok Trip | Bangkok Transit Guide',
    description: 'Explore Bangkok trip-planning guidance and create a personal itinerary with hotels, restaurants, markets, attractions, and transit details.',
    heading: 'Plan a trip to Bangkok',
    intro: 'Build an editable Bangkok itinerary without an account. Guest trips stay in this browser and can be edited later.',
  },
];

const PROGRAMMATIC_PLACE_IDS = new Set(['grand-palace', 'chatuchak', 'lumphini']);

export const PROGRAMMATIC_GUIDE_ENTRIES = guideEntries.filter((entry) =>
  entry.category === 'Hotels'
  || entry.category === 'Food & drink'
  || (entry.category === 'Places to see' && PROGRAMMATIC_PLACE_IDS.has(entry.id)),
);

export function isProgrammaticGuideEntry(entry: GuideEntry) {
  return PROGRAMMATIC_GUIDE_ENTRIES.some((candidate) => candidate.id === entry.id);
}

export function getGuideDetailPath(entry: GuideEntry) {
  if (!isProgrammaticGuideEntry(entry)) return undefined;
  if (entry.category === 'Hotels') return `/guide/hotels/${encodeURIComponent(entry.id)}`;
  if (entry.category === 'Food & drink') return `/guide/restaurants/${encodeURIComponent(entry.id)}`;
  if (entry.category === 'Places to see') return `/guide/attractions/${encodeURIComponent(entry.id)}`;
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
  return redirect ? `${redirect.to}${path.slice(redirect.from.length)}` : null;
}

function conciseDescription(value: string, maximumLength = 155) {
  if (value.length <= maximumLength) return value;
  const shortened = value.slice(0, maximumLength - 1).replace(/\s+\S*$/, '').trimEnd();
  return `${shortened}…`;
}

function guideEntryForDetailPath(path: string) {
  const match = path.match(/^\/guide\/(hotels|restaurants|attractions)\/([^/]+)$/);
  if (!match) return undefined;
  const id = decodeURIComponent(match[2]);
  const category = match[1] === 'hotels'
    ? 'Hotels'
    : match[1] === 'restaurants'
      ? 'Food & drink'
      : 'Places to see';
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
      return {
        path,
        canonicalPath: path,
        title: `${areaGuide.name} Bangkok Area Guide | Bangkok Transit Guide`,
        description: areaGuide.seoDescription,
        heading: `${areaGuide.name} neighborhood guide`,
        intro: areaGuide.seoDescription,
        indexable: true,
        areaGuide,
      };
    }
  }

  const entry = guideEntryForDetailPath(path);
  if (entry) {
    const categoryPath = entry.category === 'Hotels'
      ? '/guide/hotels'
      : entry.category === 'Food & drink'
        ? '/guide/restaurants'
        : '/guide/attractions';
    const stationText = entry.station ? ` Nearby transit: ${entry.station}.` : '';
    return {
      path,
      canonicalPath: path,
      title: `${entry.name} | Bangkok Transit Guide`,
      description: conciseDescription(`${entry.detail} Location: ${entry.location}.${stationText}`),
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
  const isCollectionPage = ['/guide/hotels', '/guide/restaurants', '/guide/markets', '/guide/attractions', '/guide/areas'].includes(page.path);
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
