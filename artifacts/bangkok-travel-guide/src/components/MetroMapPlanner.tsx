import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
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
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = `metro-${field}-station-list`;
  const filteredOptions = useMemo(() => {
    const search = normalizeStationName(value);
    if (!search) return options;
    return options.filter((option) =>
      normalizeStationName(option.name).includes(search)
      || option.lines.some((line) => normalizeStationName(ROUTE_NAMES[line]).includes(search)),
    );
  }, [options, value]);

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
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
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
        <div className="metro-map-planner__station-options" id={listboxId} role="listbox" aria-label={`${label} stations`}>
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
              className="metro-map__artwork"
              style={{ width: imageWidth }}
              role="img"
              aria-label={t('Bangkok rail network map with color-coded lines and stations.')}
              data-active-lines={highlightedRoutes.map((route) => route.key).join(' ')}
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
