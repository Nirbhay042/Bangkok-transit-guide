import { isPointInBangkok, type BangkokMapPlace } from '../data/bangkok-map';

const CACHE_KEY = 'bangkok-field-guide:osm-hotels:bangkok-city:v2';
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
type CacheRecord = { savedAt: number; places: BangkokMapPlace[] };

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
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as CacheRecord;
    const age = Date.now() - record.savedAt;
    if (!Number.isFinite(record.savedAt) || age < 0 || age > STALE_CACHE_TTL_MS || !Array.isArray(record.places)) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export function getCachedBangkokHotels(): { places: BangkokMapPlace[]; stale: boolean } | null {
  const record = cachedRecord();
  if (!record) return null;
  return { places: record.places, stale: Date.now() - record.savedAt > CACHE_TTL_MS };
}

function cachedPlaces(): BangkokMapPlace[] | null {
  const cached = getCachedBangkokHotels();
  return cached && !cached.stale ? cached.places : null;
}

function hotelPlace(element: OverpassElement): BangkokMapPlace | null {
  const tags = element.tags ?? {};
  const name = [tags['name:en'], tags.int_name, tags.name]
    .map((value) => value?.trim())
    .find((value) => value && /\p{Script=Latin}/u.test(value) && !/\p{L}/u.test(value.replace(/\p{Script=Latin}/gu, '')));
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

  return {
    id: `osm-hotel-${element.type}-${element.id}`,
    name,
    position: position as [number, number],
    category: 'Hotels',
    coordinatesSource: 'osm',
    ...(tags.description ? { description: tags.description } : {}),
    ...(tags.stars ? { stars: tags.stars } : {}),
    ...(tags.image ? { imageUrl: tags.image, imageAlt: `Hotel exterior: ${name}` } : {}),
    ...(tags.opening_hours ? { openingHours: tags.opening_hours } : {}),
    ...(tags.phone || tags['contact:phone'] ? { phone: tags.phone || tags['contact:phone'] } : {}),
    ...(address ? { address } : {}),
    ...((tags.website || tags['contact:website']) ? { website: tags.website || tags['contact:website'] } : {}),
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

export async function fetchBangkokHotels(options: { force?: boolean; signal?: AbortSignal } = {}): Promise<BangkokMapPlace[]> {
  if (!options.force) {
    const cached = cachedPlaces();
    if (cached) return cached;
  }

  const query = `[out:json][timeout:10];(node["tourism"="hotel"](${BANGKOK_BBOX});way["tourism"="hotel"](${BANGKOK_BBOX});relation["tourism"="hotel"](${BANGKOK_BBOX}););out center tags;`;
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
        throw new OverpassHotelsError('Hotel locations from OpenStreetMap took too long to load. The map is still available; try again shortly.');
      }
      throw new OverpassHotelsError('Could not reach the OpenStreetMap hotel service. The base map is still available; check your connection or retry.');
    }

    if (response.status === 429) {
      throw new OverpassHotelsError('OpenStreetMap is busy. Hotel markers can be retried in a moment; the map remains available.', 429);
    }
    if (!response.ok) {
      throw new OverpassHotelsError(
        response.status >= 500
      ? 'The OpenStreetMap hotel service is temporarily unavailable. The map remains usable.'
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
      .map(hotelPlace)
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
