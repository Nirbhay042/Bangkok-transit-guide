import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';

export type NearbySearchIntent = {
  category: MapCategory | 'all';
  label: string;
};

type MapboxCategory = { canonical_id: string; name: string };
type MapboxCategoryList = { listItems?: MapboxCategory[] };
type MapboxPoiProperties = {
  name?: string;
  name_preferred?: string;
  mapbox_id?: string;
  full_address?: string;
  address?: string;
  place_formatted?: string;
  poi_category?: string[];
  poi_category_ids?: string[];
  maki?: string;
};
type MapboxPoiFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: MapboxPoiProperties;
};
type MapboxPoiResponse = { features?: MapboxPoiFeature[] };
type NearbyCacheEntry = { savedAt: number; places: BangkokMapPlace[] };

const MAPBOX_SEARCH_URL = 'https://api.mapbox.com/search/searchbox/v1';
const SEARCH_RADIUS_METERS = 5_000;
const SEARCH_RADIUS_DEGREES = 0.05;
const MAX_RESULTS_PER_CATEGORY = 25;
const REQUEST_TIMEOUT_MS = 14_000;
const CACHE_TTL_MS = 2 * 60_000;
const CATEGORY_CACHE_TTL_MS = 12 * 60 * 60_000;
const nearbyCache = new Map<string, NearbyCacheEntry>();
let categoryCache: { expiresAt: number; items: MapboxCategory[] } | null = null;
let categoryRequest: Promise<MapboxCategory[]> | null = null;

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '';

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

function normalized(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function findCategory(items: MapboxCategory[], ids: string[], terms: RegExp): string | null {
  for (const id of ids) {
    const match = items.find((item) => item.canonical_id === id);
    if (match) return match.canonical_id;
  }
  return items.find((item) => terms.test(`${item.canonical_id} ${item.name}`.toLocaleLowerCase()))?.canonical_id ?? null;
}

function getCategoryIds(items: MapboxCategory[], category: MapCategory | 'all') {
  const candidates: Record<MapCategory, { ids: string[]; terms: RegExp }> = {
    Hotels: { ids: ['lodging', 'hotel'], terms: /\b(lodging|hotel|accommodation)\b/ },
    Restaurants: { ids: ['food_and_drink', 'restaurant', 'food'], terms: /\b(food|restaurant|cafe|coffee)\b/ },
    Hospitals: { ids: ['health_services', 'hospital'], terms: /\b(health|hospital|medical|clinic)\b/ },
    Pharmacies: { ids: ['pharmacy', 'health_services'], terms: /\b(pharmacy|chemist|drugstore|health services)\b/ },
    Shopping: { ids: ['shopping'], terms: /\b(shopping|mall|market)\b/ },
    Parks: { ids: ['parks', 'park', 'outdoors_and_recreation'], terms: /\b(park|garden|outdoor)\b/ },
    Temples: { ids: ['place_of_worship', 'religious_organization', 'temple'], terms: /\b(worship|religious|temple|church|mosque)\b/ },
    Attractions: { ids: ['attractions', 'tourist_attraction', 'things_to_do', 'museum'], terms: /\b(attraction|tourism|museum|landmark|things to do)\b/ },
    'Metro stations': { ids: ['transit', 'transportation'], terms: /\b(transit|transportation|station)\b/ },
  };
  const categories = category === 'all'
    ? (['Hotels', 'Restaurants', 'Hospitals', 'Pharmacies', 'Shopping', 'Parks', 'Temples', 'Attractions'] as MapCategory[])
    : [category];
  return [...new Set(categories
    .map((item) => findCategory(items, candidates[item].ids, candidates[item].terms))
    .filter((id): id is string => Boolean(id)))];
}

async function readJson<T>(url: string, signal?: AbortSignal, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error('Mapbox rejected the search token. The token must allow Mapbox Search Box requests.');
      }
      throw new Error(`Nearby place search failed (HTTP ${response.status}). Please try again.`);
    }
    return await response.json() as T;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (controller.signal.aborted) throw new Error('Nearby place search took too long. Please try again.');
    if (error instanceof TypeError) throw new Error('Could not reach Mapbox nearby search. Check the connection and try again.');
    throw error instanceof Error ? error : new Error('Nearby places could not be loaded. Please try again.');
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

async function getCategoryList(): Promise<MapboxCategory[]> {
  if (categoryCache && categoryCache.expiresAt > Date.now()) return categoryCache.items;
  if (categoryRequest) return categoryRequest;
  if (!MAPBOX_TOKEN) throw new Error('Nearby search needs the Mapbox access token configured for this app.');
  const url = new URL(`${MAPBOX_SEARCH_URL}/list/category`);
  url.searchParams.set('language', 'en');
  url.searchParams.set('access_token', MAPBOX_TOKEN);
  categoryRequest = readJson<MapboxCategoryList>(url.toString(), undefined, REQUEST_TIMEOUT_MS)
    .then((data) => {
      const items = Array.isArray(data.listItems) ? data.listItems : [];
      if (!items.length) throw new Error('Mapbox did not return nearby search categories.');
      categoryCache = { items, expiresAt: Date.now() + CATEGORY_CACHE_TTL_MS };
      return items;
    })
    .finally(() => { categoryRequest = null; });
  return categoryRequest;
}

function distanceMeters(a: [number, number], b: [number, number]) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const [aLat, aLon] = a;
  const [bLat, bLon] = b;
  const dLat = radians(bLat - aLat);
  const dLon = radians(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function featureCategory(properties: MapboxPoiProperties, requested: MapCategory | 'all'): MapCategory | null {
  const categoryText = [
    properties.name,
    properties.name_preferred,
    properties.maki,
    ...(properties.poi_category ?? []),
    ...(properties.poi_category_ids ?? []),
  ].filter(Boolean).join(' ').toLocaleLowerCase();
  if (requested !== 'all') {
    if (requested === 'Hospitals' && /\b(pharmacy|chemist|drugstore)\b/.test(categoryText)) return null;
    if (requested === 'Pharmacies' && !/\b(pharmacy|chemist|drugstore|medicine)\b/.test(categoryText)) return null;
    return requested;
  }
  if (/\b(hotel|lodging|hostel|motel|resort|guest house)\b/.test(categoryText)) return 'Hotels';
  if (/\b(pharmacy|chemist|drugstore|medicine)\b/.test(categoryText)) return 'Pharmacies';
  if (/\b(hospital|clinic|doctor|medical|health service)\b/.test(categoryText)) return 'Hospitals';
  if (/\b(restaurant|food|cafe|coffee|dining)\b/.test(categoryText)) return 'Restaurants';
  if (/\b(shop|shopping|mall|market|store|supermarket)\b/.test(categoryText)) return 'Shopping';
  if (/\b(park|garden|recreation)\b/.test(categoryText)) return 'Parks';
  if (/\b(temple|worship|religious|church|mosque|shrine)\b/.test(categoryText)) return 'Temples';
  return 'Attractions';
}

function toPlace(feature: MapboxPoiFeature, category: MapCategory | 'all', center: [number, number]): BangkokMapPlace | null {
  const properties = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;
  const name = properties.name_preferred?.trim() || properties.name?.trim();
  if (!name || !coordinates || coordinates.length < 2 || !coordinates.every(Number.isFinite)) return null;
  const position: [number, number] = [coordinates[1], coordinates[0]];
  if (distanceMeters(center, position) > SEARCH_RADIUS_METERS) return null;
  const placeCategory = featureCategory(properties, category);
  if (!placeCategory) return null;
  const idPart = properties.mapbox_id || `${coordinates[0].toFixed(5)}-${coordinates[1].toFixed(5)}`;
  return {
    id: `mapbox-nearby-${idPart}`,
    name,
    position,
    category: placeCategory,
    coordinatesSource: 'mapbox',
    description: properties.poi_category?.[0] || properties.maki || placeCategory,
    ...((properties.full_address || properties.address || properties.place_formatted)
      ? { address: properties.full_address || properties.address || properties.place_formatted }
      : {}),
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
  if (!MAPBOX_TOKEN) throw new Error('Nearby search needs the Mapbox access token configured for this app.');
  const key = cacheKey(center, category);
  const cached = nearbyCache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) return cached.places;

  const categoryIds = getCategoryIds(await getCategoryList(), category);
  if (signal?.aborted) return [];
  if (!categoryIds.length) throw new Error('Mapbox does not currently list a nearby category for this search.');
  const results = await Promise.allSettled(categoryIds.map(async (categoryId) => {
    const url = new URL(`${MAPBOX_SEARCH_URL}/category/${encodeURIComponent(categoryId)}`);
    url.searchParams.set('access_token', MAPBOX_TOKEN);
    url.searchParams.set('language', 'en');
    url.searchParams.set('limit', String(MAX_RESULTS_PER_CATEGORY));
    url.searchParams.set('proximity', `${longitude},${latitude}`);
    url.searchParams.set('radius', String(SEARCH_RADIUS_DEGREES));
    url.searchParams.set('exclude_fields', 'photos,reviews');
    return readJson<MapboxPoiResponse>(url.toString(), signal);
  }));
  if (signal?.aborted) return [];
  const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
  const features = results.flatMap((result) => result.status === 'fulfilled' ? result.value.features ?? [] : []);
  if (!features.length && failures.length === results.length) {
    const firstError = failures[0]?.reason;
    throw firstError instanceof Error ? firstError : new Error('Nearby places could not be loaded. Please try again.');
  }
  const seen = new Set<string>();
  const places = features.flatMap((feature) => {
    const place = toPlace(feature, category, center);
    if (!place) return [];
    const key = `${normalized(place.name)}|${place.position[0].toFixed(5)}|${place.position[1].toFixed(5)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [place];
  });
  nearbyCache.set(key, { savedAt: Date.now(), places });
  return places;
}
