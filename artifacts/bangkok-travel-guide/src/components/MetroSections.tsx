import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'wouter';
import { AppShell } from './AppShell';
import { useLanguage } from '../i18n/LanguageProvider';
import { mapUiTranslations } from '../i18n/templateTranslations';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import {
  getProvidedRouteOptions,
  type ProvidedRouteOption,
  type ProvidedRouteOptions,
} from '../data/metro-route-options';
import {
  buildMetroPlannerLines,
  buildMetroStationOptions,
  STATION_LINE_LABEL_COLORS,
  STATION_LINE_NAMES,
} from '../data/metro-station-options';
import stitchedMapUrl from '../assets/bangkok-stitched-map-transparent.png';
import { STITCHED_MAP_HEIGHT, STITCHED_MAP_WIDTH } from '../data/stitched-map-geometry';
import {
  findStitchedRoute,
  findStitchedRouteByLineGroups,
  getStationAnchor,
  isStationOnStitchedMap,
  listStationAnchors,
  type RouteEdge,
} from '../lib/stitched-map-route';
import { calculateOfficialAdultFare } from '../lib/metro-fares';
import './MetroSections.css';
import { MetroSchematicMap } from './MetroSchematicMap';

type MetroSection = 'timings' | 'info';
type TransitLine = { name: string; color: string };
type Station = { name: string; aliases: string[]; lines: TransitLine[] };
const MIN_MAP_ZOOM = 0.2;
const MAX_MAP_ZOOM = 6;

const LINE_DETAILS: Record<string, TransitLine> = {
  'MRT Pink Line': { name: 'MRT Pink Line', color: '#ce5981' },
  'MRT Purple Line': { name: 'MRT Purple Line', color: '#800080' },
  'MRT Blue Line': { name: 'MRT Blue Line', color: '#2522e3' },
  'MRT Yellow Line': { name: 'MRT Yellow Line', color: '#c4aa00' },
  'Sukhumvit Line': { name: 'BTS Sukhumvit Line', color: '#7bc447' },
  'Silom Line': { name: 'BTS Silom Line', color: '#116314' },
  'BRT Bangkok': { name: 'BRT Bangkok', color: '#fab600' },
  'Airport City Line': { name: 'Airport City Line', color: '#be2d2c' },
  'SRT Light Red Line': { name: 'SRT Light Red Line', color: '#fd5353' },
  'SRT Dark Red Line': { name: 'SRT Dark Red Line', color: '#e10506' },
  'APM Gold Line': { name: 'APM Gold Line', color: '#a58704' },
};

const STATIONS: Station[] = buildMetroStationOptions(buildMetroPlannerLines()).map((option) => ({
  name: option.name,
  aliases: option.aliases,
  lines: option.lines.map((line) => ({
    name: STATION_LINE_NAMES[line],
    color: STATION_LINE_LABEL_COLORS[line],
  })),
}));

function resolveStationName(value: string | null): Station | null {
  const query = value?.trim().toLocaleLowerCase();
  if (!query) return null;
  return STATIONS.find((station) => station.name.toLocaleLowerCase() === query
    || station.aliases.some((alias) => alias.toLocaleLowerCase() === query)) ?? null;
}

type VerticalRouteLeg = {
  line: string;
  color: string;
  displayName?: string;
  colors?: string[];
};

function getVerticalRouteLegs(route: RouteEdge[] | null): VerticalRouteLeg[] {
  if (!route) return [];
  const legs: VerticalRouteLeg[] = [];
  for (const edge of route) {
    if (edge.line === 'transfer') continue;
    const lastLeg = legs[legs.length - 1];
    if (lastLeg?.line === edge.line) continue;
    legs.push({ line: edge.line, color: edge.color });
  }
  return legs.reverse();
}

function getMapRouteForOption(
  from: string,
  to: string,
  option?: ProvidedRouteOption | null,
): RouteEdge[] | null {
  if (option) {
    const suppliedPath = findStitchedRouteByLineGroups(from, to, option);
    if (suppliedPath) return suppliedPath;
  }
  return findStitchedRoute(from, to);
}

type RouteOverlaySegment = { key: string; color: string; points: RouteEdge['points'] };
function getRouteOverlaySegments(route: RouteEdge[] | null): RouteOverlaySegment[] {
  if (!route) return [];
  const segments: RouteOverlaySegment[] = [];
  route.forEach((edge, index) => {
    if (edge.line !== 'transfer') {
      segments.push({ key: `line-${index}`, color: edge.color, points: edge.points });
      return;
    }

    const start = edge.points[0];
    const end = edge.points[edge.points.length - 1];
    if (!start || !end) return;
    const midpoint = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const previous = route[index - 1];
    const next = route[index + 1];
    if (previous && previous.line !== 'transfer') {
      segments.push({ key: `transfer-from-${index}`, color: previous.color, points: [start, midpoint] });
    }
    if (next && next.line !== 'transfer') {
      segments.push({ key: `transfer-to-${index}`, color: next.color, points: [midpoint, end] });
    }
  });
  return segments;
}

function StationPicker({
  direction,
  selectedStation,
  onSelect,
}: {
  direction: 'from' | 'to';
  selectedStation: Station | null;
  pairedStationName?: string;
  onSelect: (station: Station | null) => void;
}) {
  const [query, setQuery] = useState(selectedStation?.name ?? '');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `metro-${direction}-stations`;
  const label = direction === 'from' ? 'From' : 'To';
  const filteredStations = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return STATIONS.filter((station) => !term
      || [station.name, ...station.aliases, ...station.lines.map((line) => line.name)]
        .some((item) => item.toLocaleLowerCase().includes(term)));
  }, [query]);

  useEffect(() => {
    if (selectedStation) setQuery(selectedStation.name);
  }, [selectedStation?.name]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function choose(station: Station) {
    setQuery(station.name);
    setOpen(false);
    onSelect(station);
    inputRef.current?.blur();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, filteredStations.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && open && filteredStations.length) {
      event.preventDefault();
      choose(filteredStations[Math.max(0, Math.min(activeIndex, filteredStations.length - 1))]!);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className={`metro-station-field metro-station-field--${direction}`} ref={containerRef}>
      <label className="metro-station-field__label" htmlFor={`metro-${direction}-station`}>
        <span className={`metro-station-field__marker metro-station-field__marker--${direction}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${direction}-station`}
        type="search"
        value={query}
        placeholder="Search or choose a station"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onSelect(null);
          setQuery(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <div className="metro-station-field__options" id={listId} role="listbox" aria-label={`${label} stations`}>
          {filteredStations.length ? filteredStations.map((station, index) => (
            <button
              key={station.name}
              id={`${listId}-${index}`}
              type="button"
              role="option"
              aria-selected={query === station.name}
              className="metro-station-field__option"
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(station)}
            >
              <span className="metro-station-field__station-name" style={{ color: station.lines[0]?.color }}>
                {station.name}
              </span>
              <small>
                {station.lines.map((line) => <span key={line.name} style={{ color: line.color }}>{line.name}</span>)}
              </small>
            </button>
          )) : (
            <div className="metro-station-field__empty" role="status">
              No matching stations on the map.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function isMapCopySelection(selection: Selection | null): boolean {
  if (!selection || selection.isCollapsed) return false;
  const isMapLabelNode = (node: Node | null) => {
    if (!node) return false;
    const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    return Boolean(element?.closest('[data-map-copy]'));
  };
  return isMapLabelNode(selection.anchorNode) && isMapLabelNode(selection.focusNode);
}

const MAP_ANCHORS = listStationAnchors();
const pct = (x: number, y: number) => ({ left: `${(x / STITCHED_MAP_WIDTH) * 100}%`, top: `${(y / STITCHED_MAP_HEIGHT) * 100}%` });
function popupPlacement(x: number, y: number) {
  const xp = (x / STITCHED_MAP_WIDTH) * 100;
  const yp = (y / STITCHED_MAP_HEIGHT) * 100;
  return `is-${xp < 18 ? 'left' : xp > 82 ? 'right' : 'center'} is-${yp < 12 ? 'below' : 'above'}`;
}

function mapLabelRows(name: string, height: number): string[] {
  const words = name.split(' ');
  const rowCount = Math.min(words.length, 3, Math.max(1, Math.round(height / 14)));
  const rows: string[] = [];
  while (words.length && rows.length < rowCount) {
    const wordsThisRow = Math.ceil(words.length / (rowCount - rows.length));
    rows.push(words.splice(0, wordsThisRow).join(' '));
  }
  return rows;
}

function endpointPopupPlacement(
  point: { x: number; y: number },
  other: { x: number; y: number } | null | undefined,
  isFrom = false,
) {
  const placement = popupPlacement(point.x, point.y);
  if (!other || Math.min(point.y, other.y) < STITCHED_MAP_HEIGHT * 0.12
    || Math.abs(point.x - other.x) > 450 || Math.abs(point.y - other.y) > 180) return placement;
  // Nearby endpoint names sit on opposite sides of the route, not on each other.
  const below = point.y > other.y || (point.y === other.y && isFrom);
  return placement.replace(/is-(above|below)/, below ? 'is-below' : 'is-above');
}

export function MetroSections({ section }: { section: MetroSection }) {
  const { locale } = useLanguage();
  const routeMaskId = `metro-route-reveal-${useId().replace(/:/g, '')}`;
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const mapPanRef = useRef({ x: 0, y: 0 });
  const activeTouchPointersRef = useRef(new Set<number>());
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    panX: number;
    panY: number;
    panMode: 'scroll' | 'translate';
    moved: boolean;
  } | null>(null);
  const suppressMapClickRef = useRef(false);
  const mapZoomAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const mapZoomRef = useRef(mapZoom);
  const [isMapDragging, setIsMapDragging] = useState(false);
  const [selectedFrom, setSelectedFrom] = useState<Station | null>(() => (
    typeof window === 'undefined'
      ? null
      : resolveStationName(new URLSearchParams(window.location.search).get('from'))
  ));
  const [selectedTo, setSelectedTo] = useState<Station | null>(() => (
    typeof window === 'undefined'
      ? null
      : resolveStationName(new URLSearchParams(window.location.search).get('to'))
  ));
  const [providedRouteOptions, setProvidedRouteOptions] = useState<ProvidedRouteOptions | null>(null);
  const [routeDataLoading, setRouteDataLoading] = useState(false);
  const [routeDataFailed, setRouteDataFailed] = useState(false);
  const [routeChoice, setRouteChoice] = useState<{ pairKey: string; choice: 'primary' | 'alternate' } | null>(null);
  const [mapCopyStatus, setMapCopyStatus] = useState('');
  const [mapLocationPopup, setMapLocationPopup] = useState<{ text: string; x: number; y: number } | null>(null);
  const routePairKey = selectedFrom && selectedTo
    ? `${selectedFrom.name.toLocaleLowerCase()}>>${selectedTo.name.toLocaleLowerCase()}`
    : '';
  const selectedProvidedRoute = providedRouteOptions
    ? routeChoice?.pairKey === routePairKey && routeChoice.choice === 'alternate'
      ? providedRouteOptions.alternate ?? providedRouteOptions.primary
      : providedRouteOptions.primary
    : null;
  const route = useMemo(() => {
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) return null;
    return getMapRouteForOption(selectedFrom.name, selectedTo.name, selectedProvidedRoute);
  }, [selectedFrom, selectedTo, selectedProvidedRoute]);
  const primaryMapRoute = useMemo(() => {
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) return null;
    return getMapRouteForOption(selectedFrom.name, selectedTo.name, providedRouteOptions?.primary);
  }, [selectedFrom, selectedTo, providedRouteOptions]);
  const alternateMapRoute = useMemo(() => {
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name || !providedRouteOptions?.alternate) return null;
    return getMapRouteForOption(selectedFrom.name, selectedTo.name, providedRouteOptions.alternate);
  }, [selectedFrom, selectedTo, providedRouteOptions]);
  const routeStationNames = useMemo(() => {
    const names = new Set<string>();
    route?.forEach((edge) => {
      names.add(edge.from.toLocaleLowerCase());
      names.add(edge.to.toLocaleLowerCase());
    });
    return names;
  }, [route]);
  const routeLabelAnchors = useMemo(
    () => MAP_ANCHORS.filter((anchor) => routeStationNames.has(anchor.name.toLocaleLowerCase())),
    [routeStationNames],
  );
  const routeOverlaySegments = useMemo(() => getRouteOverlaySegments(route), [route]);
  const verticalRouteLegs = useMemo(() => getVerticalRouteLegs(route), [route]);
  const displayedRouteLegs = useMemo(() => {
    if (route) return verticalRouteLegs;
    return (selectedProvidedRoute?.lineGroups ?? []).slice().reverse().map((group) => {
      const colors = group.map((line) => LINE_DETAILS[line]?.color ?? '#776b82');
      return {
        line: group[0] ?? '',
        color: colors[0] ?? '#776b82',
        colors,
        displayName: group.map((line) => LINE_DETAILS[line]?.name ?? line).join(' / '),
      };
    });
  }, [route, verticalRouteLegs, selectedProvidedRoute]);
  const selectedFare = useMemo(
    () => calculateOfficialAdultFare(route),
    [route],
  );
  const primaryFare = useMemo(
    () => calculateOfficialAdultFare(primaryMapRoute),
    [primaryMapRoute],
  );
  const alternateFare = useMemo(
    () => calculateOfficialAdultFare(alternateMapRoute),
    [alternateMapRoute],
  );
  const routeMetricLabels = {
    distance: mapUiTranslations[locale].Distance ?? 'Distance',
    time: mapUiTranslations[locale]['Estimated time'] ?? 'Estimated time',
    unavailable: metroFieldTranslations[locale]['Not provided'] ?? 'Not provided',
  };

  useEffect(() => {
    let active = true;
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) {
      setProvidedRouteOptions(null);
      setRouteDataLoading(false);
      setRouteDataFailed(false);
      return () => { active = false; };
    }

    setProvidedRouteOptions(null);
    setRouteDataLoading(true);
    setRouteDataFailed(false);
    getProvidedRouteOptions(selectedFrom.name, selectedTo.name)
      .then((options) => {
        if (!active) return;
        setProvidedRouteOptions(options);
        setRouteDataLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setProvidedRouteOptions(null);
        setRouteDataLoading(false);
        setRouteDataFailed(true);
      });
    return () => { active = false; };
  }, [selectedFrom, selectedTo]);
  function selectFromStation(station: Station | null) {
    setSelectedFrom(station);
    setRouteChoice(null);
  }

  function selectToStation(station: Station | null) {
    setSelectedTo(station);
    setRouteChoice(null);
  }

  const unavailable = [selectedFrom, selectedTo]
    .filter((station): station is Station => Boolean(station && !isStationOnStitchedMap(station.name)))
    .map((station) => station.name);
  const firstRoutePoint = route?.[0]?.points[0];
  const lastRoutePoints = route?.[route.length - 1]?.points;
  const lastRoutePoint = lastRoutePoints?.[lastRoutePoints.length - 1];
  const fromAnchor = firstRoutePoint ?? (selectedFrom ? getStationAnchor(selectedFrom.name) : null);
  const toAnchor = lastRoutePoint ?? (selectedTo ? getStationAnchor(selectedTo.name) : null);

  function captureMapZoomAnchor() {
    const viewport = mapViewportRef.current;
    const canvas = mapCanvasRef.current;
    const currentZoom = mapZoomRef.current;
    if (!viewport || !canvas || currentZoom <= 0) return;
    const viewportRect = viewport.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    mapZoomAnchorRef.current = {
      x: (viewportRect.left + viewport.clientWidth / 2 - canvasRect.left) / currentZoom,
      y: (viewportRect.top + viewport.clientHeight / 2 - canvasRect.top) / currentZoom,
    };
  }

  function changeMapZoom(nextZoom: number | ((current: number) => number)) {
    captureMapZoomAnchor();
    setMapZoom((current) => {
      const requestedZoom = typeof nextZoom === 'function' ? nextZoom(current) : nextZoom;
      return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Number(requestedZoom.toFixed(2))));
    });
  }

  useLayoutEffect(() => {
    const viewport = mapViewportRef.current;
    mapZoomRef.current = mapZoom;
    const canvas = mapCanvasRef.current;
    const anchor = mapZoomAnchorRef.current;
    if (viewport && canvas && anchor) {
      const viewportRect = viewport.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const targetDeltaX = canvasRect.left - viewportRect.left
        + anchor.x * mapZoom - viewport.clientWidth / 2;
      const targetDeltaY = canvasRect.top - viewportRect.top
        + anchor.y * mapZoom - viewport.clientHeight / 2;
      const previousScrollLeft = viewport.scrollLeft;
      const previousScrollTop = viewport.scrollTop;
      viewport.scrollLeft += targetDeltaX;
      viewport.scrollTop += targetDeltaY;
      const remainingX = targetDeltaX - (viewport.scrollLeft - previousScrollLeft);
      const remainingY = targetDeltaY - (viewport.scrollTop - previousScrollTop);
      if (Math.abs(remainingX) > 0.5 || Math.abs(remainingY) > 0.5) {
        const panX = mapPanRef.current.x - remainingX;
        const panY = mapPanRef.current.y - remainingY;
        mapPanRef.current = { x: panX, y: panY };
        canvas.style.setProperty('--map-pan-x', `${panX}px`);
        canvas.style.setProperty('--map-pan-y', `${panY}px`);
      }
      mapZoomAnchorRef.current = null;
    }
  }, [mapZoom]);

  useEffect(() => {
    if (section !== 'timings') return;
    const viewport = mapViewportRef.current;
    const wheelTarget = viewport?.parentElement;
    if (!viewport || !wheelTarget) return;
    const zoomWithTrackpad = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      changeMapZoom((current) => current + (event.deltaY < 0 ? 0.15 : -0.15));
    };
    wheelTarget.addEventListener('wheel', zoomWithTrackpad, { passive: false });

    let pinchStart: { distance: number; zoom: number } | null = null;
    let pendingZoom: number | null = null;
    let zoomFrame: number | null = null;
    const touchDistance = (touches: TouchList) => {
      const first = touches[0];
      const second = touches[1];
      if (!first || !second) return 0;
      return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
    };
    const startMapPinch = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const distance = touchDistance(event.touches);
      if (distance > 0) pinchStart = { distance, zoom: mapZoomRef.current };
    };
    const zoomMapWithPinch = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !pinchStart) return;
      if (event.cancelable) event.preventDefault();
      const distance = touchDistance(event.touches);
      if (!distance || !pinchStart.distance) return;
      pendingZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, pinchStart.zoom * distance / pinchStart.distance));
      if (zoomFrame !== null) return;
      zoomFrame = window.requestAnimationFrame(() => {
        zoomFrame = null;
        if (pendingZoom !== null) changeMapZoom(Number(pendingZoom.toFixed(2)));
      });
    };
    const endMapPinch = (event: TouchEvent) => {
      if (event.touches.length < 2) pinchStart = null;
    };
    viewport.addEventListener('touchstart', startMapPinch, { passive: true });
    viewport.addEventListener('touchmove', zoomMapWithPinch, { passive: false });
    viewport.addEventListener('touchend', endMapPinch, { passive: true });
    viewport.addEventListener('touchcancel', endMapPinch, { passive: true });

    return () => {
      wheelTarget.removeEventListener('wheel', zoomWithTrackpad);
      viewport.removeEventListener('touchstart', startMapPinch);
      viewport.removeEventListener('touchmove', zoomMapWithPinch);
      viewport.removeEventListener('touchend', endMapPinch);
      viewport.removeEventListener('touchcancel', endMapPinch);
      if (zoomFrame !== null) window.cancelAnimationFrame(zoomFrame);
    };
  }, [section]);

  function zoomMapBy(amount: number) {
    changeMapZoom((current) => current + amount);
  }

  async function copyMapText(text: string) {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      copied = document.execCommand('copy');
      textarea.remove();
    }

    setMapCopyStatus(copied ? `Copied: ${text}` : 'Copy failed. Select the location text to copy it.');
    window.setTimeout(() => setMapCopyStatus(''), 2200);
  }

  function handleMapCopy(event: ReactClipboardEvent<HTMLDivElement>) {
    const selectedText = window.getSelection()?.toString().replace(/\s+/g, ' ').trim();
    if (!selectedText) return;
    event.clipboardData.setData('text/plain', selectedText);
    event.preventDefault();
    setMapCopyStatus(`Copied: ${selectedText}`);
    window.setTimeout(() => setMapCopyStatus(''), 2200);
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    if (suppressMapClickRef.current) {
      suppressMapClickRef.current = false;
      return;
    }
    const clickedTarget = event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-map-copy]')
      : null;
    const selection = window.getSelection();
    if (isMapCopySelection(selection)) return;
    if (selection && !selection.isCollapsed && clickedTarget) selection.removeAllRanges();

    const canvas = mapCanvasRef.current;
    const bounds = canvas?.getBoundingClientRect();
    if (!canvas || !bounds?.width || !bounds.height) return;
    const scale = bounds.width / STITCHED_MAP_WIDTH;
    const ix = (event.clientX - bounds.left) / scale;
    const iy = (event.clientY - bounds.top) / scale;
    let best: (typeof MAP_ANCHORS)[number] | null = null;
    let bestDistance = Infinity;
    for (const anchor of MAP_ANCHORS) {
      const d = Math.hypot(anchor.x - ix, anchor.y - iy) * scale;
      if (d < bestDistance) { bestDistance = d; best = anchor; }
    }
    const clickedText = clickedTarget?.getAttribute('data-map-copy');
    if (clickedText) best = MAP_ANCHORS.find((anchor) => anchor.name === clickedText) ?? best;
    else if (!best || bestDistance > Math.max(22, 30 * scale)) {
      setMapLocationPopup(null);
      return;
    }
    if (!best) return;
    setMapLocationPopup({ text: best.name, x: best.x, y: best.y });
    void copyMapText(best.name);
  }

  function handleMapPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const copyTarget = event.target instanceof Element
      ? event.target.closest('[data-map-copy]')
      : null;
    if (copyTarget && event.button === 0) {
      const selection = window.getSelection();
      if (isMapCopySelection(selection)) selection?.removeAllRanges();
      return;
    }
    if (event.button !== 0) return;
    const isTouch = event.pointerType === 'touch';
    if (isTouch) {
      activeTouchPointersRef.current.add(event.pointerId);
      if (activeTouchPointersRef.current.size > 1) {
        dragRef.current = null;
        setIsMapDragging(false);
        return;
      }
    }
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
      panX: mapPanRef.current.x,
      panY: mapPanRef.current.y,
      panMode: mapZoom <= 1 ? 'translate' : 'scroll',
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleMapPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const viewport = mapViewportRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !viewport) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 4) {
      drag.moved = true;
      setIsMapDragging(true);
    }
    if (drag.moved) {
      if (drag.panMode === 'translate') {
        const canvas = mapCanvasRef.current;
        if (!canvas) return;
        const maxX = Math.max(0, (viewport.clientWidth + canvas.offsetWidth) / 2 - 48);
        const maxY = Math.max(0, (viewport.clientHeight + canvas.offsetHeight) / 2 - 48);
        const panX = Math.max(-maxX, Math.min(maxX, drag.panX + deltaX));
        const panY = Math.max(-maxY, Math.min(maxY, drag.panY + deltaY));
        mapPanRef.current = { x: panX, y: panY };
        canvas.style.setProperty('--map-pan-x', `${panX}px`);
        canvas.style.setProperty('--map-pan-y', `${panY}px`);
      } else {
        viewport.scrollLeft = drag.scrollLeft - deltaX;
        viewport.scrollTop = drag.scrollTop - deltaY;
      }
    }
  }

  function handleMapPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') activeTouchPointersRef.current.delete(event.pointerId);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressMapClickRef.current = true;
      window.setTimeout(() => {
        suppressMapClickRef.current = false;
      }, 0);
    }
    dragRef.current = null;
    setIsMapDragging(false);
  }

  return (
    <AppShell
      eyebrow=""
      title=""
      className="planner-shell--metro-sections"
      hideFooter
    >
      <nav className="metro-sections" aria-label="Metro pages">
        <Link
          href="/guide/metro"
          className={section === 'timings' ? 'is-active' : ''}
          aria-current={section === 'timings' ? 'page' : undefined}
        >
          Timings
        </Link>
        <Link
          href="/guide/metro/info"
          className={section === 'info' ? 'is-active' : ''}
          aria-current={section === 'info' ? 'page' : undefined}
        >
          Info
        </Link>
      </nav>
      {section === 'timings' && (
        <div className="metro-timings-layout">
          <div className="metro-timings-search-column">
            <section className="metro-timings-search" aria-label="Metro station search">
              <StationPicker
                direction="from"
                selectedStation={selectedFrom}
                pairedStationName={selectedTo?.name}
                onSelect={selectFromStation}
              />
              <span className="metro-timings-search__connector" aria-hidden="true" />
              <StationPicker
                direction="to"
                selectedStation={selectedTo}
                pairedStationName={selectedFrom?.name}
                onSelect={selectToStation}
              />
            </section>
            {routeDataLoading && (
              <p className="metro-route-data-status" role="status">Looking up the supplied route and fare…</p>
            )}
            {routeDataFailed && (
              <p className="metro-route-data-status is-error" role="alert">
                Route data could not be loaded. Please select the stations again.
              </p>
            )}
            {selectedFrom && selectedTo && selectedFrom.name !== selectedTo.name
              && !routeDataLoading && !routeDataFailed && !providedRouteOptions && (
                <p className="metro-route-data-status" role="status">
                  No route entry was found for this station pair in the supplied route sheets.
                </p>
              )}
            {selectedFrom && selectedTo && !routeDataLoading && (selectedProvidedRoute || route) && (
              <section
                className="metro-route-summary"
                aria-label={`Route from ${selectedFrom.name} to ${selectedTo.name}`}
                data-testid="route-summary"
              >
                <div className="metro-route-summary__heading-row">
                  <div className="metro-route-summary__heading">
                    {selectedProvidedRoute?.label ?? 'Shortest map route'}
                  </div>
                  {selectedProvidedRoute && providedRouteOptions?.alternate && (
                    <button
                      type="button"
                      className="metro-route-summary__alternate"
                      data-testid="alternate-route-toggle"
                      aria-label={
                        selectedProvidedRoute.id === 'primary'
                          ? `Show alternate route, ${alternateFare?.status === 'available' ? `${alternateFare.total} baht` : 'fare unavailable'}`
                          : `Show primary route, ${primaryFare?.status === 'available' ? `${primaryFare.total} baht` : 'fare unavailable'}`
                      }
                      onClick={() => setRouteChoice({
                        pairKey: routePairKey,
                        choice: selectedProvidedRoute.id === 'primary' ? 'alternate' : 'primary',
                      })}
                    >
                      {selectedProvidedRoute.id === 'primary'
                        ? `Show alternate · ${alternateFare?.status === 'available' ? `฿${alternateFare.total}` : 'Fare unavailable'}`
                        : `Show primary · ${primaryFare?.status === 'available' ? `฿${primaryFare.total}` : 'Fare unavailable'}`}
                    </button>
                  )}
                </div>
                {displayedRouteLegs.length > 0 && (
                  <div className="metro-route-summary__timeline">
                    <div className="metro-route-summary__row is-endpoint">
                      <span
                        className="metro-route-summary__marker"
                        style={{ backgroundColor: displayedRouteLegs[0]!.color }}
                        aria-hidden="true"
                      />
                      <span className="metro-route-summary__station">
                        <small>To</small>
                        <strong>{selectedTo.name}</strong>
                      </span>
                    </div>
                    {displayedRouteLegs.map((leg, index) => (
                      <div className="metro-route-summary__row is-line" key={`${leg.line}-${index}`}>
                        <span
                          className="metro-route-summary__line"
                          style={leg.colors && leg.colors.length > 1
                            ? { background: `linear-gradient(to bottom, ${leg.colors.join(', ')})` }
                            : { backgroundColor: leg.color }}
                          aria-hidden="true"
                        />
                        <span className="metro-route-summary__line-name">
                          {leg.displayName ?? LINE_DETAILS[leg.line]?.name ?? leg.line}
                        </span>
                      </div>
                    ))}
                    <div className="metro-route-summary__row is-endpoint">
                      <span
                        className="metro-route-summary__marker"
                        style={{ backgroundColor: displayedRouteLegs[displayedRouteLegs.length - 1]!.color }}
                        aria-hidden="true"
                      />
                      <span className="metro-route-summary__station">
                        <small>From</small>
                        <strong>{selectedFrom.name}</strong>
                      </span>
                    </div>
                  </div>
                )}
                {!route && selectedProvidedRoute && (
                  <p className="metro-route-data-status is-warning" role="status">
                    No connected map path is available, so the formula-based fare cannot be calculated.
                  </p>
                )}
                {!route && selectedProvidedRoute?.routeDescription && (
                  <p className="metro-route-source-description">
                    {selectedProvidedRoute.routeDescription}
                  </p>
                )}
                <dl className="metro-route-metrics" data-testid="metro-route-metrics">
                  <div className="metro-route-metric">
                    <dt>{routeMetricLabels.distance}</dt>
                    <dd data-testid="metro-route-distance">
                      {selectedProvidedRoute?.distanceKm === undefined
                        ? routeMetricLabels.unavailable
                        : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(selectedProvidedRoute.distanceKm)} km`}
                    </dd>
                  </div>
                  <div className="metro-route-metric">
                    <dt>{routeMetricLabels.time}</dt>
                    <dd data-testid="metro-route-time">
                      {selectedProvidedRoute?.timeMinutes === undefined
                        ? routeMetricLabels.unavailable
                        : `${new Intl.NumberFormat(locale).format(selectedProvidedRoute.timeMinutes)} min`}
                    </dd>
                  </div>
                </dl>
                <div className="metro-route-fare" data-testid="metro-route-fare">
                  <div className="metro-route-fare__heading">Adult one-way fare</div>
                  {selectedFare?.status === 'available' ? (
                    <strong className="metro-route-fare__total">฿{selectedFare.total}</strong>
                  ) : (
                    <span className="metro-route-fare__unavailable">
                      {selectedFare?.status === 'unavailable'
                        ? `Fare formula unavailable for: ${selectedFare.lines.join(', ')}`
                        : 'Fare unavailable'}
                    </span>
                  )}
                </div>
              </section>
            )}
          </div>
          <div className="metro-timings-map-wrap">
            <div className="metro-timings-map-frame">
              <div
                className={`metro-timings-map-viewport${mapZoom > 1 ? ' is-zoomed' : ''}${mapZoom < 1 ? ' is-zoomed-out' : ''}${isMapDragging ? ' is-dragging' : ''}`}
                ref={mapViewportRef}
                onClick={handleMapClick}
                onCopy={handleMapCopy}
                onPointerDown={handleMapPointerDown}
                onPointerMove={handleMapPointerMove}
                onPointerUp={handleMapPointerEnd}
                onPointerCancel={handleMapPointerEnd}
                role="region"
                aria-label="Bangkok transit map. Click a location to show its name. Select labels to copy. Pinch to zoom on touchscreens, or hold Control or Command while scrolling."
              >
                <div
                  className={`metro-timings-map-canvas${route ? ' has-active-route' : ''}`}
                  ref={mapCanvasRef}
                  style={{ width: `${mapZoom * 100}%` }}
                >
                  <img
                    className="metro-timings-map"
                    src={stitchedMapUrl}
                    width={STITCHED_MAP_WIDTH}
                    height={STITCHED_MAP_HEIGHT}
                    alt="Bangkok transit map with route lines and station names"
                    draggable={false}
                    decoding="async"
                  />
                  {route && (
                    <svg
                      className="metro-timings-map-label-reveal"
                      viewBox={`0 0 ${STITCHED_MAP_WIDTH} ${STITCHED_MAP_HEIGHT}`}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <mask
                          id={routeMaskId}
                          x="0"
                          y="0"
                          width={STITCHED_MAP_WIDTH}
                          height={STITCHED_MAP_HEIGHT}
                          maskUnits="userSpaceOnUse"
                          maskContentUnits="userSpaceOnUse"
                        >
                          <rect width={STITCHED_MAP_WIDTH} height={STITCHED_MAP_HEIGHT} fill="black" />
                          {routeLabelAnchors.map((anchor) => {
                            const [labelX, labelY, labelWidth, labelHeight] = anchor.labelBox
                              ?? [anchor.labelX - 35, anchor.labelY - 7, 70, 14];
                            const x = Math.max(0, labelX - 12);
                            const y = Math.max(0, labelY - 4);
                            const right = Math.min(STITCHED_MAP_WIDTH, labelX + labelWidth + 12);
                            // OCR boxes cover English; include the complete Thai line beneath it.
                            const bottom = Math.min(STITCHED_MAP_HEIGHT, labelY + labelHeight + 36);
                            return (
                              <rect
                                key={anchor.name}
                                x={x}
                                y={y}
                                width={Math.max(0, right - x)}
                                height={Math.max(0, bottom - y)}
                                fill="white"
                              />
                            );
                          })}
                        </mask>
                      </defs>
                      <image
                        href={stitchedMapUrl}
                        x="0"
                        y="0"
                        width={STITCHED_MAP_WIDTH}
                        height={STITCHED_MAP_HEIGHT}
                        preserveAspectRatio="none"
                        mask={`url(#${routeMaskId})`}
                      />
                    </svg>
                  )}
                  {route && (
                    <svg
                      className="metro-timings-map-route-overlay"
                      viewBox={`0 0 ${STITCHED_MAP_WIDTH} ${STITCHED_MAP_HEIGHT}`}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                        {routeOverlaySegments.map((segment) => {
                          const points = segment.points.map((point) => `${point.x},${point.y}`).join(' ');
                          return (
                            <g key={segment.key} fill="none" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points={points} stroke="#fff" strokeWidth="20" />
                              <polyline points={points} stroke={segment.color} strokeWidth="13" />
                              <polyline points={points} stroke={segment.color} strokeWidth="8" />
                            </g>
                          );
                        })}
                    </svg>
                  )}
                  <div className="metro-timings-map-overlay" role="group" aria-label="Clickable and selectable map location names">
                    <svg viewBox={`0 0 ${STITCHED_MAP_WIDTH} ${STITCHED_MAP_HEIGHT}`} preserveAspectRatio="none">
                      {MAP_ANCHORS.map((anchor) => {
                        const [x, y, width, height] = anchor.labelBox
                          ?? [anchor.labelX - 35, anchor.labelY - 7, 70, 14];
                        const rows = mapLabelRows(anchor.name, height);
                        const rowHeight = height / rows.length;
                        return (
                          <text
                            key={anchor.name}
                            className="metro-map-copy-target"
                            data-map-copy={anchor.name}
                            fontSize={Math.min(13, rowHeight)} textAnchor="middle">
                            {rows.map((row, index) => (
                              <tspan key={index} x={x + width / 2} y={y + rowHeight * (index + 0.8)}
                                textLength={width} lengthAdjust="spacingAndGlyphs">
                                {row}{index < rows.length - 1 ? ' ' : ''}
                              </tspan>
                            ))}
                          </text>
                        );
                      })}
                    </svg>
                  </div>
                  {fromAnchor && selectedFrom && (
                    <div className={`metro-map-location-popup metro-map-endpoint is-from ${endpointPopupPlacement(fromAnchor, toAnchor, true)}`} style={pct(fromAnchor.x, fromAnchor.y)} data-testid="text-route-from">
                      {selectedFrom.name}
                    </div>
                  )}
                  {toAnchor && selectedTo && selectedTo.name !== selectedFrom?.name && (
                    <div className={`metro-map-location-popup metro-map-endpoint is-to ${endpointPopupPlacement(toAnchor, fromAnchor)}`} style={pct(toAnchor.x, toAnchor.y)} data-testid="text-route-to">
                      {selectedTo.name}
                    </div>
                  )}
                  {mapLocationPopup && (
                    <div
                      className={`metro-map-location-popup ${popupPlacement(mapLocationPopup.x, mapLocationPopup.y)}`}
                      style={pct(mapLocationPopup.x, mapLocationPopup.y)}
                      aria-live="polite"
                    >
                      {mapLocationPopup.text}
                    </div>
                  )}
                </div>
              </div>
              <div className="metro-map-zoom-controls" role="group" aria-label="Map zoom controls">
                <button type="button" onClick={() => zoomMapBy(-0.5)} disabled={mapZoom <= MIN_MAP_ZOOM} aria-label="Zoom map out">
                  −
                </button>
                <span aria-live="polite">{Math.round(mapZoom * 100)}%</span>
                <button type="button" onClick={() => zoomMapBy(0.5)} disabled={mapZoom >= MAX_MAP_ZOOM} aria-label="Zoom in to read map labels">
                  +
                </button>
                <button type="button" onClick={() => setMapZoom(1)} disabled={mapZoom === 1} aria-label="Reset map zoom">
                  ↺
                </button>
              </div>
            </div>
            <div className="metro-map-copy-status" aria-live="polite" data-testid="status-map">
              {unavailable.length
                ? `${unavailable.join(' and ')} ${unavailable.length > 1 ? 'are' : 'is'} not shown on this map.`
                : selectedFrom && selectedTo && selectedFrom.name !== selectedTo.name && !route
                  ? 'No connected route is available between these stations on this map.'
                  : mapCopyStatus}
            </div>
          </div>
        </div>
      )}
      {section === 'info' && (
        <div className="metro-info-page">
          <section className="metro-timings-search metro-info-search" aria-label="Choose stations to highlight a route">
            <StationPicker
              direction="from"
              selectedStation={selectedFrom}
              pairedStationName={selectedTo?.name}
              onSelect={selectFromStation}
            />
            <span className="metro-timings-search__connector" aria-hidden="true" />
            <StationPicker
              direction="to"
              selectedStation={selectedTo}
              pairedStationName={selectedFrom?.name}
              onSelect={selectToStation}
            />
          </section>
          <MetroSchematicMap route={route} />
        </div>
      )}
    </AppShell>
  );
}
