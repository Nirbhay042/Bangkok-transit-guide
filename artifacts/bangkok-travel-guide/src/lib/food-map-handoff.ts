const PENDING_FOOD_MAP_FOCUS_KEY = 'bangkok-travel-guide:pending-food-map-focus';
export const FOOD_MAP_FOCUS_EVENT = 'bangkok-food-map-focus';

export type PendingFoodMapFocus = {
  id: string;
  name: string;
  address: string;
  searchQuery: string;
  fallbackQuery?: string;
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

function isValidFocus(value: unknown): value is PendingFoodMapFocus {
  if (!value || typeof value !== 'object') return false;
  const focus = value as Partial<PendingFoodMapFocus>;
  return typeof focus.id === 'string'
    && focus.id.trim().length > 0
    && typeof focus.name === 'string'
    && focus.name.trim().length > 0
    && typeof focus.address === 'string'
    && typeof focus.searchQuery === 'string'
    && focus.searchQuery.trim().length >= 3
    && (focus.fallbackQuery === undefined || (typeof focus.fallbackQuery === 'string' && focus.fallbackQuery.trim().length >= 3))
    && (focus.position === undefined || isValidPosition(focus.position))
    && (focus.description === undefined || typeof focus.description === 'string')
    && (focus.imageUrl === undefined || typeof focus.imageUrl === 'string')
    && (focus.imageAlt === undefined || typeof focus.imageAlt === 'string');
}

export function queueFoodMapFocus(focus: PendingFoodMapFocus) {
  if (typeof window === 'undefined' || !isValidFocus(focus)) return false;
  try {
    window.sessionStorage.setItem(PENDING_FOOD_MAP_FOCUS_KEY, JSON.stringify(focus));
    window.dispatchEvent(new Event(FOOD_MAP_FOCUS_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function consumeFoodMapFocus(): PendingFoodMapFocus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_FOOD_MAP_FOCUS_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_FOOD_MAP_FOCUS_KEY);
    const value: unknown = JSON.parse(raw);
    return isValidFocus(value) ? value : null;
  } catch {
    return null;
  }
}
