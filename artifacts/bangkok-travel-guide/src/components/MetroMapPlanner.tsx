import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  getGetMetroLinesQueryKey,
  useGetMetroLines,
  type GetMetroLinesQueryResult,
} from '@workspace/api-client-react';
import transitNetworkMapSvg from '../assets/bangkok-transit-routes.svg?raw';
import { useLanguage, getStaticTranslation } from '../i18n/LanguageProvider';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import './MetroMapPlanner.css';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const DEFAULT_ZOOM = 1;

type RouteKey =
  | 'bts-sukhumvit'
  | 'bts-silom'
  | 'arl'
  | 'mrt-purple'
  | 'mrt-blue'
  | 'bts-gold'
  | 'srt-dark-red'
  | 'srt-light-red'
  | 'mrt-yellow'
  | 'mrt-pink';

type PlannerLine = {
  key: RouteKey;
  name: string;
  stations: string[];
};

type StationOption = {
  name: string;
  lines: RouteKey[];
};

const METRO_LINES_CACHE_KEY = 'bangkok-guide.metro-lines.v1';

function readCachedMetroLines(): GetMetroLinesQueryResult | undefined {
  try {
    const value = localStorage.getItem(METRO_LINES_CACHE_KEY);
    if (!value) return undefined;
    const cached = JSON.parse(value) as GetMetroLinesQueryResult;
    if (!Array.isArray(cached.lines) || !Array.isArray(cached.warnings)) return undefined;
    return cached;
  } catch {
    return undefined;
  }
}

const ROUTE_NAMES: Record<RouteKey, string> = {
  'bts-sukhumvit': 'BTS Sukhumvit Line',
  'bts-silom': 'BTS Silom Line',
  arl: 'Airport Rail Link',
  'mrt-purple': 'MRT Purple Line',
  'mrt-blue': 'MRT Blue Line',
  'bts-gold': 'BTS Gold Line',
  'srt-dark-red': 'SRT Dark Red Line',
  'srt-light-red': 'SRT Light Red Line',
  'mrt-yellow': 'MRT Yellow Line',
  'mrt-pink': 'MRT Pink Line',
};

const ROUTE_STROKE_COLORS: Record<RouteKey, string> = {
  'bts-sukhumvit': '#78bd43',
  'bts-silom': '#097976',
  arl: '#f5821f',
  'mrt-purple': '#813d97',
  'mrt-blue': '#0064a8',
  'bts-gold': '#c3a030',
  'srt-dark-red': '#f0493e',
  'srt-light-red': '#a41e2b',
  'mrt-yellow': '#fbdd03',
  'mrt-pink': '#f599b0',
};

const ROUTE_STROKE_WIDTHS = new Set(['4.252', '4.025', '6.038', '1.417', '2.013']);

type SvgMapPoint = { x: number; y: number };

function findStationLabelPoints(svg: SVGSVGElement, stationName: string) {
  const target = normalizeStationName(stationName);
  if (!target) return [];
  const matches: Array<{ point: SvgMapPoint; score: number }> = [];

  Array.from(svg.querySelectorAll('text')).forEach((textElement) => {
    const tspans = Array.from(textElement.querySelectorAll('tspan'));
    const candidates: Element[] = tspans.length ? tspans : [textElement];
    candidates.forEach((candidate) => {
      const label = normalizeStationName(candidate.textContent ?? '');
      const score = label === target
        ? 0
        : label.length >= 4 && label.includes(target)
          ? 1
          : target.length >= 4 && target.includes(label)
            ? 2
            : null;
      if (score === null) return;

      try {
        const graphicsElement = candidate as SVGGraphicsElement;
        const box = graphicsElement.getBBox();
        const matrix = graphicsElement.getCTM();
        if (!matrix || (!box.width && !box.height)) return;
        const point = svg.createSVGPoint();
        point.x = box.x + box.width / 2;
        point.y = box.y + box.height / 2;
        const mapped = point.matrixTransform(matrix);
        matches.push({ point: { x: mapped.x, y: mapped.y }, score });
      } catch {
        // Ignore text entries whose geometry is not available in this browser.
      }
    });
  });

  return matches;
}

function nearestRoutePoint(
  svg: SVGSVGElement,
  labelPoint: SvgMapPoint,
  routeKeys: RouteKey[],
): { point: SvgMapPoint; distance: number } | null {
  const colors = new Set(routeKeys.map((key) => ROUTE_STROKE_COLORS[key].toLowerCase()));
  let closest: { point: SvgMapPoint; distance: number } | null = null;

  Array.from(svg.querySelectorAll('path[stroke]')).forEach((pathElement) => {
    const path = pathElement as SVGPathElement;
    if (!colors.has((path.getAttribute('stroke') ?? '').toLowerCase())) return;
    if (!ROUTE_STROKE_WIDTHS.has(path.getAttribute('stroke-width') ?? '')) return;

    try {
      const totalLength = path.getTotalLength();
      const matrix = path.getCTM();
      if (!matrix || !totalLength) return;
      const samples = Math.min(700, Math.max(24, Math.ceil(totalLength / 1.5)));
      for (let index = 0; index <= samples; index += 1) {
        const point = path.getPointAtLength(totalLength * index / samples);
        const mapped = point.matrixTransform(matrix);
        const distance = Math.hypot(mapped.x - labelPoint.x, mapped.y - labelPoint.y);
        if (!closest || distance < closest.distance) {
          closest = { point: { x: mapped.x, y: mapped.y }, distance };
        }
      }
    } catch {
      // Skip malformed or not-yet-laid-out path geometry.
    }
  });

  return closest;
}

function locateStationOnMap(svg: SVGSVGElement, stationName: string, routeKeys: RouteKey[]) {
  const labelPoints = findStationLabelPoints(svg, stationName);
  let best: { point: SvgMapPoint; score: number; distance: number } | null = null;

  for (const { point, score } of labelPoints) {
    const routePoint = nearestRoutePoint(svg, point, routeKeys);
    const candidate = {
      point: routePoint?.point ?? point,
      score,
      distance: routePoint?.distance ?? Number.POSITIVE_INFINITY,
    };
    if (
      !best ||
      candidate.score < best.score ||
      (candidate.score === best.score && candidate.distance < best.distance)
    ) {
      best = candidate;
    }
  }

  return best?.point ?? null;
}

function appendStationMarker(
  svg: SVGSVGElement,
  group: SVGGElement,
  point: SvgMapPoint,
  letter: string,
  label: string,
  color: string,
) {
  const namespace = 'http://www.w3.org/2000/svg';
  const marker = svg.ownerDocument.createElementNS(namespace, 'g');
  marker.setAttribute('transform', `translate(${point.x} ${point.y})`);
  marker.setAttribute('pointer-events', 'none');
  marker.setAttribute('aria-label', label);

  const title = svg.ownerDocument.createElementNS(namespace, 'title');
  title.textContent = label;
  marker.appendChild(title);

  const halo = svg.ownerDocument.createElementNS(namespace, 'circle');
  halo.setAttribute('r', '10');
  halo.setAttribute('fill', '#ffffff');
  halo.setAttribute('opacity', '0.96');
  marker.appendChild(halo);

  const circle = svg.ownerDocument.createElementNS(namespace, 'circle');
  circle.setAttribute('r', '7.5');
  circle.setAttribute('fill', color);
  circle.setAttribute('stroke', '#ffffff');
  circle.setAttribute('stroke-width', '1.6');
  marker.appendChild(circle);

  const text = svg.ownerDocument.createElementNS(namespace, 'text');
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  text.setAttribute('font-family', 'Arial, sans-serif');
  text.setAttribute('font-size', '8');
  text.setAttribute('font-weight', '700');
  text.setAttribute('fill', '#ffffff');
  text.textContent = letter;
  marker.appendChild(text);
  group.appendChild(marker);
}

const LOCAL_LINES: PlannerLine[] = [
  {
    key: 'arl',
    name: ROUTE_NAMES.arl,
    stations: [
      'Phaya Thai', 'Ratchaprarop', 'Makkasan', 'Ramkhamhaeng', 'Hua Mak',
      'Ban Thap Chang', 'Lat Krabang', 'Suvarnabhumi',
    ],
  },
  {
    key: 'srt-light-red',
    name: ROUTE_NAMES['srt-light-red'],
    stations: ['Krung Thep Aphiwat', 'Bang Son', 'Bang Bamru', 'Taling Chan'],
  },
];

function StationSearchField({
  field,
  value,
  label,
  markerClass,
  placeholder,
  options,
  loading,
  unavailable,
  onChange,
}: {
  field: 'from' | 'to';
  value: string;
  label: string;
  markerClass: string;
  placeholder: string;
  options: StationOption[];
  loading: boolean;
  unavailable: boolean;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownLayout, setDropdownLayout] = useState<CSSProperties>();
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listboxId = `metro-${field}-station-list`;
  const filteredOptions = useMemo(() => {
    const search = normalizeStationName(value);
    if (!search) return options;
    return options.filter((option) =>
      normalizeStationName(option.name).includes(search)
      || option.lines.some((line) => normalizeStationName(ROUTE_NAMES[line]).includes(search)),
    );
  }, [options, value]);

  const updateDropdownLayout = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const edge = 12;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.max(160, Math.min(360, viewportWidth - edge * 2));
    const left = Math.max(edge, Math.min(rect.left, viewportWidth - width - edge));
    const preferredHeight = Math.min(360, Math.floor(viewportHeight * 0.45));
    const spaceBelow = viewportHeight - rect.bottom - edge;
    const spaceAbove = rect.top - edge;
    const openBelow = spaceBelow >= Math.min(180, preferredHeight) || spaceBelow >= spaceAbove;
    const availableSpace = openBelow ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(80, Math.min(preferredHeight, availableSpace));
    let top = openBelow ? rect.bottom + 6 : rect.top - maxHeight - 6;
    top = Math.max(edge, Math.min(top, viewportHeight - maxHeight - edge));

    setDropdownLayout({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updateDropdownLayout();
    const handlePageScroll = (event: Event) => {
      if (event.target instanceof Node && dropdownRef.current?.contains(event.target)) return;
      updateDropdownLayout();
    };
    window.addEventListener('resize', updateDropdownLayout);
    window.addEventListener('scroll', handlePageScroll, true);
    return () => {
      window.removeEventListener('resize', updateDropdownLayout);
      window.removeEventListener('scroll', handlePageScroll, true);
    };
  }, [isOpen, updateDropdownLayout]);

  function openDropdown() {
    updateDropdownLayout();
    setIsOpen(true);
  }

  function selectStation(station: string) {
    onChange(station);
    setIsOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && isOpen && filteredOptions.length > 0) {
      event.preventDefault();
      selectStation(filteredOptions[Math.max(0, Math.min(activeIndex, filteredOptions.length - 1))]!.name);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  }

  return (
    <div className={`metro-map-planner__field metro-map-planner__field--${field}${isOpen ? ' is-open' : ''}`}>
      <label className="metro-map-planner__field-label" htmlFor={`metro-${field}-station`}>
        <span className={`metro-map-planner__marker ${markerClass}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${field}-station`}
        type="search"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setActiveIndex(-1);
          openDropdown();
        }}
        onFocus={openDropdown}
        onBlur={() => window.setTimeout(() => setIsOpen(false), 100)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={isOpen && activeIndex >= 0 && filteredOptions.length ? `${listboxId}-${activeIndex}` : undefined}
        autoComplete="off"
        data-testid={`input-metro-${field}`}
      />
      {isOpen && (
        <div
          ref={dropdownRef}
          className="metro-map-planner__station-options"
          id={listboxId}
          role="listbox"
          aria-label={`${label} stations`}
          style={dropdownLayout}
        >
          {loading ? (
            <div className="metro-map-planner__station-message" role="status">Loading Bangkok stations…</div>
          ) : unavailable ? (
            <div className="metro-map-planner__station-message" role="status">Station list is temporarily unavailable.</div>
          ) : filteredOptions.length ? filteredOptions.map((option, index) => (
            <button
              key={normalizeStationName(option.name)}
              id={`${listboxId}-${index}`}
              className="metro-map-planner__station-option"
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={value === option.name}
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectStation(option.name)}
            >
              <span>{option.name}</span>
              <small>{option.lines.map((line) => ROUTE_NAMES[line]).join(' · ')}</small>
            </button>
          )) : (
            <div className="metro-map-planner__station-message" role="status">No matching stations.</div>
          )}
        </div>
      )}
    </div>
  );
}

const STATION_LINE_ALIASES: Record<string, RouteKey[]> = {
  asok: ['bts-sukhumvit', 'mrt-blue'],
  sukhumvit: ['bts-sukhumvit', 'mrt-blue'],
  'sala daeng': ['bts-silom', 'mrt-blue'],
  'si lom': ['bts-silom', 'mrt-blue'],
  'mo chit': ['bts-sukhumvit', 'mrt-blue'],
  'chatuchak park': ['bts-sukhumvit', 'mrt-blue'],
  'ha yaek lat phrao': ['bts-sukhumvit', 'mrt-blue'],
  'phahon yothin': ['bts-sukhumvit', 'mrt-blue'],
  siam: ['bts-sukhumvit', 'bts-silom'],
  'krung thon buri': ['bts-silom', 'bts-gold'],
  'phaya thai': ['bts-sukhumvit', 'arl'],
  'tao poon': ['mrt-blue', 'mrt-purple'],
  'lat phrao': ['mrt-blue', 'mrt-yellow'],
  samrong: ['bts-sukhumvit', 'mrt-yellow'],
  'wat phra sri mahathat': ['bts-sukhumvit', 'mrt-pink'],
  'nonthaburi civic center': ['mrt-purple', 'mrt-pink'],
  makkasan: ['arl', 'mrt-blue'],
  phetchaburi: ['arl', 'mrt-blue'],
  'krung thep aphiwat': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'krung thep aphiwat central terminal': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'bang sue': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'hua mak': ['arl', 'mrt-yellow'],
};

const ROUTE_TRANSFERS: Array<[RouteKey, RouteKey]> = [
  ['bts-sukhumvit', 'bts-silom'],
  ['bts-sukhumvit', 'mrt-blue'],
  ['bts-silom', 'mrt-blue'],
  ['bts-silom', 'bts-gold'],
  ['bts-sukhumvit', 'arl'],
  ['arl', 'mrt-blue'],
  ['mrt-blue', 'mrt-purple'],
  ['mrt-blue', 'mrt-yellow'],
  ['bts-sukhumvit', 'mrt-yellow'],
  ['bts-sukhumvit', 'mrt-pink'],
  ['mrt-purple', 'mrt-pink'],
  ['mrt-blue', 'srt-dark-red'],
  ['srt-dark-red', 'srt-light-red'],
];

function translate(locale: string, source: string) {
  const metroCopy = metroFieldTranslations[locale as keyof typeof metroFieldTranslations]?.[source];
  return metroCopy ?? getStaticTranslation(locale as keyof typeof metroFieldTranslations, source);
}

function normalizeStationName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function routeKeyForLine(id: string, name: string): RouteKey | null {
  const normalized = `${id} ${name}`.toLowerCase();
  if (id === 'bts-1' || /sukhumvit/.test(normalized)) return 'bts-sukhumvit';
  if (id === 'bts-2' || /silom/.test(normalized)) return 'bts-silom';
  if (id === 'bts-3' || /gold/.test(normalized)) return 'bts-gold';
  if (id === 'bts-4' || /yellow/.test(normalized)) return 'mrt-yellow';
  if (id === 'bts-5' || /pink/.test(normalized)) return 'mrt-pink';
  if (/bem-blue|blue/.test(normalized)) return 'mrt-blue';
  if (/bem-purple|purple/.test(normalized)) return 'mrt-purple';
  if (/srt-red/.test(normalized)) return 'srt-dark-red';
  return null;
}

function resolveStationLines(stationName: string, lines: PlannerLine[]): RouteKey[] {
  const normalized = normalizeStationName(stationName);
  if (!normalized) return [];
  const direct = lines
    .filter((line) => line.stations.some((station) => normalizeStationName(station) === normalized))
    .map((line) => line.key);
  const aliases = STATION_LINE_ALIASES[normalized] ?? [];
  return [...new Set([...direct, ...aliases])];
}

function findLinePath(fromKeys: RouteKey[], toKeys: RouteKey[]): RouteKey[] {
  const destinationKeys = new Set(toKeys);
  const queue = fromKeys.map((key) => [key]);
  const visited = new Set<RouteKey>();

  while (queue.length) {
    const path = queue.shift();
    if (!path) break;
    const current = path[path.length - 1];
    if (destinationKeys.has(current)) return path;
    if (visited.has(current)) continue;
    visited.add(current);

    for (const [left, right] of ROUTE_TRANSFERS) {
      const next = left === current ? right : right === current ? left : null;
      if (next && !visited.has(next) && !path.includes(next)) queue.push([...path, next]);
    }
  }
  return [];
}

function panWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
  const amount = event.shiftKey ? 150 : 65;
  const delta: Record<string, [number, number]> = {
    ArrowLeft: [-amount, 0],
    ArrowRight: [amount, 0],
    ArrowUp: [0, -amount],
    ArrowDown: [0, amount],
  };
  const direction = delta[event.key];
  if (!direction) return;
  event.preventDefault();
  event.currentTarget.scrollBy({
    left: direction[0],
    top: direction[1],
    behavior: 'smooth',
  });
}

export function MetroMapPlanner() {
  const { locale } = useLanguage();
  const t = (source: string) => translate(locale, source);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const cachedLineCatalog = useMemo(readCachedMetroLines, []);
  const metroLinesQuery = useGetMetroLines({
    query: {
      queryKey: getGetMetroLinesQueryKey(),
      initialData: cachedLineCatalog,
      initialDataUpdatedAt: cachedLineCatalog ? 0 : undefined,
      staleTime: 15 * 60 * 1000,
      refetchOnMount: 'always',
      retry: 1,
    },
  });
  const viewportRef = useRef<HTMLDivElement>(null);
  const artworkRef = useRef<HTMLDivElement>(null);
  const zoomAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useEffect(() => {
    if (!metroLinesQuery.data) return;
    try {
      localStorage.setItem(METRO_LINES_CACHE_KEY, JSON.stringify(metroLinesQuery.data));
    } catch {
      // Keep the fetched station list usable when browser storage is unavailable.
    }
  }, [metroLinesQuery.data]);

  const mapLines = useMemo(() => {
    const dynamicLines = (metroLinesQuery.data?.lines ?? []).flatMap((line): PlannerLine[] => {
      const key = routeKeyForLine(line.id, line.name);
      return key ? [{ key, name: ROUTE_NAMES[key], stations: line.stations.map((station) => station.name) }] : [];
    });
    const dynamicKeys = new Set(dynamicLines.map((line) => line.key));
    return [...dynamicLines, ...LOCAL_LINES.filter((line) => !dynamicKeys.has(line.key))];
  }, [metroLinesQuery.data?.lines]);

  const stationOptions = useMemo(() => {
    const options = new Map<string, StationOption>();
    mapLines.forEach((line) => line.stations.forEach((name) => {
      const key = normalizeStationName(name);
      if (!key) return;
      const option = options.get(key) ?? { name, lines: [] };
      if (!option.lines.includes(line.key)) option.lines.push(line.key);
      options.set(key, option);
    }));
    Object.entries(STATION_LINE_ALIASES).forEach(([name, lines]) => {
      const key = normalizeStationName(name);
      const option = options.get(key) ?? { name, lines: [] };
      lines.forEach((line) => {
        if (!option.lines.includes(line)) option.lines.push(line);
      });
      options.set(key, option);
    });
    return [...options.values()].sort((left, right) => left.name.localeCompare(right.name));
  }, [mapLines]);

  const highlightedRoutes = useMemo(() => {
    if (!from.trim() || !to.trim()) return [];
    const fromLines = resolveStationLines(from, mapLines);
    const toLines = resolveStationLines(to, mapLines);
    if (!fromLines.length || !toLines.length) return [];
    const directLines = fromLines.filter((key) => toLines.includes(key));
    const routeKeys = directLines.length ? directLines : findLinePath(fromLines, toLines);
    return routeKeys.map((key) => ({ key, name: ROUTE_NAMES[key] }));
  }, [from, mapLines, to]);

  useEffect(() => {
    const svg = artworkRef.current?.querySelector('svg');
    if (!svg) return;

    svg.querySelector('g[data-route-endpoint-markers]')?.remove();
    if (!from.trim() || !to.trim() || !highlightedRoutes.length) return;

    const routeKeys = highlightedRoutes.map((route) => route.key);
    const fromLines = resolveStationLines(from, mapLines);
    const toLines = resolveStationLines(to, mapLines);
    const startPoint = locateStationOnMap(
      svg,
      from,
      routeKeys.filter((key) => fromLines.includes(key)),
    ) ?? locateStationOnMap(svg, from, routeKeys);
    const endPoint = locateStationOnMap(
      svg,
      to,
      routeKeys.filter((key) => toLines.includes(key)),
    ) ?? locateStationOnMap(svg, to, routeKeys);

    if (!startPoint || !endPoint) return;

    const group = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('data-route-endpoint-markers', 'true');
    group.setAttribute('aria-label', `Route from ${from} to ${to}`);
    svg.appendChild(group);

    if (Math.hypot(startPoint.x - endPoint.x, startPoint.y - endPoint.y) < 20) {
      appendStationMarker(
        svg,
        group,
        { x: startPoint.x - 7, y: startPoint.y },
        'S',
        `Starting station: ${from}`,
        '#087f5b',
      );
      appendStationMarker(
        svg,
        group,
        { x: endPoint.x + 7, y: endPoint.y },
        'E',
        `Ending station: ${to}`,
        '#cf3e62',
      );
      return;
    }

    appendStationMarker(svg, group, startPoint, 'S', `Starting station: ${from}`, '#087f5b');
    appendStationMarker(svg, group, endPoint, 'E', `Ending station: ${to}`, '#cf3e62');
  }, [from, highlightedRoutes, mapLines, to]);

  const changeZoom = (nextZoom: number) => {
    const viewport = viewportRef.current;
    if (viewport) {
      zoomAnchorRef.current = {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight,
      };
    }
    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100)));
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    const anchor = zoomAnchorRef.current;
    if (!viewport || !anchor) return undefined;

    const frame = window.requestAnimationFrame(() => {
      viewport.scrollLeft = anchor.x * viewport.scrollWidth - viewport.clientWidth / 2;
      viewport.scrollTop = anchor.y * viewport.scrollHeight - viewport.clientHeight / 2;
      zoomAnchorRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [zoom]);

  const startMousePan = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: event.currentTarget.scrollLeft,
      top: event.currentTarget.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const continueMousePan = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.currentTarget.scrollLeft = drag.left - (event.clientX - drag.x);
    event.currentTarget.scrollTop = drag.top - (event.clientY - drag.y);
  };

  const endMousePan = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const stageWidth = `${Math.max(100, zoom * 100)}%`;
  const imageWidth = `${Math.min(100, zoom * 100)}%`;

  return (
    <section className="metro-map-planner" aria-label={t('Bangkok rail network')}>
      <form className="metro-map-planner__search" onSubmit={(event) => event.preventDefault()}>
        <StationSearchField
          field="from"
          value={from}
          label={t('From')}
          markerClass="metro-map-planner__marker--from"
          placeholder={t('Search a station')}
          options={stationOptions}
          loading={metroLinesQuery.isPending && !metroLinesQuery.data}
          unavailable={metroLinesQuery.isError && !metroLinesQuery.data}
          onChange={setFrom}
        />
        <div className="metro-map-planner__connector" aria-hidden="true" />
        <StationSearchField
          field="to"
          value={to}
          label={t('To')}
          markerClass="metro-map-planner__marker--to"
          placeholder={t('Search a station')}
          options={stationOptions}
          loading={metroLinesQuery.isPending && !metroLinesQuery.data}
          unavailable={metroLinesQuery.isError && !metroLinesQuery.data}
          onChange={setTo}
        />
      </form>

      <div className="metro-map-planner__map-area">
        <div className="metro-map__intro">
          <div className="metro-map__intro-copy">
            <h2>{t('Bangkok rail network')}</h2>
          </div>
          <div className="metro-map-planner__zoom" role="group" aria-label={t('Map zoom controls')}>
            <button
              type="button"
              aria-label={t('Zoom out')}
              title={t('Zoom out')}
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              data-testid="button-metro-zoom-out"
            >
              <Minus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Zoom in')}
              title={t('Zoom in')}
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              data-testid="button-metro-zoom-in"
            >
              <Plus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Reset zoom')}
              title={t('Reset zoom')}
              onClick={() => changeZoom(DEFAULT_ZOOM)}
              disabled={zoom === DEFAULT_ZOOM}
              data-testid="button-metro-zoom-reset"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        {from.trim() && to.trim() && (
          <p className="metro-map-planner__route-status" role="status" aria-live="polite" data-testid="status-metro-route">
            {highlightedRoutes.length
              ? `${t('Highlighted rail route')}: ${highlightedRoutes.map((route) => route.name).join(' → ')}`
              : t('Choose station names from the suggestions to highlight a connected route.')}
          </p>
        )}
        <div
          ref={viewportRef}
          className="metro-map-planner__viewport"
          role="region"
          aria-label={t('Bangkok rail network map with color-coded lines and stations.')}
          tabIndex={0}
          onKeyDown={panWithKeyboard}
          onPointerDown={startMousePan}
          onPointerMove={continueMousePan}
          onPointerUp={endMousePan}
          onPointerCancel={endMousePan}
          data-testid="region-metro-map"
        >
          <div className="metro-map__stage" style={{ width: stageWidth }}>
            <div
              ref={artworkRef}
              className="metro-map__artwork"
              style={{ width: imageWidth }}
              role="img"
              aria-label={t('Bangkok rail network map with color-coded lines and stations.')}
              data-active-lines={highlightedRoutes.length
                ? highlightedRoutes.map((route) => route.key).join(' ')
                : undefined}
              data-no-translate="true"
              data-testid="image-bangkok-transit-network"
              dangerouslySetInnerHTML={{ __html: transitNetworkMapSvg }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
