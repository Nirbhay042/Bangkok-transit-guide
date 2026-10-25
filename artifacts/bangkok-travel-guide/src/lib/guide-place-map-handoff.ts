export const GUIDE_PLACE_MAP_FOCUS_EVENT = 'bangkok-guide-place-map-focus';

const PENDING_GUIDE_PLACE_MAP_FOCUS_KEY = 'bangkok-travel-guide:pending-guide-place-map-focus';

export type PendingGuidePlaceMapFocus = {
  id: string;
  name: string;
  address: string;
  position?: [number, number];
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
};

function isValidPosition(value: unknown): value is [number, number] {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [latitude, longitude] = value;
  return Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= -90
    && latitude <= 90
    && longitude >= -180
    && longitude <= 180;
}

function isValidFocus(value: unknown): value is PendingGuidePlaceMapFocus {
  if (!value || typeof value !== 'object') return false;
  const focus = value as Partial<PendingGuidePlaceMapFocus>;
  return typeof focus.id === 'string'
    && focus.id.trim().length > 0
    && typeof focus.name === 'string'
    && focus.name.trim().length > 0
    && typeof focus.address === 'string'
    && (focus.position === undefined || isValidPosition(focus.position))
    && (focus.description === undefined || typeof focus.description === 'string')
    && (focus.imageUrl === undefined || typeof focus.imageUrl === 'string')
    && (focus.imageAlt === undefined || typeof focus.imageAlt === 'string');
}

export function queueGuidePlaceMapFocus(focus: PendingGuidePlaceMapFocus) {
  if (typeof window === 'undefined' || !isValidFocus(focus)) return false;
  try {
    window.sessionStorage.setItem(PENDING_GUIDE_PLACE_MAP_FOCUS_KEY, JSON.stringify(focus));
    window.dispatchEvent(new Event(GUIDE_PLACE_MAP_FOCUS_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function consumeGuidePlaceMapFocus(): PendingGuidePlaceMapFocus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_GUIDE_PLACE_MAP_FOCUS_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_GUIDE_PLACE_MAP_FOCUS_KEY);
    const value: unknown = JSON.parse(raw);
    return isValidFocus(value) ? value : null;
  } catch {
    return null;
  }
}
