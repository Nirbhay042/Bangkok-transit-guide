import { BANGKOK_CITY_BOUNDS, isPointInBangkok } from '../data/bangkok-map';
import type { MapBounds } from './dashboard-map-controller';

export type GeocodedBangkokLocation = {
  id: string;
  name: string;
  address: string;
  category: string;
  position: [number, number];
  bounds?: MapBounds;
  imageUrl?: string;
  description?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
};

type NominatimResult = {
  place_id?: number | string;
  osm_type?: string;
  osm_id?: number | string;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  type?: string;
  category?: string;
  boundingbox?: string[];
};

const searchCache = new Map<string, GeocodedBangkokLocation[]>();
const worldwideSearchCache = new Map<string, GeocodedBangkokLocation[]>();
const MAX_CACHED_SEARCHES = 60;
const MAPBOX_SEARCH_BOX_URL = 'https://api.mapbox.com/search/searchbox/v1/forward';
const MAPBOX_ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '';

function isRecord(value: unknown): value is NominatimResult {
  return typeof value === 'object' && value !== null;
}

function parseBounds(value: string[] | undefined): MapBounds | undefined {
  if (!value || value.length < 4) return undefined;
  const [south, north, west, east] = value.slice(0, 4).map(Number);
  if (
    ![south, north, west, east].every(Number.isFinite)
    || south < -90
    || north > 90
    || west < -180
    || east > 180
    || south > north
    || west > east
  ) return undefined;
  return [[south, west], [north, east]];
}

export async function searchBangkokLocations(
  query: string,
  signal?: AbortSignal,
  locale = 'en',
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ');
  if (normalizedQuery.length < 3) return [];

  const cacheKey = `${locale}:${normalizedQuery.toLocaleLowerCase()}`;
  const cachedResults = searchCache.get(cacheKey);
  if (cachedResults) return cachedResults;

  const [[south, west], [north, east]] = BANGKOK_CITY_BOUNDS;
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: `${normalizedQuery}, Bangkok, Thailand`,
    viewbox: `${west},${north},${east},${south}`,
    bounded: '1',
    countrycodes: 'th',
    limit: '5',
    addressdetails: '0',
    'accept-language': locale,
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    signal,
    headers: {
      Accept: 'application/json',
      'Accept-Language': locale,
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  if (!response.ok) {
    throw new Error(`Bangkok location search failed with status ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new Error('Bangkok location search returned an invalid response.');
  }

  const results: GeocodedBangkokLocation[] = [];
  payload.forEach((value: unknown, index: number) => {
    if (!isRecord(value)) return;

    const latitude = Number(value.lat);
    const longitude = Number(value.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const position: [number, number] = [latitude, longitude];
    if (!isPointInBangkok(position)) return;

    const address = typeof value.display_name === 'string' ? value.display_name : '';
    const name = typeof value.name === 'string' && value.name.trim()
      ? value.name.trim()
      : address.split(',')[0]?.trim();
    if (!name) return;

    const category = typeof value.type === 'string'
      ? value.type.replace(/_/g, ' ')
      : typeof value.category === 'string'
        ? value.category
        : 'place';
    const osmType = typeof value.osm_type === 'string' ? value.osm_type : 'place';
    const osmId = value.osm_id ?? value.place_id ?? index;
    const bounds = parseBounds(value.boundingbox);

    results.push({
      id: `osm-${osmType}-${osmId}`,
      name,
      address: address || name,
      category,
      position,
      ...(bounds ? { bounds } : {}),
    });
  });

  searchCache.set(cacheKey, results);
  if (searchCache.size > MAX_CACHED_SEARCHES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  return results;
}

export async function searchWorldwideLocations(
  query: string,
  signal?: AbortSignal,
  locale = 'en',
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ');
  if (normalizedQuery.length < 3) return [];

  const cacheKey = `${locale}:${normalizedQuery.toLocaleLowerCase()}`;
  const cachedResults = worldwideSearchCache.get(cacheKey);
  if (cachedResults) return cachedResults;

  const params = new URLSearchParams({
    format: 'jsonv2',
    q: normalizedQuery,
    limit: '5',
    addressdetails: '0',
    'accept-language': locale,
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    signal,
    headers: {
      Accept: 'application/json',
      'Accept-Language': locale,
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  if (!response.ok) throw new Error(`Worldwide location search failed with status ${response.status}.`);

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error('Worldwide location search returned an invalid response.');

  const results: GeocodedBangkokLocation[] = [];
  payload.forEach((value: unknown, index: number) => {
    if (!isRecord(value)) return;

    const latitude = Number(value.lat);
    const longitude = Number(value.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 85.0511 || Math.abs(longitude) > 180) return;

    const address = typeof value.display_name === 'string' ? value.display_name : '';
    const name = typeof value.name === 'string' && value.name.trim()
      ? value.name.trim()
      : address.split(',')[0]?.trim();
    if (!name) return;

    const category = typeof value.type === 'string'
      ? value.type.replace(/_/g, ' ')
      : typeof value.category === 'string'
        ? value.category
        : 'place';
    const osmType = typeof value.osm_type === 'string' ? value.osm_type : 'place';
    const osmId = value.osm_id ?? value.place_id ?? index;
    const bounds = parseBounds(value.boundingbox);
    results.push({
      id: `osm-${osmType}-${osmId}`,
      name,
      address: address || name,
      category,
      position: [latitude, longitude],
      ...(bounds ? { bounds } : {}),
    });
  });

  worldwideSearchCache.set(cacheKey, results);
  if (worldwideSearchCache.size > MAX_CACHED_SEARCHES) {
    const oldestKey = worldwideSearchCache.keys().next().value;
    if (oldestKey) worldwideSearchCache.delete(oldestKey);
  }
  return results;
}

async function searchBangkokPoiLocations(
  query: string,
  category: 'Hotels' | 'Restaurants',
  signal?: AbortSignal,
  locale = 'en',
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ').slice(0, 256);
  if (normalizedQuery.length < 3 || !MAPBOX_ACCESS_TOKEN) return [];

  const params = new URLSearchParams({
    q: normalizedQuery,
    access_token: MAPBOX_ACCESS_TOKEN,
    language: locale === 'en-GB' ? 'en' : locale,
    country: 'TH',
    types: 'poi',
    limit: '10',
    proximity: '100.5018,13.7563',
  });
  const response = await fetch(`${MAPBOX_SEARCH_BOX_URL}?${params}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Hotel map lookup failed with status ${response.status}.`);

  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray((payload as { features?: unknown }).features)) return [];
  const features = (payload as {
    features: Array<{
      id?: string;
      text?: string;
      place_name?: string;
      geometry?: { coordinates?: unknown };
      properties?: { mapbox_id?: string; name?: string; full_address?: string };
    }>;
  }).features;

  return features.flatMap((feature) => {
    const coordinates = feature.geometry?.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
    const longitude = Number(coordinates[0]);
    const latitude = Number(coordinates[1]);
    const position: [number, number] = [latitude, longitude];
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !isPointInBangkok(position)) return [];
    const name = feature.properties?.name?.trim()
      || feature.text?.trim()
      || feature.place_name?.split(',')[0]?.trim();
    if (!name) return [];
    return [{
      id: `mapbox-${category === 'Hotels' ? 'hotel' : 'restaurant'}-${feature.properties?.mapbox_id ?? feature.id ?? `${latitude.toFixed(5)}-${longitude.toFixed(5)}`}`,
      name,
      address: feature.properties?.full_address?.trim() || feature.place_name?.trim() || name,
      category,
      position,
    }];
  });
}

export function searchBangkokHotelLocations(
  query: string,
  signal?: AbortSignal,
  locale = 'en',
): Promise<GeocodedBangkokLocation[]> {
  return searchBangkokPoiLocations(query, 'Hotels', signal, locale);
}

export function searchBangkokRestaurantLocations(
  query: string,
  signal?: AbortSignal,
  locale = 'en',
): Promise<GeocodedBangkokLocation[]> {
  return searchBangkokPoiLocations(query, 'Restaurants', signal, locale);
}
