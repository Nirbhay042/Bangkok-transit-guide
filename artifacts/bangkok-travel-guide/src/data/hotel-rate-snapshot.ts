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

export const HOTEL_PRICE_FX = {
  checkedAt: '2026-11-10 06:17 UTC',
  sourceName: 'XE mid-market',
  ratesToThb: {
    INR: 0.356294,
    USD: 33.3527,
    CAD: 23.6287,
    AUD: 23.1009,
    THB: 1,
  },
} as const;

const snapshotEnrichment = snapshotEnrichmentData as Record<string, Partial<HotelRateSnapshot>>;
const publicPriceEstimates = publicPriceEstimateData as Record<string, PublicHotelPriceEstimate>;
const hotelPriceBenchmarks = hotelPriceBenchmarkData as Record<string, HotelPriceBenchmark>;

export const hotelRateSnapshots: HotelRateSnapshot[] = (snapshotData as HotelRateSnapshot[]).map((snapshot) => ({
  ...snapshot,
  ...snapshotEnrichment[snapshot.id],
  ...(publicPriceEstimates[snapshot.id] ? { publicPriceEstimate: publicPriceEstimates[snapshot.id] } : {}),
  ...(hotelPriceBenchmarks[snapshot.id] ? { priceBenchmark: hotelPriceBenchmarks[snapshot.id] } : {}),
}));

export function parseHotelPrice(value: string) {
  const match = value.trim().match(/^(?:rs\.?\s*|₹\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)$/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

export function getHotelPriceFxRateToThb(currency: string) {
  return HOTEL_PRICE_FX.ratesToThb[currency.trim().toUpperCase() as keyof typeof HOTEL_PRICE_FX.ratesToThb] ?? null;
}

export function convertHotelPriceToThb(amount: number, currency: string) {
  const rate = getHotelPriceFxRateToThb(currency);
  return rate !== null && Number.isFinite(amount) ? Math.round(amount * rate) : null;
}

export function formatHotelPriceInThb(amount: number, currency: string) {
  const thbAmount = convertHotelPriceToThb(amount, currency);
  return thbAmount === null ? '' : `฿${new Intl.NumberFormat('en-US').format(thbAmount)}`;
}

export function formatSnapshotPrice(value: string, currency = 'INR') {
  const amount = parseHotelPrice(value);
  return amount === null ? '' : formatHotelPriceInThb(amount, currency);
}

export function getSnapshotPriceInThb(value: string, currency = 'INR') {
  const amount = parseHotelPrice(value);
  return amount === null ? null : convertHotelPriceToThb(amount, currency);
}

export function formatHotelSourceAmount(amount: number, currency: string) {
  const locale = currency.trim().toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
  return `${currency.trim().toUpperCase()} ${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(amount)}`;
}

export function hotelPriceFxUrl(currency: string) {
  return `https://www.xe.com/currencyconverter/convert/?Amount=1&From=${encodeURIComponent(currency.trim().toUpperCase())}&To=THB`;
}

export function cleanSnapshotRating(value: string) {
  return value.replace(/\s*\([^)]*(?:review|rev)[^)]*\)\s*/gi, '').trim();
}
