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
  if (line === 'SRT Dark Red Line') return { key: 'dark red', label: 'SRT Dark Red Line' };
  if (line === 'SRT Light Red Line') return { key: 'light red', label: 'SRT Light Red Line' };
  if (line === 'BRT Bangkok') return { key: 'brt', label: 'BRT Bangkok' };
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

  return calculateTransitFare(segment.key, segment.hops);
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

/** User-supplied fare formulas for Pink, Yellow, Gold, ARL, SRT Red, and BRT. */
export function calculateTransitFare(lineName: string, n: number): number | null {
  switch (lineName.trim().toLowerCase()) {
    case 'pink':
    case 'yellow':
      if (n <= 1) return 15;
      return Math.min(15 + (n - 1) * 2, 45);

    case 'gold':
      return 16;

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
 * Uses user-supplied fare formulas:
 * - BTS Sukhumvit and Silom Lines: station-count formula supplied by the user.
 * - MRT Blue and Purple Lines: station-count formula supplied by the user.
 * - Pink, Yellow, Gold, ARL, SRT Red, and BRT: formulas supplied by the user.
 * Other lines remain unavailable until a fare rule is supplied; fares are
 * never inferred from distance or station count.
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
