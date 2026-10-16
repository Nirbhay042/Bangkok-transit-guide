import { isPointInBangkok } from '../data/bangkok-map';

const RATE_KEY = 'bangkok-field-guide:nominatim:last-request:v1';
const MIN_REQUEST_INTERVAL_MS = 1_100;
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export type BangkokGeocodeResult = {
  position: [number, number];
  label: string;
};

type NominatimResult = { lat?: string; lon?: string; display_name?: string };

let lastRequestAt = 0;
const cachedResults = new Map<string, BangkokGeocodeResult>();

export class BangkokGeocodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BangkokGeocodeError';
  }
}

function parseCoordinates(input: string): [number, number] | null {
  const match = input.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;

  const point: [number, number] = [Number(match[1]), Number(match[2])];
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    throw new BangkokGeocodeError('Enter coordinates as latitude, longitude.');
  }
  if (!isPointInBangkok(point)) {
    throw new BangkokGeocodeError('That point is outside Bangkok. Use a Bangkok address or choose a point on the map.');
  }
  return point;
}

async function respectRateLimit(signal?: AbortSignal) {
  let persistedLastRequest = 0;
  try {
    persistedLastRequest = Number(localStorage.getItem(RATE_KEY) || 0);
  } catch {
    // The in-memory timer still limits requests in this tab.
  }
  const previousRequest = Math.max(lastRequestAt, persistedLastRequest);
  const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - previousRequest));

  if (waitMs > 0) {
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        window.clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
        reject(new DOMException('Address search was cancelled.', 'AbortError'));
      };
      const timeout = window.setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, waitMs);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    });
  }

  if (signal?.aborted) throw new DOMException('Address search was cancelled.', 'AbortError');
  lastRequestAt = Date.now();
  try {
    localStorage.setItem(RATE_KEY, String(lastRequestAt));
  } catch {
    // The in-memory timer still limits requests in this tab.
  }
}

export async function findBangkokAddress(
  input: string,
  options: { signal?: AbortSignal } = {},
): Promise<BangkokGeocodeResult> {
  const query = input.trim().replace(/\s+/g, ' ');
  if (query.length < 3) {
    throw new BangkokGeocodeError('Enter a Bangkok place name, address, or latitude, longitude.');
  }

  const coordinates = parseCoordinates(query);
  if (coordinates) {
    return { position: coordinates, label: `${coordinates[0].toFixed(5)}, ${coordinates[1].toFixed(5)}` };
  }

  const cacheKey = query.toLocaleLowerCase();
  const cached = cachedResults.get(cacheKey);
  if (cached) return cached;

  await respectRateLimit(options.signal);
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '1',
    q: query,
    countrycodes: 'th',
    viewbox: '100.32,14.02,100.95,13.49',
    bounded: '1',
  });

  let response: Response;
  try {
    response = await fetch(`${NOMINATIM_URL}?${params}`, {
      headers: { Accept: 'application/json' },
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new BangkokGeocodeError('OpenStreetMap address search is unavailable. Try again or choose a point on the map.');
  }

  if (response.status === 429) {
    throw new BangkokGeocodeError('Address search is busy. Wait a moment, then try again.');
  }
  if (!response.ok) {
    throw new BangkokGeocodeError('OpenStreetMap could not find that address right now. Try again or choose a point on the map.');
  }

  let results: NominatimResult[];
  try {
    const body = await response.json() as unknown;
    results = Array.isArray(body) ? body as NominatimResult[] : [];
  } catch {
    throw new BangkokGeocodeError('OpenStreetMap returned an unreadable address result. Please try again.');
  }

  const first = results[0];
  const latitude = Number(first?.lat);
  const longitude = Number(first?.lon);
  if (!first || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new BangkokGeocodeError('No matching address was found inside Bangkok. Try a clearer address or choose a point on the map.');
  }

  const position: [number, number] = [latitude, longitude];
  if (!isPointInBangkok(position)) {
    throw new BangkokGeocodeError('That address is outside Bangkok. Choose a Bangkok address or a point on the map.');
  }

  const result = { position, label: first.display_name || query };
  cachedResults.set(cacheKey, result);
  return result;
}
