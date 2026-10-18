const PENDING_HOTEL_KEY = 'bangkok-travel-guide:pending-hotel-map-destination';

export type PendingHotelDestination = {
  id: string;
  name: string;
  address: string;
  position: [number, number];
  imageUrl?: string;
  description?: string;
};

function validDestination(value: unknown): value is PendingHotelDestination {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PendingHotelDestination>;
  return typeof candidate.id === 'string'
    && candidate.id.length > 0
    && typeof candidate.name === 'string'
    && candidate.name.trim().length > 0
    && typeof candidate.address === 'string'
    && Array.isArray(candidate.position)
    && candidate.position.length === 2
    && Number.isFinite(candidate.position[0])
    && Number.isFinite(candidate.position[1])
    && candidate.position[0] >= -90
    && candidate.position[0] <= 90
    && candidate.position[1] >= -180
    && candidate.position[1] <= 180;
}

export function queueHotelDestination(destination: PendingHotelDestination) {
  if (typeof window === 'undefined' || !validDestination(destination)) return false;
  try {
    window.sessionStorage.setItem(PENDING_HOTEL_KEY, JSON.stringify(destination));
    return true;
  } catch {
    return false;
  }
}

export function consumeHotelDestination(): PendingHotelDestination | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_HOTEL_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_HOTEL_KEY);
    const value: unknown = JSON.parse(raw);
    return validDestination(value) ? value : null;
  } catch {
    return null;
  }
}
