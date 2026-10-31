import type { RouteEdge } from './stitched-map-route';

export type OfficialFareLeg = {
  label: string;
  fare: number;
};

export type OfficialFareResult =
  | { status: 'available'; total: number; legs: OfficialFareLeg[] }
  | { status: 'unavailable'; lines: string[] };

type FareProduct = {
  key: string;
  label: string;
};

type FareSegment = FareProduct & {
  from: string;
  to: string;
  hops: number;
  lines: Set<string>;
};

const SRT_RED_STATIONS = [
  'Taling Chan',
  'Bang Bumru',
  'Bang Son',
  'Krung Thep Aphiwat',
  'Chatuchak',
  'Wat Samian Nari',
  'Bang Khen',
  'Thung Song Hong',
  'Lak Si',
  'Kan Kheha',
  'Don Mueang',
  'Lak Hok',
  'Rangsit',
] as const;

const SRT_RED_ADULT_FARES = [
  [12, 18, 29, 35, 38, 41, 42, 42, 42, 42, 42, 42, 42],
  [18, 12, 23, 29, 32, 35, 37, 39, 42, 42, 42, 42, 42],
  [29, 23, 12, 18, 22, 25, 26, 29, 33, 36, 39, 42, 42],
  [35, 29, 18, 12, 16, 19, 20, 23, 27, 30, 33, 42, 42],
  [38, 32, 22, 16, 12, 15, 17, 19, 23, 26, 29, 38, 42],
  [41, 35, 25, 19, 15, 12, 14, 16, 20, 23, 26, 35, 40],
  [42, 37, 26, 20, 17, 14, 12, 14, 19, 22, 25, 34, 38],
  [42, 39, 29, 23, 19, 16, 14, 12, 17, 20, 23, 32, 36],
  [42, 42, 33, 27, 23, 20, 19, 17, 12, 15, 18, 27, 32],
  [42, 42, 36, 30, 26, 23, 22, 20, 15, 12, 15, 24, 29],
  [42, 42, 39, 33, 29, 26, 25, 23, 18, 15, 12, 21, 26],
  [42, 42, 42, 42, 38, 35, 34, 32, 27, 24, 21, 12, 17],
  [42, 42, 42, 42, 42, 40, 38, 36, 32, 29, 26, 17, 12],
] as const;

const normalizeSrtStation = (name: string) => {
  const normalized = name.trim().toLocaleLowerCase();
  if (normalized === 'bang sue' || normalized === 'bang sue junction') return 'Krung Thep Aphiwat';
  if (normalized === 'bang bamru' || normalized === 'bang bumru') return 'Bang Bumru';
  return SRT_RED_STATIONS.find((station) => station.toLocaleLowerCase() === normalized) ?? null;
};

function getFareProduct(line: string): FareProduct {
  if (line === 'Sukhumvit Line' || line === 'Silom Line') {
    return { key: 'bts', label: 'BTS Sukhumvit / Silom Lines' };
  }
  if (line === 'MRT Blue Line' || line === 'MRT Purple Line') {
    return { key: 'mrt-blue-purple', label: 'MRT Blue / Purple Lines' };
  }
  if (line === 'SRT Light Red Line' || line === 'SRT Dark Red Line') {
    return { key: 'srt-red', label: 'SRT Red Lines' };
  }
  if (line === 'APM Gold Line') return { key: 'gold', label: 'Gold Line' };
  return { key: `unverified:${line}`, label: line };
}

function getFare(segment: FareSegment): number | null {
  if (segment.key === 'bts') {
    // Count station-to-station hops from zero; do not add the origin station.
    const fare = calculateBTSFare(segment.hops);
    const usesBothBtsLines = segment.lines.has('Sukhumvit Line') && segment.lines.has('Silom Line');
    return usesBothBtsLines && fare === 62 ? 68 : fare;
  }

  if (segment.key === 'mrt-blue-purple') {
    const usesBothMrtLines =
      segment.lines.has('MRT Blue Line') && segment.lines.has('MRT Purple Line');
    return calculateMRTFare(segment.hops, usesBothMrtLines);
  }

  if (segment.key === 'srt-red') {
    const from = normalizeSrtStation(segment.from);
    const to = normalizeSrtStation(segment.to);
    if (!from || !to) return null;
    const fromIndex = SRT_RED_STATIONS.indexOf(from as (typeof SRT_RED_STATIONS)[number]);
    const toIndex = SRT_RED_STATIONS.indexOf(to as (typeof SRT_RED_STATIONS)[number]);
    return SRT_RED_ADULT_FARES[fromIndex]?.[toIndex] ?? null;
  }

  if (segment.key === 'gold') return segment.hops > 0 ? 15 : null;
  return null;
}

/** Fare formula supplied for BTS Sukhumvit and Silom Line hops counted from zero. */
export function calculateBTSFare(stationCount: number): number {
  if (stationCount <= 1) return 17;
  if (stationCount === 2) return 25;
  if (stationCount === 3) return 28;
  if (stationCount === 4) return 32;
  if (stationCount === 5) return 35;
  if (stationCount === 6) return 40;
  if (stationCount === 7) return 43;
  if (stationCount >= 8 && stationCount <= 12) return 47;
  return 62;
}

/** Fare formula supplied for MRT Blue/Purple hops, with a higher cross-line cap. */
export function calculateMRTFare(stationCount: number, isCrossLineTransfer = false): number {
  if (stationCount <= 1) return 17;

  const fare = 17 + Math.floor((stationCount - 1) * 2.45);
  return Math.min(fare, isCrossLineTransfer ? 71 : 45);
}

/**
 * Uses user-supplied fare formulas and published adult one-way fares:
 * - BTS Sukhumvit and Silom Lines: station-count formula supplied by the user.
 * - MRT Blue and Purple Lines: station-count formula supplied by the user.
 * - SRT Red Lines: SRTET adult fare table dated 29 October 2026.
 * - Gold Line: BTS official profile, flat fare.
 * Other operators are deliberately unavailable until an official adult fare
 * source is added; fares are never inferred from distance or station count.
 */
export function calculateOfficialAdultFare(route: RouteEdge[] | null): OfficialFareResult | null {
  if (!route?.length) return null;

  const segments: FareSegment[] = [];
  for (const edge of route) {
    if (edge.line === 'transfer') continue;
    const product = getFareProduct(edge.line);
    const current = segments[segments.length - 1];
    if (current?.key === product.key) {
      current.to = edge.to;
      current.hops += 1;
      current.lines.add(edge.line);
    } else {
      segments.push({
        ...product,
        from: edge.from,
        to: edge.to,
        hops: 1,
        lines: new Set([edge.line]),
      });
    }
  }

  const priced: OfficialFareLeg[] = [];
  const unavailable = new Set<string>();
  for (const segment of segments) {
    const fare = getFare(segment);
    if (fare === null) unavailable.add(segment.label);
    else priced.push({ label: segment.label, fare });
  }

  if (unavailable.size) return { status: 'unavailable', lines: [...unavailable] };
  return {
    status: 'available',
    total: priced.reduce((sum, leg) => sum + leg.fare, 0),
    legs: priced,
  };
}
