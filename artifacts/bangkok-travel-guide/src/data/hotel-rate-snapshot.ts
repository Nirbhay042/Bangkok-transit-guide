import snapshotData from './agoda-hotel-snapshot.json';

export type HotelRateSnapshot = {
  id: string;
  name: string;
  rating: string;
  reviewCount: string;
  area: string;
  transit: string;
  currentPrice: string;
  originalPrice: string;
  discount: string;
  source: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  currency: string;
  priceNote: string;
  capturedAt: string;
  sourceFrames: string[];
  evidence: string[];
};

export const hotelRateSnapshots = snapshotData as HotelRateSnapshot[];

export function formatSnapshotPrice(value: string) {
  const match = value.trim().match(/^(?:rs\.?\s*|₹\s*)?(\d{1,3}(?:,\d{3})+|\d+)$/i);
  if (!match) return '';
  return `₹${new Intl.NumberFormat('en-IN').format(Number(match[1].replace(/,/g, '')))}`;
}

export function cleanSnapshotRating(value: string) {
  return value.replace(/\s*\([^)]*(?:review|rev)[^)]*\)\s*/gi, '').trim();
}
