import snapshotData from './agoda-hotel-snapshot.json';
import snapshotEnrichmentData from './hotel-snapshot-enrichment.json';
import publicPriceEstimateData from './hotel-public-price-estimates.json';
import hotelPriceBenchmarkData from './hotel-price-benchmarks.json';

export type PublicHotelPriceEstimate = {
  amountInr: number;
  sourceAmount: number;
  sourceCurrency: string;
  sourceName: string;
  sourceUrl: string;
  basis: string;
  checkedAt: string;
  fxRateToInr?: number;
  fxRateDate?: string;
  fxRateSourceUrl?: string;
};

export type HotelPriceBenchmark = {
  amountInr: number;
  sourceName: string;
  basis: string;
  capturedAt: string;
};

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
  publicPriceEstimate?: PublicHotelPriceEstimate;
  priceBenchmark?: HotelPriceBenchmark;
};

const snapshotEnrichment = snapshotEnrichmentData as Record<string, Partial<HotelRateSnapshot>>;
const publicPriceEstimates = publicPriceEstimateData as Record<string, PublicHotelPriceEstimate>;
const hotelPriceBenchmarks = hotelPriceBenchmarkData as Record<string, HotelPriceBenchmark>;

export const hotelRateSnapshots: HotelRateSnapshot[] = (snapshotData as HotelRateSnapshot[]).map((snapshot) => ({
  ...snapshot,
  ...snapshotEnrichment[snapshot.id],
  ...(publicPriceEstimates[snapshot.id] ? { publicPriceEstimate: publicPriceEstimates[snapshot.id] } : {}),
  ...(hotelPriceBenchmarks[snapshot.id] ? { priceBenchmark: hotelPriceBenchmarks[snapshot.id] } : {}),
}));

export function formatSnapshotPrice(value: string) {
  const match = value.trim().match(/^(?:rs\.?\s*|₹\s*)?(\d{1,3}(?:,\d{3})+|\d+)$/i);
  if (!match) return '';
  return `₹${new Intl.NumberFormat('en-IN').format(Number(match[1].replace(/,/g, '')))}`;
}

export function cleanSnapshotRating(value: string) {
  return value.replace(/\s*\([^)]*(?:review|rev)[^)]*\)\s*/gi, '').trim();
}
