import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';

export type NearbySearchIntent = {
  category: MapCategory | 'all';
  label: string;
};

type OverpassElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type OverpassResponse = { elements?: OverpassElement[] };
type CacheEntry = { savedAt: number; places: BangkokMapPlace[] };

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const SEARCH_RADIUS_METERS = 5_000;
const MAX_RESULTS = 100;
const REQUEST_TIMEOUT_MS = 18_000;
const CACHE_TTL_MS = 2 * 60_000;
const nearbyCache = new Map<string, CacheEntry>();

export function parseNearbySearchIntent(query: string): NearbySearchIntent | null {
  const normalized = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
  const isNearbySearch = /\bnear\s+(?:me|my location)\b|\bnearby\b|\bclose\s+to\s+me\b|\baround\s+me\b/.test(normalized);
  if (!isNearbySearch) return null;

  const terms = normalized.replace(/\bnear\s+(?:me|my location)\b|\bnearby\b|\bclose\s+to\s+me\b|\baround\s+me\b/g, ' ').trim();
  if (/\b(hotels?|hostels?|guest\s*houses?|motels?|resorts?)\b/.test(terms)) return { category: 'Hotels', label: 'Hotels' };
  if (/\b(restor\w*|restaurants?|cafes?|coffee|food|fast\s*food)\b/.test(terms)) return { category: 'Restaurants', label: 'Restaurants & cafés' };
  if (/\b(hospitals?|clinics?|doctors?|medical|emergency)\b/.test(terms)) return { category: 'Hospitals', label: 'Hospitals & clinics' };
  if (/\b(pharmacies|pharmacy|chemist|drugstore|medicine)\b/.test(terms)) return { category: 'Pharmacies', label: 'Pharmacies' };
  if (/\b(shopping|shops?|malls?|supermarkets?|groceries|grocery|market)\b/.test(terms)) return { category: 'Shopping', label: 'Shopping' };
  if (/\b(parks?|gardens?)\b/.test(terms)) return { category: 'Parks', label: 'Parks & gardens' };
  if (/\b(temples?|wats?|churches|mosques|shrines)\b/.test(terms)) return { category: 'Temples', label: 'Temples & places of worship' };
  if (/\b(attractions?|sights?|museums?|monuments?|landmarks?|things\s+to\s+do)\b/.test(terms)) return { category: 'Attractions', label: 'Attractions' };
  return { category: 'all', label: 'Places' };
}

function overpassSelectors(category: MapCategory | 'all') {
  const all: string[] = [
    '["tourism"~"^(hotel|guest_house|hostel|motel|resort)$"]',
    '["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]',
    '["amenity"~"^(hospital|clinic|doctors|pharmacy)$"]',
    '["healthcare"~"^(hospital|clinic|doctor|pharmacy)$"]',
    '["shop"~"^(supermarket|mall|department_store|convenience)$"]',
    '["leisure"~"^(park|garden)$"]',
    '["amenity"="place_of_worship"]["religion"="buddhist"]',
    '["tourism"~"^(attraction|museum|gallery)$"]',
    '["historic"~"^(monument|memorial|castle)$"]',
  ];
  if (category === 'all') return all;
  if (category === 'Hotels') return [all[0]!];
  if (category === 'Restaurants') return [all[1]!];
  if (category === 'Hospitals') return [all[2]!, '["healthcare"~"^(hospital|clinic|doctor)$"]'];
  if (category === 'Pharmacies') return ['["amenity"="pharmacy"]', '["healthcare"="pharmacy"]'];
  if (category === 'Shopping') return [all[4]!];
  if (category === 'Parks') return [all[5]!];
  if (category === 'Temples') return [all[6]!];
  return [all[7]!, all[8]!];
}

function categoryFor(tags: Record<string, string>): MapCategory {
  const tourism = tags.tourism;
  const amenity = tags.amenity;
  const healthcare = tags.healthcare;
  if (tourism && ['hotel', 'guest_house', 'hostel', 'motel', 'resort'].includes(tourism)) return 'Hotels';
  if (amenity && ['restaurant', 'cafe', 'fast_food', 'food_court'].includes(amenity)) return 'Restaurants';
  if (amenity === 'pharmacy' || healthcare === 'pharmacy') return 'Pharmacies';
  if (
    ['hospital', 'clinic', 'doctors'].includes(amenity ?? '')
    || ['hospital', 'clinic', 'doctor'].includes(healthcare ?? '')
  ) return 'Hospitals';
  if (tags.shop) return 'Shopping';
  if (tags.leisure === 'park' || tags.leisure === 'garden') return 'Parks';
  if (amenity === 'place_of_worship') return 'Temples';
  return 'Attractions';
}

function toPlace(element: OverpassElement): BangkokMapPlace | null {
  const tags = element.tags ?? {};
  const name = [tags['name:en'], tags.int_name, tags.name]
    .map((value) => value?.trim())
    .find((value) => value && /\p{Script=Latin}/u.test(value));
  if (!name) return null;

  const point = element.type === 'node'
    ? (element.lat != null && element.lon != null ? [element.lat, element.lon] : null)
    : (element.center ? [element.center.lat, element.center.lon] : null);
  if (!point || !point.every(Number.isFinite)) return null;

  const address = tags['addr:full'] || [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
  const placeType = tags.amenity || tags.healthcare || tags.tourism || tags.shop || tags.leisure || tags.historic || '';
  return {
    id: `nearby-osm-${element.type}-${element.id}`,
    name,
    position: point as [number, number],
    category: categoryFor(tags),
    coordinatesSource: 'osm',
    description: tags.cuisine
      ? `${placeType.replaceAll('_', ' ')} · ${tags.cuisine.replaceAll(';', ', ')}`
      : placeType.replaceAll('_', ' '),
    ...(address ? { address } : {}),
    ...(tags['addr:full'] || (tags['addr:housenumber'] && tags['addr:street']) ? { addressIsExact: true } : {}),
    ...(tags.opening_hours ? { openingHours: tags.opening_hours } : {}),
    ...(tags.cuisine ? { cuisine: tags.cuisine.replaceAll(';', ', ') } : {}),
    ...(tags.website || tags['contact:website'] ? { website: tags.website || tags['contact:website'] } : {}),
    ...(tags.phone || tags['contact:phone'] ? { phone: tags.phone || tags['contact:phone'] } : {}),
    ...(tags.stars ? { stars: tags.stars } : {}),
    ...(tags.tourism ? { propertyType: tags.tourism.replaceAll('_', ' ') } : {}),
  };
}

function cacheKey(center: [number, number], category: MapCategory | 'all') {
  return `${category}:${center[0].toFixed(3)}:${center[1].toFixed(3)}`;
}

export async function searchNearbyPlaces(
  center: [number, number],
  category: MapCategory | 'all',
  signal?: AbortSignal,
): Promise<BangkokMapPlace[]> {
  const [latitude, longitude] = center;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('A valid device location is needed to search nearby places.');
  }
  const key = cacheKey(center, category);
  const cached = nearbyCache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) return cached.places;

  const around = `around:${SEARCH_RADIUS_METERS},${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const selectors = overpassSelectors(category);
  const query = `[out:json][timeout:20];(${selectors.map((selector) => `nwr(${around})${selector};`).join('')});out center tags ${MAX_RESULTS};`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ data: query }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(response.status === 429
        ? 'Nearby search is busy right now. Please try again shortly.'
        : 'Nearby places could not be loaded. Please try again shortly.');
    }
    const data = await response.json() as OverpassResponse;
    const seen = new Set<string>();
    const places = (data.elements ?? []).flatMap((element) => {
      const place = toPlace(element);
      if (!place) return [];
      const key = `${place.name.toLocaleLowerCase()}|${place.position[0].toFixed(5)}|${place.position[1].toFixed(5)}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [place];
    });
    nearbyCache.set(key, { savedAt: Date.now(), places });
    return places;
  } catch (error) {
    if (controller.signal.aborted) {
      if (signal?.aborted) throw error;
      throw new Error('Nearby search timed out. Please try again.');
    }
    throw error instanceof Error ? error : new Error('Nearby places could not be loaded. Please try again shortly.');
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
