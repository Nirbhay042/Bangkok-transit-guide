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
type MapboxGeocodingFeature = {
  id?: string;
  text?: string;
  place_name?: string;
  center?: [number, number];
  geometry?: { coordinates?: [number, number] };
  properties?: { category?: string };
};
type MapboxGeocodingResponse = { features?: MapboxGeocodingFeature[] };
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
  return [...new Set(categories.flatMap((item) => {
    const exact = candidates[item].ids
      .map((id) => items.find((entry) => entry.canonical_id === id)?.canonical_id)
      .filter((id): id is string => Boolean(id));
    if (exact.length) return exact;
    const matched = items.find((entry) => candidates[item].terms.test(`${entry.canonical_id} ${entry.name}`.toLocaleLowerCase()));
    return matched ? [matched.canonical_id] : [];
  }))];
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
        throw new Error('Mapbox rejected the access token for nearby search. Check the token restrictions and Maps/Search API access.');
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
  if (/\b(hospitals?|clinics?|doctors?|medical|health service)\b/.test(categoryText)) return 'Hospitals';
  if (/\b(restaurant|food|cafe|coffee|dining)\b/.test(categoryText)) return 'Restaurants';
  if (/\b(shop|shopping|mall|market|store|supermarket)\b/.test(categoryText)) return 'Shopping';
  if (/\b(parks?|gardens?|recreation)\b/.test(categoryText)) return 'Parks';
  if (/\b(temples?|worship|religious|church|mosque|shrines?)\b/.test(categoryText)) return 'Temples';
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

function fallbackTerms(category: MapCategory | 'all'): Array<{ query: string; category: MapCategory }> {
  const terms: Record<MapCategory, string[]> = {
    Hotels: ['hotel'],
    Restaurants: ['restaurant'],
    Hospitals: ['hospital'],
    Pharmacies: ['pharmacy'],
    Shopping: ['shopping mall'],
    Parks: ['park', 'garden'],
    Temples: ['temple'],
    Attractions: ['tourist attraction'],
    'Metro stations': ['metro station'],
  };
  const categories = category === 'all'
    ? (['Hotels', 'Restaurants', 'Hospitals', 'Pharmacies', 'Shopping', 'Parks', 'Temples', 'Attractions'] as MapCategory[])
    : [category];
  return categories.flatMap((item) => terms[item].map((query) => ({ query, category: item })));
}

async function searchForward(query: string, center: [number, number], signal?: AbortSignal) {
  const url = new URL(`${MAPBOX_SEARCH_URL}/forward`);
  url.searchParams.set('q', query);
  url.searchParams.set('access_token', MAPBOX_TOKEN);
  url.searchParams.set('language', 'en');
  url.searchParams.set('types', 'poi');
  url.searchParams.set('limit', '10');
  url.searchParams.set('proximity', `${center[1]},${center[0]}`);
  url.searchParams.set('radius', String(SEARCH_RADIUS_DEGREES));
  return readJson<MapboxPoiResponse>(url.toString(), signal);
}

async function searchGeocodingV5(query: string, center: [number, number], signal?: AbortSignal) {
  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`);
  url.searchParams.set('access_token', MAPBOX_TOKEN);
  url.searchParams.set('language', 'en');
  url.searchParams.set('types', 'poi');
  url.searchParams.set('limit', '10');
  url.searchParams.set('proximity', `${center[1]},${center[0]}`);
  return readJson<MapboxGeocodingResponse>(url.toString(), signal);
}

function toGeocodingPlace(
  feature: MapboxGeocodingFeature,
  category: MapCategory,
  center: [number, number],
): BangkokMapPlace | null {
  const coordinates = feature.geometry?.coordinates ?? feature.center;
  const name = feature.text?.trim();
  if (!name || !coordinates || coordinates.length < 2 || !coordinates.every(Number.isFinite)) return null;
  const position: [number, number] = [coordinates[1], coordinates[0]];
  if (distanceMeters(center, position) > SEARCH_RADIUS_METERS) return null;
  const placeCategory = featureCategory({
    name,
    poi_category: feature.properties?.category ? [feature.properties.category] : [],
  }, category);
  if (!placeCategory) return null;
  return {
    id: `mapbox-nearby-${feature.id || `${coordinates[0].toFixed(5)}-${coordinates[1].toFixed(5)}`}`,
    name,
    position,
    category: placeCategory,
    coordinatesSource: 'mapbox',
    description: feature.properties?.category || placeCategory,
    ...(feature.place_name ? { address: feature.place_name } : {}),
  };
}

function uniquePlaces(places: BangkokMapPlace[]) {
  const seen = new Set<string>();
  return places.filter((place) => {
    const key = `${normalized(place.name)}|${place.position[0].toFixed(5)}|${place.position[1].toFixed(5)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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

  let primaryError: unknown;
  try {
    const categoryIds = getCategoryIds(await getCategoryList(), category);
    if (signal?.aborted) return [];
    const responses = await Promise.allSettled(categoryIds.map(async (categoryId) => {
      const url = new URL(`${MAPBOX_SEARCH_URL}/category/${encodeURIComponent(categoryId)}`);
      url.searchParams.set('access_token', MAPBOX_TOKEN);
      url.searchParams.set('language', 'en');
      url.searchParams.set('limit', String(MAX_RESULTS_PER_CATEGORY));
      url.searchParams.set('proximity', `${longitude},${latitude}`);
      url.searchParams.set('radius', String(SEARCH_RADIUS_DEGREES));
      url.searchParams.set('exclude_fields', 'photos,reviews');
      return readJson<MapboxPoiResponse>(url.toString(), signal);
    }));
    const failures = responses.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    const features = responses.flatMap((result) => result.status === 'fulfilled' ? result.value.features ?? [] : []);
    if (failures.length === responses.length && failures[0]) primaryError = failures[0].reason;
    const places = uniquePlaces(features.flatMap((feature) => {
      const place = toPlace(feature, category, center);
      return place ? [place] : [];
    }));
    if (places.length) {
      nearbyCache.set(key, { savedAt: Date.now(), places });
      return places;
    }
  } catch (error) {
    primaryError = error;
  }
  if (signal?.aborted) return [];

  const terms = fallbackTerms(category);
  const forwardResults = await Promise.allSettled(terms.map(async (term) => ({
    category: term.category,
    response: await searchForward(term.query, center, signal),
  })));
  if (signal?.aborted) return [];
  const forwardFeatures = forwardResults.flatMap((result) => result.status === 'fulfilled'
    ? result.value.response.features?.flatMap((feature) => {
      const place = toPlace(feature, result.value.category, center);
      return place ? [place] : [];
    }) ?? []
    : []);
  const forwardPlaces = uniquePlaces(forwardFeatures);
  if (forwardPlaces.length) {
    nearbyCache.set(key, { savedAt: Date.now(), places: forwardPlaces });
    return forwardPlaces;
  }
  const forwardFailures = forwardResults.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (forwardFailures.length === forwardResults.length && forwardFailures[0]) primaryError ??= forwardFailures[0].reason;
  if (signal?.aborted) return [];

  const geocodingResults = await Promise.allSettled(terms.map(async (term) => ({
    category: term.category,
    response: await searchGeocodingV5(term.query, center, signal),
  })));
  if (signal?.aborted) return [];
  const geocodingPlaces = uniquePlaces(geocodingResults.flatMap((result) => result.status === 'fulfilled'
    ? result.value.response.features?.flatMap((feature) => {
      const place = toGeocodingPlace(feature, result.value.category, center);
      return place ? [place] : [];
    }) ?? []
    : []));
  if (geocodingPlaces.length) {
    nearbyCache.set(key, { savedAt: Date.now(), places: geocodingPlaces });
    return geocodingPlaces;
  }
  const geocodingFailures = geocodingResults.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (geocodingFailures.length === geocodingResults.length && geocodingFailures[0]) primaryError ??= geocodingFailures[0].reason;
  if (primaryError) throw primaryError instanceof Error ? primaryError : new Error('Nearby places could not be loaded. Please try again.');
  return [];
}
