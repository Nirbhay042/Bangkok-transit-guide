import type { RouteEdge } from './stitched-map-route';
import { findVerifiedMetroFare } from '../data/metro-verified-fares.ts';

export type FareAccuracy = 'verified' | 'estimated';
export type OfficialFareLeg = {
  label: string;
  fare: number;
  accuracy: FareAccuracy;
};

export type OfficialFareResult =
  | { status: 'available'; total: number; accuracy: FareAccuracy; legs: OfficialFareLeg[] }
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
  hopsByLine: Map<string, number>;
  lineParts: Array<{ line: string; from: string; to: string; hops: number }>;
};

function canonicalizeFareStationName(name: string): string {
  if (name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === 'bang bamru') {
    return 'Bang Bumru';
  }
  return name;
}

function getFareProduct(line: string): FareProduct {
  if (line === 'Sukhumvit Line' || line === 'Silom Line') {
    return { key: 'bts', label: 'BTS Sukhumvit / Silom Lines' };
  }
  if (line === 'MRT Blue Line' || line === 'MRT Purple Line') {
    return { key: 'mrt-blue-purple', label: 'MRT Blue / Purple Lines' };
  }
  if (line === 'MRT Pink Line') return { key: 'pink', label: 'MRT Pink Line' };
  if (line === 'MRT Yellow Line') return { key: 'yellow', label: 'MRT Yellow Line' };
  if (line === 'APM Gold Line') return { key: 'gold', label: 'Gold Line' };
  if (line === 'Airport City Line') return { key: 'arl', label: 'Airport Rail Link' };
  if (line === 'SRT Dark Red Line' || line === 'SRT Light Red Line') {
    return { key: 'srt-red', label: 'SRT Red Lines' };
  }
  if (line === 'BRT Bangkok') return { key: 'brt', label: 'BRT Bangkok' };
  return { key: `unverified:${line}`, label: line };
}

function getFareMatrixId(segment: FareSegment): 'blue' | 'purple' | 'pink' | 'yellow' | 'bts' | 'srt' | null {
  if (segment.key === 'bts') return 'bts';
  if (segment.key === 'mrt-blue-purple') {
    if (segment.lines.size !== 1) return null;
    return segment.lines.has('MRT Blue Line') ? 'blue' : 'purple';
  }
  if (segment.key === 'pink') return 'pink';
  if (segment.key === 'yellow') return 'yellow';
  if (segment.key === 'srt-red') return 'srt';
  return null;
}

function getFare(segment: FareSegment): { fare: number; accuracy: FareAccuracy } | null {
  const matrixId = getFareMatrixId(segment);
  if (matrixId) {
    const verifiedFare = findVerifiedMetroFare(
      matrixId,
      canonicalizeFareStationName(segment.from),
      canonicalizeFareStationName(segment.to),
    );
    if (verifiedFare !== null) return { fare: verifiedFare, accuracy: 'verified' };
  }

  // The operator's published Airport Rail Link rule gives the exact fare
  // steps: ฿15 base, +฿5 per additional station, capped at ฿45.
  if (segment.key === 'arl') {
    const fare = calculateTransitFare('arl', segment.hops);
    return fare === null ? null : { fare, accuracy: 'verified' };
  }

  if (segment.key === 'gold') {
    const fare = calculateTransitFare('gold', segment.hops);
    return fare === null ? null : { fare, accuracy: 'verified' };
  }

  if (segment.key === 'mrt-blue-purple' && segment.lines.size > 1) {
    const lineFares = segment.lineParts.map((part) => {
      const fareMatrix = part.line === 'MRT Blue Line' ? 'blue' : 'purple';
      return findVerifiedMetroFare(
        fareMatrix,
        canonicalizeFareStationName(part.from),
        canonicalizeFareStationName(part.to),
      );
    });
    if (lineFares.every((fare): fare is number => fare !== null)) {
      // BEM's 9 Aug 2026 BL22 → PP11 result is ฿58; the component fares are
      // ฿44 + ฿28, matching a ฿14 one-entry-fee transfer discount.
      return {
        fare: Math.min(71, Math.max(0, lineFares.reduce((sum, fare) => sum + fare, 0) - 14)),
        accuracy: 'estimated',
      };
    }
  }

  if (segment.key === 'bts') {
    const fare = calculateBTSFare(segment.hops);
    const usesBothBtsLines = segment.lines.has('Sukhumvit Line') && segment.lines.has('Silom Line');
    return {
      fare: usesBothBtsLines && fare === 62 ? 68 : fare,
      accuracy: 'estimated',
    };
  }

  if (segment.key === 'mrt-blue-purple') {
    const usesBothMrtLines =
      segment.lines.has('MRT Blue Line') && segment.lines.has('MRT Purple Line');
    return { fare: calculateMRTFare(segment.hops, usesBothMrtLines), accuracy: 'estimated' };
  }

  if (segment.key === 'srt-red') {
    let total = 0;
    for (const [line, hops] of segment.hopsByLine) {
      const formula = line === 'SRT Dark Red Line' ? 'dark red' : 'light red';
      const fare = calculateTransitFare(formula, hops);
      if (fare === null) return null;
      total += fare;
    }
    return { fare: total, accuracy: 'estimated' };
  }

  const fare = calculateTransitFare(segment.key, segment.hops);
  return fare === null ? null : { fare, accuracy: 'estimated' };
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

/** User-supplied fallback formulas for Pink, Yellow, ARL, SRT Red, and BRT. */
export function calculateTransitFare(lineName: string, n: number): number | null {
  switch (lineName.trim().toLowerCase()) {
    case 'pink':
    case 'yellow':
      if (n <= 1) return 15;
      return Math.min(15 + (n - 1) * 2, 45);

    case 'gold':
      return 15;

    case 'arl':
    case 'airport link':
      if (n <= 1) return 15;
      return Math.min(15 + (n - 1) * 5, 45);

    case 'dark red':
      if (n <= 1) return 12;
      return Math.min(12 + (n - 1) * 3, 42);

    case 'light red':
      if (n <= 1) return 12;
      return Math.min(12 + (n - 1) * 4, 35);

    case 'brt':
      if (n <= 3) return 15;
      return Math.min(15 + (n - 3) * 2, 30);

    default:
      return null;
  }
}

/**
 * Uses a published adult station-pair fare where one is available, then falls
 * back to the existing line formula and marks that leg as an estimate.
 */
export function calculateMetroAdultFare(route: RouteEdge[] | null): OfficialFareResult | null {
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
      current.hopsByLine.set(edge.line, (current.hopsByLine.get(edge.line) ?? 0) + 1);
      const currentLinePart = current.lineParts[current.lineParts.length - 1]!;
      if (currentLinePart.line === edge.line) {
        currentLinePart.to = edge.to;
        currentLinePart.hops += 1;
      } else {
        current.lineParts.push({ line: edge.line, from: edge.from, to: edge.to, hops: 1 });
      }
    } else {
      segments.push({
        ...product,
        from: edge.from,
        to: edge.to,
        hops: 1,
        lines: new Set([edge.line]),
        hopsByLine: new Map([[edge.line, 1]]),
        lineParts: [{ line: edge.line, from: edge.from, to: edge.to, hops: 1 }],
      });
    }
  }

  const priced: OfficialFareLeg[] = [];
  const unavailable = new Set<string>();
  for (const segment of segments) {
    const quote = getFare(segment);
    if (quote === null) unavailable.add(segment.label);
    else priced.push({ label: segment.label, ...quote });
  }

  if (unavailable.size) return { status: 'unavailable', lines: [...unavailable] };
  return {
    status: 'available',
    total: priced.reduce((sum, leg) => sum + leg.fare, 0),
    accuracy: priced.some((leg) => leg.accuracy === 'estimated') ? 'estimated' : 'verified',
    legs: priced,
  };
}
