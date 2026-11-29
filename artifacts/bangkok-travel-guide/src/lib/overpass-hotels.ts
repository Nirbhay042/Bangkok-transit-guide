import { isPointInBangkok, type BangkokMapPlace } from '../data/bangkok-map';
import { guideEntries } from '../data/guide';
import { getBangkokMapPlaces as getBangkokMapPlacesApi } from '@workspace/api-client-react';

const CACHE_KEY = 'bangkok-field-guide:osm-map-places:bangkok-city:v3';
const DASHBOARD_CACHE_KEY = 'bangkok-field-guide:dashboard-map-places:osm:v1';
const LEGACY_HOTEL_CACHE_KEY = 'bangkok-field-guide:osm-hotels:bangkok-city:v2';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const STALE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const BANGKOK_BBOX = '13.49,100.32,14.02,100.95';

type OverpassElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type OverpassResponse = { elements?: OverpassElement[] };
type CacheRecord = { savedAt: number; places: BangkokMapPlace[]; notice?: string };

export class OverpassHotelsError extends Error {
  readonly status?: number;
  readonly retryable: boolean;

  constructor(message: string, status?: number, retryable = true) {
    super(message);
    this.name = 'OverpassHotelsError';
    this.status = status;
    this.retryable = retryable;
  }
}

function cachedRecord(): CacheRecord | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY) || localStorage.getItem(LEGACY_HOTEL_CACHE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as CacheRecord;
    const age = Date.now() - record.savedAt;
    if (!Number.isFinite(record.savedAt) || age < 0 || age > STALE_CACHE_TTL_MS || !Array.isArray(record.places)) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    if (!localStorage.getItem(CACHE_KEY)) localStorage.setItem(CACHE_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

export function getCachedBangkokHotels(): { places: BangkokMapPlace[]; stale: boolean } | null {
  const cached = getCachedBangkokMapPlaces();
  return cached ? { ...cached, places: cached.places.filter((place) => place.category === 'Hotels') } : null;
}

export function getCachedBangkokMapPlaces(): { places: BangkokMapPlace[]; stale: boolean } | null {
  const record = cachedRecord();
  if (!record) return null;
  return { places: record.places, stale: Date.now() - record.savedAt > CACHE_TTL_MS };
}

export function getCachedDashboardMapPlaces(): { places: BangkokMapPlace[]; stale: boolean; notice?: string } | null {
  try {
    const raw = localStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as CacheRecord;
    const age = Date.now() - record.savedAt;
    if (!Number.isFinite(record.savedAt) || age < 0 || age > STALE_CACHE_TTL_MS || !Array.isArray(record.places)) {
      localStorage.removeItem(DASHBOARD_CACHE_KEY);
      return null;
    }
    return { places: record.places, stale: age > CACHE_TTL_MS, ...(record.notice ? { notice: record.notice } : {}) };
  } catch {
    return null;
  }
}

export async function fetchDashboardMapPlaces(options: {
  force?: boolean;
  signal?: AbortSignal;
} = {}): Promise<{ places: BangkokMapPlace[]; notice?: string }> {
  if (!options.force) {
    const cached = getCachedDashboardMapPlaces();
    if (cached && !cached.stale) {
      return { places: cached.places, ...(cached.notice ? { notice: cached.notice } : {}) };
    }
  }
  try {
    const requestOptions = { signal: options.signal, credentials: 'include' as const };
    const [allPlacesResult, stationResult] = await Promise.allSettled([
      getBangkokMapPlacesApi({ category: 'all' }, requestOptions),
      getBangkokMapPlacesApi({ category: 'Metro stations' }, requestOptions),
    ]);
    if (allPlacesResult.status === 'rejected' && stationResult.status === 'rejected') {
      throw allPlacesResult.reason;
    }
    const allPlaces = allPlacesResult.status === 'fulfilled' ? allPlacesResult.value.places : [];
    const stationPlaces = stationResult.status === 'fulfilled' ? stationResult.value.places : [];
    const notice = allPlacesResult.status === 'rejected'
      ? 'The OpenStreetMap places service is temporarily unavailable. Showing the station results found by Photon instead.'
      : stationResult.status === 'rejected'
        ? 'The station list could not be refreshed. Showing map places currently available from OpenStreetMap.'
        : undefined;
    const categories: BangkokMapPlace['category'][] = [
      'Attractions', 'Hotels', 'Shopping', 'Restaurants', 'Parks',
      'Temples', 'Metro stations', 'Hospitals', 'Pharmacies',
    ];
    const places = [...allPlaces, ...stationPlaces].flatMap((place): BangkokMapPlace[] => {
      const position: [number, number] = [place.latitude, place.longitude];
      if (!categories.includes(place.category as BangkokMapPlace['category'])
        || !isPointInBangkok(position)) return [];
      return [{
        id: place.id,
        name: place.name,
        position,
        category: place.category as BangkokMapPlace['category'],
        coordinatesSource: 'osm',
        ...(place.address ? { address: place.address } : {}),
        ...(place.description ? { description: place.description } : {}),
      }];
    });
    const uniquePlaces = [...new Map(places.map((place) => [place.id, place])).values()];
    try {
      localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({
        savedAt: Date.now(),
        places: uniquePlaces,
        ...(notice ? { notice } : {}),
      } satisfies CacheRecord));
    } catch {
      // Private browsing can disable storage; the current map response remains usable.
    }
    return { places: uniquePlaces, ...(notice ? { notice } : {}) };
  } catch (error) {
    if (error instanceof OverpassHotelsError) throw error;
    const status = error && typeof error === 'object' && 'status' in error
      && typeof error.status === 'number' ? error.status : undefined;
    const message = error instanceof Error ? error.message : 'OpenStreetMap place data could not be loaded.';
    throw new OverpassHotelsError(
      options.signal?.aborted ? 'The map place lookup was cancelled.' : message,
      status,
    );
  }
}

function cachedPlaces(requireFoodAddressPrecision = false): BangkokMapPlace[] | null {
  const cached = getCachedBangkokMapPlaces();
  if (!cached || cached.stale) return null;
  if (requireFoodAddressPrecision) {
    const hasAddressPrecisionMetadata = cached.places.some(
      (place) => place.category === 'Restaurants' && typeof place.addressIsExact === 'boolean',
    );
    if (!hasAddressPrecisionMetadata) return null;
  }
  return cached.places;
}

function nameFromTags(tags: Record<string, string>) {
  return [tags['name:en'], tags.int_name, tags.name]
    .map((value) => value?.trim())
    .find((value) => value && /\p{Script=Latin}/u.test(value) && !/\p{L}/u.test(value.replace(/\p{Script=Latin}/gu, '')));
}

function imageFromTags(tags: Record<string, string>) {
  const image = tags.image?.trim();
  if (image && /^https?:\/\//i.test(image)) return image;
  const commons = tags.wikimedia_commons?.replace(/^File:/i, '').trim();
  return commons ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commons)}?width=960` : undefined;
}

function matchingGuideEntry(name: string) {
  const normalized = name.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  if (!normalized) return undefined;
  return guideEntries.find((entry) => {
    const candidate = entry.name.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    return candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate);
  });
}

function hotelPlace(element: OverpassElement): BangkokMapPlace | null {
  const tags = element.tags ?? {};
  const name = nameFromTags(tags);
  const position = element.type === 'node'
    ? (element.lat != null && element.lon != null ? [element.lat, element.lon] : null)
    : (element.center ? [element.center.lat, element.center.lon] : null);
  if (!position || !name) return null;

  const address = tags['addr:full'] || [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
  const guideEntry = matchingGuideEntry(name);
  const imageUrl = imageFromTags(tags) || guideEntry?.imageUrl;

  return {
    id: `osm-hotel-${element.type}-${element.id}`,
    name,
    position: position as [number, number],
    category: 'Hotels',
    coordinatesSource: 'osm',
    ...(guideEntry ? { guideEntryId: guideEntry.id, guideCategory: guideEntry.category } : {}),
    ...(tags.tourism ? { propertyType: tags.tourism.replaceAll('_', ' ') } : {}),
    ...(tags.description || guideEntry?.detail ? { description: tags.description || guideEntry?.detail } : {}),
    ...(tags.stars ? { stars: tags.stars } : {}),
    ...(imageUrl ? { imageUrl, imageAlt: guideEntry?.imageAlt || `Photo of ${name}` } : {}),
    ...(guideEntry?.imageCredit ? { imageCredit: guideEntry.imageCredit } : {}),
    ...(tags.opening_hours ? { openingHours: tags.opening_hours } : {}),
    ...(tags.phone || tags['contact:phone'] ? { phone: tags.phone || tags['contact:phone'] } : {}),
    ...(address ? { address } : {}),
    ...((tags.website || tags['contact:website']) ? { website: tags.website || tags['contact:website'] } : {}),
  };
}

function localPlace(element: OverpassElement): BangkokMapPlace | null {
  const tags = element.tags ?? {};
  const name = nameFromTags(tags);
  const position = element.type === 'node'
    ? (element.lat != null && element.lon != null ? [element.lat, element.lon] : null)
    : (element.center ? [element.center.lat, element.center.lon] : null);
  if (!position || !name) return null;
  const fullAddress = tags['addr:full']?.trim();
  const houseNumber = tags['addr:housenumber']?.trim();
  const street = tags['addr:street']?.trim();
  const address = fullAddress || [
    houseNumber,
    street,
    tags['addr:suburb'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
  const addressIsExact = Boolean(fullAddress || (houseNumber && street));
  const isStation = tags.railway === 'station' || tags.subway === 'yes' || tags.station === 'subway' || tags.station === 'light_rail';
  const category: BangkokMapPlace['category'] = isStation ? 'Metro stations' : 'Restaurants';
  const venueType = isStation
    ? 'Metro station'
    : tags.amenity === 'cafe' ? 'Café' : tags.amenity === 'fast_food' ? 'Fast food' : tags.amenity === 'food_court' ? 'Food court' : 'Restaurant';
  const website = tags.website || tags['contact:website'];
  const phone = tags.phone || tags['contact:phone'];
  const guideEntry = matchingGuideEntry(name);
  const imageUrl = imageFromTags(tags) || guideEntry?.imageUrl;
  const description = tags.description || (tags.cuisine ? `${venueType} · ${tags.cuisine.replaceAll(';', ', ')}` : venueType);
  return {
    id: `osm-${isStation ? 'station' : 'food'}-${element.type}-${element.id}`,
    name,
    position: position as [number, number],
    category,
    coordinatesSource: 'osm',
    ...(guideEntry ? { guideEntryId: guideEntry.id, guideCategory: guideEntry.category } : {}),
    description: guideEntry?.detail || description,
    ...(address ? { address } : {}),
    addressIsExact,
    ...(tags.opening_hours ? { openingHours: tags.opening_hours } : {}),
    ...(tags.cuisine ? { cuisine: tags.cuisine.replaceAll(';', ', ') } : {}),
    ...(tags.operator ? { operator: tags.operator } : {}),
    ...(phone ? { phone } : {}),
    ...(tags.stars ? { stars: tags.stars } : {}),
    ...(website ? { website } : {}),
    ...(imageUrl ? { imageUrl, imageAlt: guideEntry?.imageAlt || `Photo of ${name}` } : {}),
    ...(guideEntry?.imageCredit ? { imageCredit: guideEntry.imageCredit } : {}),
  };
}

function deduplicate(places: BangkokMapPlace[]): BangkokMapPlace[] {
  const seen = new Set<string>();
  return places.filter((place) => {
    const key = `${place.name.trim().toLocaleLowerCase()}|${place.position[0].toFixed(4)}|${place.position[1].toFixed(4)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchBangkokMapPlaces(options: {
  force?: boolean;
  requireFoodAddressPrecision?: boolean;
  signal?: AbortSignal;
} = {}): Promise<BangkokMapPlace[]> {
  if (!options.force) {
    const cached = cachedPlaces(options.requireFoodAddressPrecision);
    if (cached) return cached;
  }

  const query = `[out:json][timeout:10];(
    node["tourism"~"^(hotel|guest_house|hostel|motel|resort)$"](${BANGKOK_BBOX});
    way["tourism"~"^(hotel|guest_house|hostel|motel|resort)$"](${BANGKOK_BBOX});
    relation["tourism"~"^(hotel|guest_house|hostel|motel|resort)$"](${BANGKOK_BBOX});
    node["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](${BANGKOK_BBOX});
    way["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](${BANGKOK_BBOX});
    relation["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](${BANGKOK_BBOX});
    node["railway"="station"]["station"~"^(subway|light_rail)$"](${BANGKOK_BBOX});
    way["railway"="station"]["station"~"^(subway|light_rail)$"](${BANGKOK_BBOX});
    node["subway"="yes"](${BANGKOK_BBOX});
    way["subway"="yes"](${BANGKOK_BBOX});
  );out center tags;`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener('abort', abortFromCaller, { once: true });

  try {
    let response: Response;
    try {
      response = await fetch(OVERPASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({ data: query }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new OverpassHotelsError('OpenStreetMap listings took too long to load. The base map is still available.');
      }
      throw new OverpassHotelsError('Could not reach the OpenStreetMap listings service. The base map is still available.');
    }

    if (response.status === 429) {
      throw new OverpassHotelsError('OpenStreetMap is busy. The map remains available.', 429);
    }
    if (!response.ok) {
      throw new OverpassHotelsError(
        response.status >= 500
        ? 'The OpenStreetMap listings service is temporarily unavailable. The map remains usable.'
          : `OpenStreetMap could not complete the request (HTTP ${response.status}). Please try again.`,
        response.status,
      );
    }

    let data: OverpassResponse;
    try {
      data = await response.json() as OverpassResponse;
    } catch {
      throw new OverpassHotelsError('OpenStreetMap returned an unreadable response. Please retry.');
    }
    const places = deduplicate((data.elements ?? [])
      .map((element) => element.tags?.tourism ? hotelPlace(element) : localPlace(element))
      .filter((place): place is BangkokMapPlace => place !== null && isPointInBangkok(place.position)));
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), places } satisfies CacheRecord));
    } catch {
      // Storage can be unavailable in private browsing; live results remain usable.
    }
    return places;
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }
}

export async function fetchBangkokHotels(options: { force?: boolean; signal?: AbortSignal } = {}) {
  const places = await fetchBangkokMapPlaces(options);
  return places.filter((place) => place.category === 'Hotels');
}
