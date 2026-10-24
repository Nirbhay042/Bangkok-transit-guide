const PENDING_SAVED_PLACE_KEY = 'bangkok-travel-guide:pending-saved-place-map-focus';
export const SAVED_PLACE_MAP_FOCUS_EVENT = 'bangkok-guide:saved-place-map-focus';

export type PendingSavedPlaceMapFocus = {
  id: string;
  name: string;
  address: string;
  category: string;
  searchQuery: string;
  position?: [number, number];
};

function isPosition(value: unknown): value is [number, number] {
  return Array.isArray(value)
    && value.length === 2
    && Number.isFinite(value[0])
    && Number.isFinite(value[1])
    && value[0] >= -90
    && value[0] <= 90
    && value[1] >= -180
    && value[1] <= 180;
}

function isValidFocus(value: unknown): value is PendingSavedPlaceMapFocus {
  if (!value || typeof value !== 'object') return false;
  const focus = value as Partial<PendingSavedPlaceMapFocus>;
  return typeof focus.id === 'string'
    && focus.id.trim().length > 0
    && typeof focus.name === 'string'
    && focus.name.trim().length > 0
    && typeof focus.address === 'string'
    && typeof focus.category === 'string'
    && typeof focus.searchQuery === 'string'
    && (focus.position === undefined || isPosition(focus.position));
}

export function queueSavedPlaceMapFocus(focus: PendingSavedPlaceMapFocus) {
  if (typeof window === 'undefined' || !isValidFocus(focus)) return false;
  try {
    window.sessionStorage.setItem(PENDING_SAVED_PLACE_KEY, JSON.stringify(focus));
    window.dispatchEvent(new Event(SAVED_PLACE_MAP_FOCUS_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function consumeSavedPlaceMapFocus(): PendingSavedPlaceMapFocus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_SAVED_PLACE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_SAVED_PLACE_KEY);
    const value: unknown = JSON.parse(raw);
    return isValidFocus(value) ? value : null;
  } catch {
    return null;
  }
}
