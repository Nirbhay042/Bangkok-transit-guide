import { guideEntries, type GuideEntry } from '../data/guide';

export const SITE_ORIGIN = 'https://BangkokTransitGuide.replit.app';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/og-image.png`;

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
  indexable?: boolean;
};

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
    faqs: [
      {
        question: 'Are hotel prices live, and how can I compare Bangkok listings?',
        answer: 'Prices are labeled estimates or dated snapshots, not live availability or guaranteed booking rates. Search hotels by name, area, or locality, then confirm the current rate with the booking provider.',
      },
    ],
  },
  {
    path: '/guide/food',
    title: 'Bangkok Food Guide: Restaurants & Street Food',
    description: 'Explore Bangkok restaurants, cafés, and street food by area and available food preferences. Dietary labels appear only when a listing provides them.',
    heading: 'Food in Bangkok',
    intro: 'Browse Bangkok food and drink listings by location and preference. Check each listing for its own details; dietary labels are shown only when the listing provides them.',
    faqs: [
      {
        question: 'Can I filter Bangkok food places by dietary preference?',
        answer: 'Yes. Use the food-preference filter. Preference labels appear only when a listing includes that information; a missing label does not confirm that a dish meets a dietary requirement.',
      },
    ],
  },
  {
    path: '/guide/metro',
    title: 'Bangkok Metro & Rail Route Planner',
    description: 'Plan Bangkok rail journeys between stations and view map routes, transfers, distance, estimated travel time, and line-based fare calculations.',
    heading: 'Bangkok Metro Route Planner',
    intro: 'Choose a starting station and destination to see a route on the Bangkok transit map, along with the route details available in the planner.',
    faqs: [
      {
        question: 'How do I plan a route between Bangkok transit stations?',
        answer: 'Choose a From station and a To station. The planner draws a connected map route and shows the distance, estimated journey time, fare, and transfer details available for that pair.',
      },
      {
        question: 'Are the journey time and fare live operator information?',
        answer: 'No. Journey time is an estimate, not a live departure or arrival prediction. The THB fare uses the planner’s configured line-specific rules and transfer calculations, not a live operator quote.',
      },
    ],
  },
  {
    path: '/guide/metro/info',
    title: 'Bangkok Transit Lines & Station Map',
    description: 'Explore Bangkok rail lines, station labels, and interchange points on the schematic map, then open the route planner to choose stations.',
    heading: 'Bangkok Transit Lines',
    intro: 'Use the schematic map to orient yourself among Bangkok’s rail lines and station interchanges. The route planner is available on the timings page.',
    faqs: [
      {
        question: 'What does the Bangkok schematic map show, and how do I plan a journey?',
        answer: 'The map shows rail lines, station labels, and interchange points represented in this guide. Open the Timings page to choose starting and destination stations and see available route details.',
      },
    ],
  },
  {
    path: '/guide/streets',
    title: 'Bangkok Markets & Neighborhoods',
    description: 'Explore Bangkok markets and neighborhoods by name, area, or what they are known for, with practical notes and nearby transit details where available.',
    heading: 'Bangkok Markets & Neighborhoods',
    intro: 'Explore Bangkok markets and neighborhoods by area, with practical notes to help plan a visit.',
    faqs: [
      {
        question: 'How can I search Bangkok markets and neighborhoods?',
        answer: 'Search by market or street name, area, or what a place is known for, then use the category and location filters to narrow the listings.',
      },
    ],
  },
  {
    path: '/guide/places',
    title: 'Bangkok Attractions & Places to Visit',
    description: 'Discover Bangkok temples, parks, museums, and other attractions, with location details and nearby transit notes where available.',
    heading: 'Bangkok Attractions',
    intro: 'Browse Bangkok attractions by place, area, and available transit information. Each guide includes the practical details currently available for that location.',
    faqs: [
      {
        question: 'How can I find Bangkok attractions and verify visitor details?',
        answer: 'Choose Nearby me and allow browser location access to sort available listings by distance. Details vary by attraction; check any official venue link shown for current hours, access, and visitor notices.',
      },
    ],
  },
  {
    path: '/guide/metro/timings',
    title: 'Bangkok Metro Route Planner',
    description: 'Plan a Bangkok rail journey by selecting your origin and destination station.',
    heading: 'Bangkok Metro Route Planner',
    intro: 'Choose stations to see the route planner’s available journey details.',
    indexable: false,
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
  if (entry.category === 'Food & drink') return `/guide/food/${encodeURIComponent(entry.id)}`;
  if (entry.category === 'Places to see') return `/guide/places/${encodeURIComponent(entry.id)}`;
  return undefined;
}

function normalizedPath(pathname: string) {
  const pathWithoutQuery = pathname.split('?')[0] || '/';
  const withLeadingSlash = pathWithoutQuery.startsWith('/') ? pathWithoutQuery : `/${pathWithoutQuery}`;
  const trimmed = withLeadingSlash.replace(/\/+$/, '');
  return trimmed || '/';
}

function conciseDescription(value: string, maximumLength = 155) {
  if (value.length <= maximumLength) return value;
  const shortened = value.slice(0, maximumLength - 1).replace(/\s+\S*$/, '').trimEnd();
  return `${shortened}…`;
}

function guideEntryForDetailPath(path: string) {
  const match = path.match(/^\/guide\/(hotels|food|places)\/([^/]+)$/);
  if (!match) return undefined;
  const id = decodeURIComponent(match[2]);
  const category = match[1] === 'hotels'
    ? 'Hotels'
    : match[1] === 'food'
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
  indexable: boolean;
  entry?: GuideEntry;
};

export function getSeoPage(pathname: string): ResolvedSeoPage {
  const path = normalizedPath(pathname);
  const staticPage = SEO_PAGES.find((page) => page.path === path);
  if (staticPage) {
    return {
      ...staticPage,
      canonicalPath: path === '/guide/metro/timings' ? '/guide/metro' : path,
      indexable: staticPage.indexable !== false,
    };
  }

  const entry = guideEntryForDetailPath(path);
  if (entry) {
    const categoryPath = entry.category === 'Hotels'
      ? '/guide/hotels'
      : entry.category === 'Food & drink'
        ? '/guide/food'
        : '/guide/places';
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

  const uncuratedDetailPath = /^\/guide\/(hotels|food|places)\//.test(path);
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
  const isCollectionPage = ['/guide/hotels', '/guide/food', '/guide/streets', '/guide/places'].includes(page.path);
  const breadcrumbs = page.path === '/'
    ? [{ name: 'Home', path: '/' }]
    : [
        { name: 'Home', path: '/' },
        ...(page.entry ? [{ name: page.entry.category, path: page.entry.category === 'Hotels' ? '/guide/hotels' : page.entry.category === 'Food & drink' ? '/guide/food' : '/guide/places' }] : []),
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
        about: page.entry ? { '@type': 'Place', name: page.entry.name, description: page.entry.detail } : undefined,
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
