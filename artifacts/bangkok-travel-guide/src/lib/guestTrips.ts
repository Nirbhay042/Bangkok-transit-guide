import type { TripDay } from '@workspace/api-client-react';

const GUEST_TRIPS_KEY = 'btg-guest-trips-v1';

export type GuestTrip = {
  id: string;
  title: string;
  days: TripDay[];
  updatedAt: string;
  shareToken: null;
  shareEditable: false;
};

function isGuestTrip(value: unknown): value is GuestTrip {
  if (!value || typeof value !== 'object') return false;
  const trip = value as Partial<GuestTrip>;
  return typeof trip.id === 'string'
    && trip.id.startsWith('guest-')
    && typeof trip.title === 'string'
    && Array.isArray(trip.days)
    && typeof trip.updatedAt === 'string'
    && trip.shareToken === null
    && trip.shareEditable === false;
}

export function readGuestTrips(): GuestTrip[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(GUEST_TRIPS_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter(isGuestTrip) : [];
  } catch {
    return [];
  }
}

function writeGuestTrips(trips: GuestTrip[]): boolean {
  try {
    window.localStorage.setItem(GUEST_TRIPS_KEY, JSON.stringify(trips));
    return true;
  } catch {
    return false;
  }
}

export function getGuestTrip(id: string): GuestTrip | null {
  return readGuestTrips().find((trip) => trip.id === id) ?? null;
}

export function createGuestTrip(title: string, days: TripDay[]): GuestTrip | null {
  const trip: GuestTrip = {
    id: `guest-${window.crypto.randomUUID()}`,
    title,
    days,
    updatedAt: new Date().toISOString(),
    shareToken: null,
    shareEditable: false,
  };
  return writeGuestTrips([trip, ...readGuestTrips()]) ? trip : null;
}

export function updateGuestTrip(id: string, changes: Pick<GuestTrip, 'title' | 'days'>): GuestTrip | null {
  const trips = readGuestTrips();
  const index = trips.findIndex((trip) => trip.id === id);
  if (index < 0) return null;
  const updated: GuestTrip = { ...trips[index]!, ...changes, updatedAt: new Date().toISOString() };
  trips[index] = updated;
  return writeGuestTrips(trips) ? updated : null;
}

export function deleteGuestTrip(id: string): boolean {
  return writeGuestTrips(readGuestTrips().filter((trip) => trip.id !== id));
}
