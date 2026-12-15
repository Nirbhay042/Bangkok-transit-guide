export type AreaGuideSlug =
  | 'siam'
  | 'sukhumvit'
  | 'silom'
  | 'asok'
  | 'chatuchak'
  | 'pratunam'
  | 'riverside'
  | 'thonglor';

export type AreaGuidePhotoSource = {
  provider: 'Pexels' | 'Wikimedia Commons';
  author: string;
  license: string;
  sourceUrl: string;
};

export type AreaGuideEditorial = {
  name: string;
  seoDescription: string;
  accent: string;
  accentSoft: string;
  image: {
    src: string;
    alt: string;
    source: AreaGuidePhotoSource;
  };
  shortLabel: string;
  stationNotes: Array<{ name: string; line: string; note: string }>;
  airportNotes: Array<{ airport: string; connection: string }>;
  places: Array<{ name: string; note: string; link?: string }>;
  localMoment: { title: string; note: string };
  practicalNotes: string[];
  sources: Array<{ name: string; url: string }>;
};

const btsSource = {
  name: 'BTS Skytrain — route and station information',
  url: 'https://www.bts.co.th/eng/library/system-structuer.html',
};
const mrtSource = {
  name: 'BEM — MRT Blue Line station list',
  url: 'https://metro.bemplc.co.th/Line-Maps?Line=1&Station=21&lang=en',
};
const airportRailSource = {
  name: 'Tourism Authority of Thailand — Bangkok transport',
  url: 'https://www.thailandtravel.or.jp/about/trafficbkk',
};
const redLineSource = {
  name: 'SRT Red Line — station information',
  url: 'https://www.srtet.co.th/en',
};
const cityEventsSource = {
  name: 'Bangkok — current events and festival calendar',
  url: 'https://invest.bangkok.go.th/festival-calendar/',
};

export const areaGuideEditorial: Record<AreaGuideSlug, AreaGuideEditorial> = {
  siam: {
    name: 'Siam',
    seoDescription: 'A practical guide to Siam, Bangkok: BTS interchanges, Siam Square, BACC, Jim Thompson House, airport connections and tips for navigating the shopping district.',
    accent: '#b3474d',
    accentSoft: '#f4e8e8',
    image: {
      src: '/media/area-guides/siam.jpg',
      alt: "Street view in Bangkok's Ratchadamri shopping area near Siam.",
      source: {
        provider: 'Pexels',
        author: 'Sergei Gussev',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/urban-street-scene-in-bangkok-s-ratchadamri-area-36768903/',
      },
    },
    shortLabel: 'Shopping, culture & easy connections',
    stationNotes: [
      { name: 'Siam', line: 'BTS Sukhumvit and Silom lines', note: 'The main interchange for the district.' },
      { name: 'National Stadium', line: 'BTS Silom Line', note: 'Handy for BACC and Jim Thompson House.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Take the Airport Rail Link to Phaya Thai, then BTS to Siam.' },
      { airport: 'Don Mueang · DMK', connection: 'Use the SRT Red Line to Krung Thep Aphiwat, then check the best BTS/MRT connection for your destination.' },
    ],
    places: [
      { name: 'Siam Square', note: 'Small lanes, cafés and shops sit beside the larger malls.' },
      { name: 'Bangkok Art and Culture Centre', note: 'Exhibitions and a quieter indoor break near National Stadium.', link: 'https://www.bacc.or.th/en/plan-your-visit' },
      { name: 'Jim Thompson House', note: 'A leafy museum stop just off the main shopping streets.', link: 'https://jimthompsonhouse.org/' },
    ],
    localMoment: {
      title: 'Year-end lights, changing crowds',
      note: 'Late-year mall displays draw extra visitors. Each venue sets its own dates and programme, so check the mall calendar before making a special trip.',
    },
    practicalNotes: [
      'Use the elevated walkways to cross busy roads between malls.',
      'Siam gets noticeably busier after school, work and on public holidays.',
      'Pick a meeting point outside the station gates; the interchange has several exits.',
    ],
    sources: [btsSource, airportRailSource, redLineSource],
  },
  sukhumvit: {
    name: 'Sukhumvit',
    seoDescription: 'A station-by-station guide to Sukhumvit in Bangkok, with BTS and MRT stops, airport rail connections, nearby parks, dining areas and practical walking advice.',
    accent: '#337969',
    accentSoft: '#e8f2ed',
    image: {
      src: '/media/area-guides/sukhumvit.jpg',
      alt: 'Elevated Bangkok BTS line and city buildings along a busy urban corridor.',
      source: {
        provider: 'Pexels',
        author: 'Guillaume Meurice',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/urban-skyline-and-bts-in-vibrant-bangkok-33917853/',
      },
    },
    shortLabel: 'A long corridor, best explored stop by stop',
    stationNotes: [
      { name: 'Phrom Phong', line: 'BTS Sukhumvit Line', note: 'This guide’s reference point; Emporium and Benchasiri Park are close by.' },
      { name: 'Asok / Sukhumvit', line: 'BTS and MRT Blue Line', note: 'A useful interchange farther west.' },
      { name: 'Thong Lo', line: 'BTS Sukhumvit Line', note: 'A separate stop for the dining streets around Soi 55.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Phaya Thai, then BTS to the stop nearest your address.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then connect to MRT or BTS for your exact soi.' },
    ],
    places: [
      { name: 'Benchasiri Park', note: 'A small green pause right beside the Phrom Phong shopping cluster.' },
      { name: 'Benjakitti Forest Park', note: 'A larger park and wetland walk; use the entrance nearest your route.', link: 'https://greener.bangkok.go.th/en/park/benjakitti-park' },
      { name: 'The EM District', note: 'Emporium, EmQuartier and Emsphere sit around Phrom Phong station.' },
    ],
    localMoment: {
      title: 'Choose one stretch for the evening',
      note: 'Sukhumvit runs for kilometres. Start with one BTS stop, then build dinner or a walk around that pocket instead of trying to cover the whole road on foot.',
    },
    practicalNotes: [
      'Check the exact soi number: two nearby places can still mean a long walk.',
      'Road traffic builds around commuter peaks; BTS is often easier between central stops.',
      'Songkran programmes vary by venue and year; confirm current event details before going.',
    ],
    sources: [btsSource, mrtSource, airportRailSource, redLineSource, cityEventsSource],
  },
  silom: {
    name: 'Silom',
    seoDescription: 'Explore Bangkok’s Silom district with BTS and MRT stops, Lumphini Park, nearby cultural sights, airport connections, seasonal notes and practical local advice.',
    accent: '#267b78',
    accentSoft: '#e5f1ef',
    image: {
      src: '/media/area-guides/silom.jpg',
      alt: 'Lumphini Park lake with Bangkok buildings beyond the trees',
      source: {
        provider: 'Pexels',
        author: 'Markus Winkler',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/lumphini-park-in-bangkok-thailand-11301328/',
      },
    },
    shortLabel: 'Office streets by day, park and dinner after',
    stationNotes: [
      { name: 'Sala Daeng', line: 'BTS Silom Line', note: 'The central BTS stop for Silom Road.' },
      { name: 'Si Lom', line: 'MRT Blue Line', note: 'Connects to Sala Daeng and the Lumphini Park edge.' },
      { name: 'Chong Nonsi', line: 'BTS Silom Line', note: 'Useful for the eastern Silom and Sathorn side.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Makkasan, then MRT from Phetchaburi toward Si Lom; check your exact destination.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then MRT Blue Line toward Si Lom.' },
    ],
    places: [
      { name: 'Lumphini Park', note: 'A calm walking loop beside the business district.', link: 'https://greener.bangkok.go.th/en/park/suan-lumpini' },
      { name: 'Sri Maha Mariamman Temple', note: 'A vivid Hindu temple on Pan Road; dress respectfully and check visitor guidance.' },
      { name: 'Neilson Hays Library', note: 'A historic reading room and garden on Surawong Road.', link: 'https://neilsonhayslibrary.org/' },
    ],
    localMoment: {
      title: 'Silom changes after office hours',
      note: 'Lunch queues thin out and the sidewalks take on a different pace after work. During Songkran or other announced street events, expect crowd controls and check the city’s latest notices.',
    },
    practicalNotes: [
      'The park is a useful landmark, but entrances sit on different sides of a large block.',
      'Use the station closest to your address rather than assuming Sala Daeng covers all of Silom.',
      'Evening road traffic can be slow; keep a rail option in mind.',
    ],
    sources: [btsSource, mrtSource, airportRailSource, redLineSource, cityEventsSource],
  },
  asok: {
    name: 'Asok',
    seoDescription: 'Use this Asok area guide for BTS and MRT interchanges, Terminal 21, nearby parks, airport rail connections, places to visit and crowd-aware tips.',
    accent: '#6651a2',
    accentSoft: '#efebf7',
    image: {
      src: '/media/area-guides/asok.jpg',
      alt: 'Taxis and traffic on a Bangkok road at night.',
      source: {
        provider: 'Pexels',
        author: 'Markus Winkler',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/busy-bangkok-street-at-night-with-taxis-29846131/',
      },
    },
    shortLabel: 'Two rail lines meet in the middle of the city',
    stationNotes: [
      { name: 'Asok', line: 'BTS Sukhumvit Line', note: 'Directly linked to the Sukhumvit MRT interchange.' },
      { name: 'Sukhumvit', line: 'MRT Blue Line', note: 'Use the connected station for the Blue Line.' },
      { name: 'Phetchaburi', line: 'MRT Blue Line', note: 'A useful stop for Makkasan Airport Rail Link and the west side of the area.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Makkasan, then the connected MRT station toward Sukhumvit.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then MRT Blue Line to Sukhumvit.' },
    ],
    places: [
      { name: 'Terminal 21 Asok', note: 'A central mall and easy meeting point beside the interchange.', link: 'https://www.terminal21.co.th/asok/' },
      { name: 'Benjakitti Forest Park', note: 'A broad green escape a short ride or walk south, depending on the entrance.', link: 'https://greener.bangkok.go.th/en/park/benjakitti-park' },
      { name: 'Kamthieng House Museum', note: 'A traditional teak house and garden near Asok; check opening details before visiting.' },
    ],
    localMoment: {
      title: 'Plan around the rush, not through it',
      note: 'Asok is a working interchange as much as a visitor stop. Mid-morning is usually easier for a relaxed mall or park visit than the weekday commute peaks.',
    },
    practicalNotes: [
      'The BTS–MRT interchange is busy; follow station signs rather than crossing the road at street level.',
      'For Benjakitti, check which park entrance is closest to your chosen area.',
      'A nearby pin is not always a short walk in Bangkok heat; check the route before setting out.',
    ],
    sources: [btsSource, mrtSource, airportRailSource, redLineSource],
  },
  chatuchak: {
    name: 'Chatuchak',
    seoDescription: 'Plan a Chatuchak visit with BTS and MRT stops, airport connections, the weekend market, nearby parks and practical advice for a full market day.',
    accent: '#71843d',
    accentSoft: '#f0f2e6',
    image: {
      src: '/media/area-guides/chatuchak.jpg',
      alt: 'A busy covered aisle inside Chatuchak Weekend Market',
      source: {
        provider: 'Wikimedia Commons',
        author: 'Mussi Katz',
        license: 'CC0',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Colorful_covered_alley_lined_with_clothing_and_souvenir_stalls_at_Chatuchak_Weekend_Market,_Bangkok.jpg',
      },
    },
    shortLabel: 'A market day needs a little strategy',
    stationNotes: [
      { name: 'Mo Chit', line: 'BTS Sukhumvit Line', note: 'A familiar rail stop for the market and nearby parks.' },
      { name: 'Chatuchak Park', line: 'MRT Blue Line', note: 'Close to park entrances and the southern market edge.' },
      { name: 'Kamphaeng Phet', line: 'MRT Blue Line', note: 'Useful for another side of the market grounds.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Phaya Thai, then BTS to Mo Chit.' },
      { airport: 'Don Mueang · DMK', connection: 'The SRT Red Line serves Don Mueang and Krung Thep Aphiwat; transfer onward to the station nearest your destination.' },
    ],
    places: [
      { name: 'Chatuchak Weekend Market', note: 'A sprawling market of clothing, crafts, homeware, plants and food. Pick a section before you start.', link: 'https://www.thailandtravel.or.jp/chatuchak-weekend-market' },
      { name: 'Chatuchak Park', note: 'A shady place to take a break between market aisles.', link: 'https://greener.bangkok.go.th/en/park/suan-chatuchak' },
      { name: 'Queen Sirikit Park', note: 'A botanical garden and quieter green space beside the market district.' },
    ],
    localMoment: {
      title: 'Saturday and Sunday are market days',
      note: 'The weekend market is the main event here. Arrive early, save the gate or section you start from, and check the official listing for weekday plant-market details.',
    },
    practicalNotes: [
      'Wear shoes you can stand in and carry water; the market covers a lot of ground.',
      'Agree on a meeting point before splitting up—aisles can look alike.',
      'The park is a better midday reset than another hour in the busiest market lanes.',
    ],
    sources: [btsSource, mrtSource, redLineSource, cityEventsSource, { name: 'Bangkok Metropolitan Administration — Chatuchak Park', url: 'https://greener.bangkok.go.th/en/park/suan-chatuchak' }],
  },
  pratunam: {
    name: 'Pratunam',
    seoDescription: 'Explore Bangkok’s Pratunam markets and malls with nearby rail and airport connections, shopping landmarks, local timing notes and practical advice.',
    accent: '#3f6e9f',
    accentSoft: '#e9f0f7',
    image: {
      src: '/media/area-guides/pratunam.jpg',
      alt: 'Shoppers browsing the crowded lanes of Pratunam Market',
      source: {
        provider: 'Pexels',
        author: 'Markus Winkler',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/view-of-a-street-with-market-stalls-and-the-baiyoke-tower-ii-skyscraper-in-bangkok-thailand-13620787/',
      },
    },
    shortLabel: 'Wholesale lanes, fashion malls and early starts',
    stationNotes: [
      { name: 'Ratchaprarop', line: 'Airport Rail Link', note: 'The closest rail landmark for much of the market area.' },
      { name: 'Ratchathewi', line: 'BTS Sukhumvit Line', note: 'Useful on the western edge; walking distance depends on your exact shop.' },
      { name: 'Chit Lom / Phaya Thai', line: 'BTS Sukhumvit Line', note: 'Possible approaches for the southern and western edges.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Ratchaprarop for a direct rail approach to the district.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then check the onward rail connection to Ratchaprarop or your exact hotel.' },
    ],
    places: [
      { name: 'Pratunam Market', note: 'Clothing and accessories fill a web of indoor and outdoor lanes.' },
      { name: 'Platinum Fashion Mall', note: 'A large indoor fashion market beside the Pratunam streets.', link: 'https://www.platinumfashionmall.com/' },
      { name: 'Baiyoke Tower II', note: 'A high-rise landmark above the shopping district; check current visitor access before going.' },
    ],
    localMoment: {
      title: 'Morning is the shopping hour',
      note: 'Some wholesale activity starts early, while nearby shops keep their own hours. Treat this as a busy working district, not one single market with one timetable.',
    },
    practicalNotes: [
      'Save the exact shop or mall entrance; neighbouring blocks can be confusing.',
      'Keep bags zipped in dense lanes and leave room for delivery carts.',
      'Check current business hours before planning around one specific store.',
    ],
    sources: [btsSource, airportRailSource, redLineSource],
  },
  riverside: {
    name: 'Riverside',
    seoDescription: 'Plan Bangkok riverfront visits with rail and pier connections, ICONSIAM and nearby sights, airport access, seasonal event notes and bank-by-bank travel advice.',
    accent: '#a65b43',
    accentSoft: '#f4ebe6',
    image: {
      src: '/media/area-guides/riverside.jpg',
      alt: 'ICONSIAM and the Bangkok skyline seen across the Chao Phraya River',
      source: {
        provider: 'Pexels',
        author: 'Tom De Decker',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/waterfront-of-bangkok-from-chao-phraya-river-24243591/',
      },
    },
    shortLabel: 'Start with the bank and pier you actually need',
    stationNotes: [
      { name: 'Charoen Nakhon', line: 'BTS Gold Line', note: 'The rail stop beside ICONSIAM on the Thonburi bank.' },
      { name: 'Krung Thon Buri', line: 'BTS Silom Line and Gold Line', note: 'A transfer point for the Gold Line.' },
      { name: 'Saphan Taksin / Sathorn Pier', line: 'BTS Silom Line and river boats', note: 'A useful boat connection on the opposite bank from ICONSIAM.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Phaya Thai, then BTS and Gold Line for ICONSIAM; other riverfront areas need a different pier.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then plan the onward train or boat around the exact bank and pier.' },
    ],
    places: [
      { name: 'ICONSIAM', note: 'A large riverfront complex with shops, public spaces and the SookSiam food zone.', link: 'https://www.iconsiam.com/en/getting-here' },
      { name: 'Chao Phraya Express Boat', note: 'A practical way to link several riverfront stops; check the pier and service before boarding.', link: 'https://www.thailand.go.th/issue-focus-detail/hop-on-hop-off-boats-to-sightsee-in-bangkok-along-chao-phraya-riverv' },
      { name: 'Charoen Krung', note: 'A long riverside street with historic buildings, galleries and restaurants.' },
    ],
    localMoment: {
      title: 'Loy Krathong follows the lunar calendar',
      note: 'Riverfront programmes, piers and crowd controls change each year. Check the current city and venue announcements before planning an evening on the water.',
    },
    practicalNotes: [
      '“Riverside” covers both banks; name the pier before booking a ride.',
      'Do not assume a boat crossing runs late—check the operator’s last service.',
      'For ICONSIAM, follow the mall’s current BTS, Gold Line and boat directions.',
    ],
    sources: [btsSource, airportRailSource, redLineSource, cityEventsSource, { name: 'ICONSIAM — getting here', url: 'https://www.iconsiam.com/en/getting-here' }],
  },
  thonglor: {
    name: 'Thong Lo',
    seoDescription: 'A practical Thong Lo guide with BTS station access, Soi 55 places, airport rail connections, evening timing advice and tips for navigating the side streets.',
    accent: '#a34865',
    accentSoft: '#f5e9ee',
    image: {
      src: '/media/area-guides/thonglor.jpg',
      alt: 'A local Bangkok neighborhood street with shops and building signs; a representative street view.',
      source: {
        provider: 'Pexels',
        author: 'Jessica Sacco',
        license: 'Pexels License',
        sourceUrl: 'https://www.pexels.com/photo/street-view-of-bangkok-neighborhood-39392859/',
      },
    },
    shortLabel: 'Side-street dining off the BTS corridor',
    stationNotes: [
      { name: 'Thong Lo', line: 'BTS Sukhumvit Line', note: 'The main rail stop for Sukhumvit Soi 55.' },
      { name: 'Ekkamai', line: 'BTS Sukhumvit Line', note: 'Useful for the western edge and nearby bus terminal.' },
      { name: 'Phrom Phong', line: 'BTS Sukhumvit Line', note: 'A reference point on the corridor’s western side.' },
    ],
    airportNotes: [
      { airport: 'Suvarnabhumi · BKK', connection: 'Airport Rail Link to Phaya Thai, then BTS to Thong Lo.' },
      { airport: 'Don Mueang · DMK', connection: 'SRT Red Line to Krung Thep Aphiwat, then use the current MRT/BTS route to Thong Lo.' },
    ],
    places: [
      { name: 'Sukhumvit Soi 55', note: 'Thong Lo’s main spine; side streets branch off in both directions.' },
      { name: 'The Commons Thonglor', note: 'A neighbourhood food and gathering space; check current venue hours.', link: 'https://www.thecommonsbkk.com/' },
      { name: 'Thong Lo cafés and dining lanes', note: 'Most stops are on specific sois rather than right at the BTS gate.' },
    ],
    localMoment: {
      title: 'Evenings are the busy part',
      note: 'Restaurants and bars draw their largest crowds later in the week. If you have a booking, save the soi and entrance—traffic can make a short map distance feel longer.',
    },
    practicalNotes: [
      'Thong Lo means a stretch of road as well as a station; confirm the street number.',
      'A ride-hail pickup on the main road can be slow during the evening rush.',
      'Keep the return station or pickup point pinned before heading down a side street.',
    ],
    sources: [btsSource, airportRailSource, redLineSource],
  },
};

export function getAreaGuideEditorial(slug: string): AreaGuideEditorial | undefined {
  return areaGuideEditorial[slug as AreaGuideSlug];
}
