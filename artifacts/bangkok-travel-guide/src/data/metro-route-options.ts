import type { PlannedRouteSegment } from '../lib/stitched-map-route';

export type ProvidedRouteOption = {
  id: 'primary' | 'alternate';
  label: 'Primary route' | 'Alternate route';
  fareTHB: number;
  segments: PlannedRouteSegment[];
};

export type ProvidedRouteOptions = {
  primary: ProvidedRouteOption;
  alternate: ProvidedRouteOption;
};

type RoutePairData = {
  from: string;
  to: string;
  options: ProvidedRouteOptions;
};

// Route 1 from the supplied Bangkok_Sample_New_Format workbook.
const PROVIDED_ROUTE_PAIRS: RoutePairData[] = [
  {
    from: 'Yaek Pak Kret',
    to: 'Sutthisan',
    options: {
      primary: {
        id: 'primary',
        label: 'Primary route',
        fareTHB: 59,
        segments: [
          { line: 'MRT Pink Line', from: 'Yaek Pak Kret', to: 'Nonthaburi Civic Center' },
          { line: 'MRT Purple Line', from: 'Nonthaburi Civic Center', to: 'Tao Poon' },
          { line: 'MRT Blue Line', from: 'Tao Poon', to: 'Sutthisan' },
        ],
      },
      alternate: {
        id: 'alternate',
        label: 'Alternate route',
        fareTHB: 62,
        segments: [
          { line: 'MRT Pink Line', from: 'Yaek Pak Kret', to: 'Wat Phra Sri Mahathat' },
          { line: 'Sukhumvit Line', from: 'Wat Phra Sri Mahathat', to: 'Ha Yaek Lat Phrao' },
          { line: 'MRT Blue Line', from: 'Ha Yaek Lat Phrao', to: 'Sutthisan' },
        ],
      },
    },
  },
];

function reverseOption(option: ProvidedRouteOption): ProvidedRouteOption {
  return {
    ...option,
    segments: [...option.segments].reverse().map((segment) => ({
      ...segment,
      from: segment.to,
      to: segment.from,
    })),
  };
}

/** Returns spreadsheet-provided options for a matching pair, including the reverse direction. */
export function getProvidedRouteOptions(from: string, to: string): ProvidedRouteOptions | null {
  const normalizedFrom = from.trim().toLocaleLowerCase();
  const normalizedTo = to.trim().toLocaleLowerCase();
  const pair = PROVIDED_ROUTE_PAIRS.find((item) => (
    item.from.toLocaleLowerCase() === normalizedFrom
    && item.to.toLocaleLowerCase() === normalizedTo
  ));
  if (pair) return pair.options;

  const reversePair = PROVIDED_ROUTE_PAIRS.find((item) => (
    item.from.toLocaleLowerCase() === normalizedTo
    && item.to.toLocaleLowerCase() === normalizedFrom
  ));
  if (!reversePair) return null;

  return {
    primary: reverseOption(reversePair.options.primary),
    alternate: reverseOption(reversePair.options.alternate),
  };
}
