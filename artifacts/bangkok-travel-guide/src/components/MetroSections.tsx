import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'wouter';
import { WifiOff } from 'lucide-react';
import { recordMetroCalculationUsage } from '@workspace/api-client-react';
import { AppShell } from './AppShell';
import { SeoFaqSection } from './SeoFaqSection';
import { useLanguage } from '../i18n/LanguageProvider';
import { mapUiTranslations } from '../i18n/templateTranslations';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import { getProvidedRouteOptions, type ProvidedRouteOptions } from '../data/metro-route-options';
import { trackAnalyticsFeature } from '../lib/siteAnalyticsEvents';
import {
  buildMetroPlannerLines,
  buildMetroStationOptions,
  normalizeStationName,
  STATION_LINE_LABEL_COLORS,
  STATION_LINE_NAMES,
} from '../data/metro-station-options';
import { STITCHED_MAP_HEIGHT, STITCHED_MAP_WIDTH } from '../data/stitched-map-geometry';
import { MetroSchematicMap } from './MetroSchematicMap';
import { fetchGoogleTransitMetrics, type GoogleTransitMetrics } from '../lib/bangkok-routing';
import {
  findStitchedRoute,
  findStitchedRouteByLineGroups,
  getStationAnchor,
  isStationOnStitchedMap,
  listStationAnchors,
  type RouteEdge,
} from '../lib/stitched-map-route';
import { calculateOfficialAdultFare } from '../lib/metro-fares';
import { useAuth } from '../lib/auth-client';
import './MetroSections.css';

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

const STATIONS: Station[] = buildMetroStationOptions(buildMetroPlannerLines()).map((station) => ({
  name: station.name,
  aliases: station.aliases,
  lines: station.lines.map((key) => ({
    name: STATION_LINE_NAMES[key],
    color: STATION_LINE_LABEL_COLORS[key],
  })),
}));

function findStationByQueryName(value: string | null): Station | null {
  if (!value) return null;
  const normalized = normalizeStationName(value);
  if (!normalized) return null;
  return STATIONS.find((station) => (
    normalizeStationName(station.name) === normalized
    || station.aliases.some((alias) => normalizeStationName(alias) === normalized)
  )) ?? null;
}

function getInitialStationFromQuery(param: 'from' | 'to'): Station | null {
  if (typeof window === 'undefined') return null;
  return findStationByQueryName(new URLSearchParams(window.location.search).get(param));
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
  onSelect: (station: Station | null) => void;
}) {
  const [query, setQuery] = useState(selectedStation?.name ?? '');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `metro-${direction}-stations`;
  const label = direction === 'from' ? 'From' : 'To';
  useEffect(() => {
    if (selectedStation) setQuery(selectedStation.name);
  }, [selectedStation?.name]);
  const filteredStations = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return STATIONS.filter((station) => !term
      || [station.name, ...station.aliases, ...station.lines.map((line) => line.name)]
        .some((item) => item.toLocaleLowerCase().includes(term)));
  }, [query]);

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
  const { userId } = useAuth();
  const offlineText = (source: string) => metroFieldTranslations[locale]?.[source] ?? source;
  const routeMaskId = `metro-route-reveal-${useId().replace(/:/g, '')}`;
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const mapPanRef = useRef({ x: 0, y: 0 });
  const mapPanFrameRef = useRef<number | null>(null);
  const pendingMapPanRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const activeTouchPointersRef = useRef(new Set<number>());
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    moved: boolean;
    stationName: string | null;
  } | null>(null);
  const suppressMapClickRef = useRef(false);
  const [mapZoom, setMapZoom] = useState(1);
  const mapZoomRef = useRef(mapZoom);
  const [isMapDragging, setIsMapDragging] = useState(false);
  const [selectedFrom, setSelectedFrom] = useState<Station | null>(() => getInitialStationFromQuery('from'));
  const [selectedTo, setSelectedTo] = useState<Station | null>(() => getInitialStationFromQuery('to'));
  const [isOnline, setIsOnline] = useState(() => (
    typeof navigator === 'undefined' ? true : navigator.onLine
  ));
  const infoGuideFrameRef = useRef<HTMLIFrameElement>(null);
  const [infoGuideHeight, setInfoGuideHeight] = useState(720);
  const [providedRouteOptions, setProvidedRouteOptions] = useState<ProvidedRouteOptions | null>(null);
  const [routeDataLoading, setRouteDataLoading] = useState(false);
  const [routeDataFailed, setRouteDataFailed] = useState(false);
  const [routeQuota, setRouteQuota] = useState<{
    pairKey: string;
    userId: string | null;
    status: 'checking' | 'allowed' | 'blocked' | 'error';
    used?: number;
    limit?: number;
    remaining?: number | null;
    premium?: boolean;
  } | null>(null);
  const [quotaRetry, setQuotaRetry] = useState(0);
  const quotaRequestRef = useRef<{ pairKey: string; userId: string | null; requestId: string } | null>(null);
  const [googleMetricsState, setGoogleMetricsState] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    metrics: GoogleTransitMetrics | null;
  }>({ status: 'idle', metrics: null });
  const [routeChoice, setRouteChoice] = useState<{ pairKey: string; choice: 'primary' | 'alternate' } | null>(null);
  const [isRouteSheetExpanded, setIsRouteSheetExpanded] = useState(false);
  const routeSheetExpandedRef = useRef(false);
  const routeSheetGestureRef = useRef<{
    pointerId: number;
    startY: number;
    startExpanded: boolean;
    moved: boolean;
  } | null>(null);
  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);
  const [mapCopyStatus, setMapCopyStatus] = useState('');
  const [mapLocationPopup, setMapLocationPopup] = useState<{ text: string; x: number; y: number } | null>(null);
  const routePairKey = selectedFrom && selectedTo
    ? `${selectedFrom.name.toLocaleLowerCase()}>>${selectedTo.name.toLocaleLowerCase()}`
    : '';
  const routeQuotaAllowsPair = Boolean(
    isOnline
      && routeQuota?.pairKey === routePairKey
      && routeQuota.userId === (userId ?? null)
      && routeQuota.status === 'allowed',
  );
  const routeSheetContentId = `${routeMaskId}-details`;
  function setRouteSheetExpanded(expanded: boolean) {
    routeSheetExpandedRef.current = expanded;
    setIsRouteSheetExpanded(expanded);
  }
  useEffect(() => {
    setRouteSheetExpanded(false);
  }, [routePairKey]);

  function handleRouteSheetPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    routeSheetGestureRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startExpanded: routeSheetExpandedRef.current,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleRouteSheetPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = routeSheetGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaY = event.clientY - gesture.startY;
    if (Math.abs(deltaY) > 10) gesture.moved = true;
    if (!gesture.moved) return;
    if (deltaY > 36) setRouteSheetExpanded(true);
    else if (deltaY < -36) setRouteSheetExpanded(false);
  }

  function handleRouteSheetPointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = routeSheetGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    routeSheetGestureRef.current = null;
    if (event.type === 'pointercancel') return;

    if (!gesture.moved) {
      setRouteSheetExpanded(!gesture.startExpanded);
      return;
    }

    const deltaY = event.clientY - gesture.startY;
    if (deltaY > 36) setRouteSheetExpanded(true);
    else if (deltaY < -36) setRouteSheetExpanded(false);
    else setRouteSheetExpanded(gesture.startExpanded);
  }

  function handleRouteSheetClick(event: React.MouseEvent<HTMLButtonElement>) {
    // Pointer taps/drags are handled by the pointer lifecycle; only accept
    // keyboard/programmatic clicks here to avoid a synthetic click undoing a drag.
    if (event.detail !== 0) return;
    setRouteSheetExpanded(!routeSheetExpandedRef.current);
  }

  const selectedProvidedRoute = routeQuotaAllowsPair && providedRouteOptions
    ? routeChoice?.pairKey === routePairKey && routeChoice.choice === 'alternate'
      ? providedRouteOptions.alternate ?? providedRouteOptions.primary
      : providedRouteOptions.primary
    : null;
  const route = useMemo(() => {
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) return null;
    if (!routeQuotaAllowsPair) return null;
    if (selectedProvidedRoute) {
      const suppliedPath = findStitchedRouteByLineGroups(
        selectedFrom.name,
        selectedTo.name,
        selectedProvidedRoute,
      );
      if (suppliedPath) return suppliedPath;
    }
    return findStitchedRoute(selectedFrom.name, selectedTo.name);
  }, [selectedFrom, selectedTo, selectedProvidedRoute, routeQuotaAllowsPair]);
  const hasConnectedMapRoute = Boolean(route);
  const routeStationNames = useMemo(() => {
    const names = new Set<string>();
    route?.forEach((edge) => {
      names.add(edge.from.toLocaleLowerCase());
      names.add(edge.to.toLocaleLowerCase());
    });
    return names;
  }, [route]);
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
  const routeMetricLabels = {
    distance: mapUiTranslations[locale].Distance ?? 'Distance',
    time: mapUiTranslations[locale]['Estimated time'] ?? 'Estimated time',
    unavailable: metroFieldTranslations[locale]['Not provided'] ?? 'Not provided',
  };
  const routeSheetLabels = {
    time: mapUiTranslations[locale].Time ?? 'Time',
    fare: mapUiTranslations[locale].Fare ?? 'Fare',
    adultFare: mapUiTranslations[locale]['Adult one-way fare'] ?? 'Adult one-way fare',
    expand: mapUiTranslations[locale]['Expand route details'] ?? 'Expand route details',
    collapse: mapUiTranslations[locale]['Collapse route details'] ?? 'Collapse route details',
  };
  const googleMetrics = googleMetricsState.metrics;
  const compactRouteDistance = googleMetricsState.status === 'loading'
    ? '…'
    : googleMetrics
      ? googleMetrics.distanceMeters >= 1_000
        ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(googleMetrics.distanceMeters / 1_000)} km`
        : `${new Intl.NumberFormat(locale).format(Math.round(googleMetrics.distanceMeters))} m`
      : routeMetricLabels.unavailable;
  const compactRouteTime = googleMetricsState.status === 'loading'
    ? '…'
    : googleMetrics
      ? `${new Intl.NumberFormat(locale).format(Math.max(1, Math.round(googleMetrics.durationMillis / 60_000)))} min`
      : routeMetricLabels.unavailable;
  const compactRouteFare = selectedFare?.status === 'available' ? `฿${selectedFare.total}` : '—';
  const routeLegsFromStart = displayedRouteLegs.slice().reverse();
  const showRouteSheet = Boolean(
    selectedFrom && selectedTo && routeQuotaAllowsPair && !routeDataLoading && (selectedProvidedRoute || route),
  );

  function postInfoGuideState() {
    infoGuideFrameRef.current?.contentWindow?.postMessage({
      type: 'metro-info-guide-planner-state',
      stations: STATIONS,
      fromName: selectedFrom?.name ?? '',
      toName: selectedTo?.name ?? '',
      route: route ?? [],
      fare: selectedFare,
      distance: compactRouteDistance,
      time: compactRouteTime,
    }, '*');
  }

  useEffect(() => {
    if (section !== 'info') return;
    const handleGuideMessage = (event: MessageEvent) => {
      if (event.source !== infoGuideFrameRef.current?.contentWindow) return;
      const data: unknown = event.data;
      if (!data || typeof data !== 'object' || !('type' in data)) return;

      if (data.type === 'metro-info-guide-height' && 'height' in data
        && typeof data.height === 'number' && Number.isFinite(data.height)) {
        setInfoGuideHeight(Math.max(720, Math.min(12000, Math.ceil(data.height))));
        return;
      }

      if (data.type === 'metro-info-guide-ready') {
        postInfoGuideState();
        return;
      }

      if (data.type !== 'metro-info-guide-select' || !('fromName' in data) || !('toName' in data)) return;
      const fromName = typeof data.fromName === 'string' ? data.fromName.trim() : '';
      const toName = typeof data.toName === 'string' ? data.toName.trim() : '';
      const nextFrom = fromName ? findStationByQueryName(fromName) : null;
      const nextTo = toName ? findStationByQueryName(toName) : null;
      if (fromName && !nextFrom) return;
      if (toName && !nextTo) return;
      setSelectedFrom(nextFrom);
      setSelectedTo(nextTo);
      setRouteChoice(null);
    };
    window.addEventListener('message', handleGuideMessage);
    return () => window.removeEventListener('message', handleGuideMessage);
  }, [section, selectedFrom?.name, selectedTo?.name, route, selectedFare, compactRouteDistance, compactRouteTime]);

  useEffect(() => {
    if (section === 'info') postInfoGuideState();
  }, [section, selectedFrom?.name, selectedTo?.name, route, selectedFare, compactRouteDistance, compactRouteTime]);

  useEffect(() => {
    let active = true;
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) {
      setProvidedRouteOptions(null);
      setRouteDataLoading(false);
      setRouteDataFailed(false);
      setRouteQuota(null);
      quotaRequestRef.current = null;
      return () => { active = false; };
    }

    trackAnalyticsFeature('metro_route');
    if (!isOnline) {
      setProvidedRouteOptions(null);
      setRouteDataLoading(false);
      setRouteDataFailed(false);
      setRouteQuota(null);
      return () => { active = false; };
    }

    let requestId = quotaRequestRef.current?.pairKey === routePairKey
      && quotaRequestRef.current.userId === (userId ?? null)
      ? quotaRequestRef.current.requestId
      : null;
    if (!requestId) {
      requestId = window.crypto.randomUUID();
      quotaRequestRef.current = { pairKey: routePairKey, userId: userId ?? null, requestId };
    }

    setProvidedRouteOptions(null);
    setRouteDataLoading(true);
    setRouteDataFailed(false);
    setRouteQuota({ pairKey: routePairKey, userId: userId ?? null, status: 'checking' });
    void recordMetroCalculationUsage({ requestId })
      .then(async (usage) => {
        if (!active) return;
        setRouteQuota({
          pairKey: routePairKey,
          userId: userId ?? null,
          status: usage.allowed ? 'allowed' : 'blocked',
          used: usage.used,
          limit: usage.limit,
          remaining: usage.remaining,
          premium: usage.premium,
        });
        if (!usage.allowed) {
          setRouteDataLoading(false);
          return;
        }
        try {
          const options = await getProvidedRouteOptions(selectedFrom.name, selectedTo.name);
          if (!active) return;
          setProvidedRouteOptions(options);
          setRouteDataLoading(false);
        } catch {
          if (!active) return;
          setProvidedRouteOptions(null);
          setRouteDataLoading(false);
          setRouteDataFailed(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setRouteQuota({ pairKey: routePairKey, userId: userId ?? null, status: 'error' });
        setProvidedRouteOptions(null);
        setRouteDataLoading(false);
        setRouteDataFailed(false);
      });
    return () => { active = false; };
  }, [selectedFrom, selectedTo, isOnline, routePairKey, quotaRetry, userId]);

  useEffect(() => {
    let active = true;
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name || !hasConnectedMapRoute) {
      setGoogleMetricsState({ status: 'idle', metrics: null });
      return () => { active = false; };
    }

    setGoogleMetricsState({ status: 'loading', metrics: null });
    void fetchGoogleTransitMetrics(selectedFrom.name, selectedTo.name).then((metrics) => {
      if (active) setGoogleMetricsState({ status: 'ready', metrics });
    }).catch(() => {
      if (active) setGoogleMetricsState({ status: 'error', metrics: null });
    });
    return () => { active = false; };
  }, [selectedFrom?.name, selectedTo?.name, hasConnectedMapRoute, isOnline]);
  function selectFromStation(station: Station | null) {
    setSelectedFrom(station);
    setRouteChoice(null);
  }

  function selectToStation(station: Station | null) {
    setSelectedTo(station);
    setRouteChoice(null);
  }

  function selectMapStation(stationName: string) {
    const station = findStationByQueryName(stationName);
    if (!station) return;

    if (!selectedFrom || (selectedFrom && selectedTo)) {
      selectFromStation(station);
      selectToStation(null);
      return;
    }

    if (station.name !== selectedFrom.name) {
      selectToStation(station);
    }
  }

  const unavailable = [selectedFrom, selectedTo]
    .filter((station): station is Station => Boolean(station && !isStationOnStitchedMap(station.name)))
    .map((station) => station.name);
  const firstRoutePoint = route?.[0]?.points[0];
  const lastRoutePoints = route?.[route.length - 1]?.points;
  const lastRoutePoint = lastRoutePoints?.[lastRoutePoints.length - 1];
  const fromAnchor = firstRoutePoint ?? (selectedFrom ? getStationAnchor(selectedFrom.name) : null);
  const toAnchor = lastRoutePoint ?? (selectedTo ? getStationAnchor(selectedTo.name) : null);

  function clampMapPan(x: number, y: number, zoom: number) {
    const viewport = mapViewportRef.current;
    const canvas = mapCanvasRef.current;
    if (!viewport || !canvas) return { x, y };
    const maxX = Math.max(0, (canvas.offsetWidth * zoom - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (canvas.offsetHeight * zoom - viewport.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }

  function applyMapTransform(zoom: number, pan: { x: number; y: number }, syncState = true) {
    const boundedZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Number(zoom.toFixed(2))));
    const boundedPan = clampMapPan(pan.x, pan.y, boundedZoom);
    mapZoomRef.current = boundedZoom;
    mapPanRef.current = boundedPan;
    const canvas = mapCanvasRef.current;
    canvas?.style.setProperty('--map-zoom', String(boundedZoom));
    canvas?.style.setProperty('--map-pan-x', `${boundedPan.x}px`);
    canvas?.style.setProperty('--map-pan-y', `${boundedPan.y}px`);
    if (syncState) setMapZoom(boundedZoom);
  }

  function changeMapZoom(
    nextZoom: number | ((current: number) => number),
    anchor = { x: 0, y: 0 },
  ) {
    const currentZoom = mapZoomRef.current;
    const requestedZoom = typeof nextZoom === 'function' ? nextZoom(currentZoom) : nextZoom;
    const zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Number(requestedZoom.toFixed(2))));
    const pan = mapPanRef.current;
    const mapPointX = (anchor.x - pan.x) / currentZoom;
    const mapPointY = (anchor.y - pan.y) / currentZoom;
    applyMapTransform(zoom, {
      x: anchor.x - mapPointX * zoom,
      y: anchor.y - mapPointY * zoom,
    });
  }

  function resetMapZoom() {
    applyMapTransform(1, { x: 0, y: 0 });
  }

  useEffect(() => {
    if (section !== 'timings') return;
    const viewport = mapViewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      applyMapTransform(mapZoomRef.current, mapPanRef.current, false);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [section]);

  useEffect(() => {
    if (section !== 'timings') return;
    const viewport = mapViewportRef.current;
    const wheelTarget = viewport?.parentElement;
    if (!viewport || !wheelTarget) return;
    const zoomWithTrackpad = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      changeMapZoom(
        (current) => current * Math.exp(-event.deltaY * 0.002),
        {
          x: event.clientX - (bounds.left + bounds.width / 2),
          y: event.clientY - (bounds.top + bounds.height / 2),
        },
      );
    };
    wheelTarget.addEventListener('wheel', zoomWithTrackpad, { passive: false });

    let pinchStart: {
      distance: number;
      zoom: number;
      panX: number;
      panY: number;
      midpointX: number;
      midpointY: number;
    } | null = null;
    let pendingTransform: { zoom: number; x: number; y: number } | null = null;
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
      if (distance <= 0) return;
      const first = event.touches[0]!;
      const second = event.touches[1]!;
      const bounds = viewport.getBoundingClientRect();
      const midpointX = (first.clientX + second.clientX) / 2 - (bounds.left + bounds.width / 2);
      const midpointY = (first.clientY + second.clientY) / 2 - (bounds.top + bounds.height / 2);
      pinchStart = {
        distance,
        zoom: mapZoomRef.current,
        panX: mapPanRef.current.x,
        panY: mapPanRef.current.y,
        midpointX,
        midpointY,
      };
      setIsMapDragging(true);
    };
    const zoomMapWithPinch = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !pinchStart) return;
      if (event.cancelable) event.preventDefault();
      const distance = touchDistance(event.touches);
      if (!distance || !pinchStart.distance) return;
      const first = event.touches[0]!;
      const second = event.touches[1]!;
      const bounds = viewport.getBoundingClientRect();
      const midpointX = (first.clientX + second.clientX) / 2 - (bounds.left + bounds.width / 2);
      const midpointY = (first.clientY + second.clientY) / 2 - (bounds.top + bounds.height / 2);
      const zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, pinchStart.zoom * distance / pinchStart.distance));
      const mapPointX = (pinchStart.midpointX - pinchStart.panX) / pinchStart.zoom;
      const mapPointY = (pinchStart.midpointY - pinchStart.panY) / pinchStart.zoom;
      const pan = clampMapPan(midpointX - mapPointX * zoom, midpointY - mapPointY * zoom, zoom);
      pendingTransform = { zoom, ...pan };
      if (zoomFrame !== null) return;
      zoomFrame = window.requestAnimationFrame(() => {
        zoomFrame = null;
        if (pendingTransform) {
          applyMapTransform(pendingTransform.zoom, pendingTransform, false);
          pendingTransform = null;
        }
      });
    };
    const endMapPinch = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchStart = null;
        setMapZoom(mapZoomRef.current);
        setIsMapDragging(false);
      }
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
        flushPendingMapPan();
        dragRef.current = null;
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
    }
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    const stationTarget = event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-station]')
      : null;
    let stationName = stationTarget?.getAttribute('data-station')?.split('|')[0] ?? null;
    if (!stationName) {
      const canvas = mapCanvasRef.current;
      const bounds = canvas?.getBoundingClientRect();
      if (canvas && bounds?.width && bounds.height) {
        const scale = bounds.width / STITCHED_MAP_WIDTH;
        const ix = (event.clientX - bounds.left) / scale;
        const iy = (event.clientY - bounds.top) / scale;
        let nearest: (typeof MAP_ANCHORS)[number] | null = null;
        let nearestDistance = Infinity;
        for (const anchor of MAP_ANCHORS) {
          const distance = Math.hypot(anchor.x - ix, anchor.y - iy) * scale;
          if (distance < nearestDistance) {
            nearest = anchor;
            nearestDistance = distance;
          }
        }
        if (nearest && nearestDistance <= 26) stationName = nearest.name;
      }
    }
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: mapPanRef.current.x,
      panY: mapPanRef.current.y,
      moved: false,
      stationName,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function flushPendingMapPan() {
    if (mapPanFrameRef.current !== null) {
      window.cancelAnimationFrame(mapPanFrameRef.current);
      mapPanFrameRef.current = null;
    }
    const pending = pendingMapPanRef.current;
    pendingMapPanRef.current = null;
    if (!pending || dragRef.current?.pointerId !== pending.pointerId) return;
    applyMapTransform(mapZoomRef.current, pending, false);
  }

  function handleMapPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const viewport = mapViewportRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !viewport) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 4) {
      if (!drag.moved) {
        drag.moved = true;
        setIsMapDragging(true);
      }
    }
    if (drag.moved) {
      const pan = clampMapPan(drag.panX + deltaX, drag.panY + deltaY, mapZoomRef.current);
      pendingMapPanRef.current = { pointerId: event.pointerId, ...pan };
      if (mapPanFrameRef.current === null) {
        mapPanFrameRef.current = window.requestAnimationFrame(() => {
          mapPanFrameRef.current = null;
          flushPendingMapPan();
        });
      }
    }
  }

  function handleMapPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') activeTouchPointersRef.current.delete(event.pointerId);
    if (dragRef.current?.pointerId === event.pointerId) flushPendingMapPan();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressMapClickRef.current = true;
      window.setTimeout(() => {
        suppressMapClickRef.current = false;
      }, 0);
    } else if (drag.stationName) {
      selectMapStation(drag.stationName);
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
      hideFooter={section === 'timings'}
    >
      <h1 className="sr-only">
        {section === 'info' ? 'Bangkok Transit Lines and Station Map' : 'Bangkok Metro Route Planner'}
      </h1>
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
        {section === 'timings' && !isOnline && (
          <span className="metro-offline-indicator" role="status" aria-live="polite">
            <WifiOff size={14} aria-hidden="true" />
            {offlineText('Offline mode')}
          </span>
        )}
      </nav>
      {section === 'timings' && (
        <div className="metro-timings-layout">
          <div className={`metro-timings-search-column${showRouteSheet ? ' has-route-sheet' : ''}`}>
            <section className="metro-timings-search" aria-label="Metro station search">
              <StationPicker
                direction="from"
                selectedStation={selectedFrom}
                onSelect={selectFromStation}
              />
              <span className="metro-timings-search__connector" aria-hidden="true" />
              <StationPicker
                direction="to"
                selectedStation={selectedTo}
                onSelect={selectToStation}
              />
            </section>
            {selectedFrom && selectedTo && selectedFrom.name !== selectedTo.name && !isOnline && (
              <p className="metro-route-data-status" role="status" aria-live="polite">
                {offlineText('The map and station search work offline. Route and fare calculations need an internet connection to check your daily limit.')}
              </p>
            )}
            {routeQuota?.pairKey === routePairKey && routeQuota.status === 'checking' && (
              <p className="metro-route-data-status" role="status" aria-live="polite">
                {offlineText('Checking your daily Metro allowance…')}
              </p>
            )}
            {routeQuota?.pairKey === routePairKey && routeQuota.status === 'error' && (
              <div className="metro-route-data-status is-error" role="alert">
                <p>{offlineText('Your daily Metro limit could not be checked. Check your connection and try again.')}</p>
                <button type="button" onClick={() => setQuotaRetry((retry) => retry + 1)}>
                  {offlineText('Retry')}
                </button>
              </div>
            )}
            {routeQuota?.pairKey === routePairKey && routeQuota.status === 'allowed'
              && !routeQuota.premium && typeof routeQuota.remaining === 'number' && (
                <p className="metro-quota-status" role="status" aria-live="polite">
                  {offlineText('You have {{0}} of {{1}} free Metro calculations left today.')
                    .replace('{{0}}', String(routeQuota.remaining))
                    .replace('{{1}}', String(routeQuota.limit ?? 5))}
                </p>
              )}
            {routeQuota?.pairKey === routePairKey && routeQuota.status === 'blocked' && (
              <div className="metro-quota-alert" role="alert">
                <p>
                  {offlineText('You’ve used all {{0}} free Metro calculations for today. Your limit resets at Bangkok midnight.')
                    .replace('{{0}}', String(routeQuota.limit ?? 5))}
                </p>
                <Link className="metro-quota-alert__link" href="/subscribe">
                  {offlineText('Get Premium for unlimited Metro calculations')}
                </Link>
              </div>
            )}
            {routeDataLoading && (
              routeQuota?.pairKey === routePairKey && routeQuota.status === 'allowed' ? (
                <p className="metro-route-data-status" role="status">Looking up the supplied route and fare…</p>
              ) : null
            )}
            {routeDataFailed && (
              <p className="metro-route-data-status is-error" role="alert">
                Route data could not be loaded. Please select the stations again.
              </p>
            )}
            {selectedFrom && selectedTo && selectedFrom.name !== selectedTo.name
              && isOnline && !routeDataLoading && !routeDataFailed && !providedRouteOptions && (
                <p className="metro-route-data-status" role="status">
                  No route entry was found for this station pair in the supplied route sheets.
                </p>
              )}
            {selectedFrom && selectedTo && !routeDataLoading && (selectedProvidedRoute || route) && (
              <section
                className={`metro-route-summary metro-route-sheet${isRouteSheetExpanded ? ' is-expanded' : ''}`}
                aria-label={`Route from ${selectedFrom.name} to ${selectedTo.name}`}
                data-testid="route-summary"
              >
                <button
                  type="button"
                  className="metro-route-sheet__toggle"
                  aria-expanded={isRouteSheetExpanded}
                  aria-controls={routeSheetContentId}
                  aria-label={`${isRouteSheetExpanded ? routeSheetLabels.collapse : routeSheetLabels.expand}: ${selectedFrom.name} → ${selectedTo.name}`}
                  onClick={handleRouteSheetClick}
                  onPointerDown={handleRouteSheetPointerDown}
                  onPointerMove={handleRouteSheetPointerMove}
                  onPointerUp={handleRouteSheetPointerEnd}
                  onPointerCancel={handleRouteSheetPointerEnd}
                >
                  <span className="metro-route-sheet__grabber" aria-hidden="true" />
                  <span className="metro-route-sheet__stations">
                    <strong>{selectedFrom.name}</strong>
                    <span aria-hidden="true">→</span>
                    <strong>{selectedTo.name}</strong>
                  </span>
                  <span
                    className="metro-route-sheet__preview-metrics"
                    aria-label={`${routeMetricLabels.distance} ${compactRouteDistance}, ${routeSheetLabels.time} ${compactRouteTime}, ${routeSheetLabels.fare} ${compactRouteFare}`}
                  >
                    <span><small>{routeMetricLabels.distance}</small><strong>{compactRouteDistance}</strong></span>
                    <span><small>{routeSheetLabels.time}</small><strong>{compactRouteTime}</strong></span>
                    <span><small>{routeSheetLabels.fare}</small><strong>{compactRouteFare}</strong></span>
                  </span>
                  <span className="metro-route-sheet__arrow" aria-hidden="true">
                    {isRouteSheetExpanded ? '↑' : '↓'}
                  </span>
                </button>
                <div className="metro-route-sheet__content" id={routeSheetContentId}>
                  <div className={`metro-route-sheet__body${displayedRouteLegs.length ? ' has-route-legs' : ''}`}>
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
                              ? `Show alternate route, ${providedRouteOptions.alternate.fareTHB} baht`
                              : `Show primary route, ${providedRouteOptions.primary.fareTHB} baht`
                          }
                          onClick={() => setRouteChoice({
                            pairKey: routePairKey,
                            choice: selectedProvidedRoute.id === 'primary' ? 'alternate' : 'primary',
                          })}
                        >
                          {selectedProvidedRoute.id === 'primary'
                            ? `Show alternate · ฿${providedRouteOptions.alternate.fareTHB}`
                            : `Show primary · ฿${providedRouteOptions.primary.fareTHB}`}
                        </button>
                      )}
                    </div>
                    {routeLegsFromStart.length > 0 && (
                      <div className="metro-route-summary__timeline">
                        <div className="metro-route-summary__row is-endpoint">
                          <span
                            className="metro-route-summary__marker"
                            style={{ backgroundColor: routeLegsFromStart[0]!.color }}
                            aria-hidden="true"
                          />
                          <span className="metro-route-summary__station">
                            <small>From</small>
                            <strong>{selectedFrom.name}</strong>
                          </span>
                        </div>
                        {routeLegsFromStart.map((leg, index) => (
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
                            style={{ backgroundColor: routeLegsFromStart[routeLegsFromStart.length - 1]!.color }}
                            aria-hidden="true"
                          />
                          <span className="metro-route-summary__station">
                            <small>To</small>
                            <strong>{selectedTo.name}</strong>
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="metro-route-sheet__details">
                      {!isOnline && (
                        <p className="metro-offline-note" role="status">
                          {offlineText('The map and station search work offline. Route and fare calculations need an internet connection to check your daily limit.')}
                        </p>
                      )}
                      {googleMetrics?.source === 'cached' && (
                        <p className="metro-offline-note" role="status">
                          {offlineText('Distance and time are from the last saved Google transit estimate.')}
                        </p>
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
                          <dd data-testid="metro-route-distance">{compactRouteDistance}</dd>
                        </div>
                        <div className="metro-route-metric">
                          <dt>{routeMetricLabels.time}</dt>
                          <dd data-testid="metro-route-time">{compactRouteTime}</dd>
                        </div>
                      </dl>
                      <div className="metro-route-fare" data-testid="metro-route-fare">
                        <div className="metro-route-fare__heading">{routeSheetLabels.adultFare}</div>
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
                    </div>
                  </div>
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
                  style={{ width: '100%', '--map-zoom': mapZoom } as CSSProperties}
                >
                    <MetroSchematicMap
                      route={route}
                      embedded
                      onStationSelect={selectMapStation}
                    />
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
                <button type="button" onClick={resetMapZoom} disabled={mapZoom === 1} aria-label="Reset map zoom">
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
        <iframe
          ref={infoGuideFrameRef}
          className="metro-info-guide-frame"
          src="/metro-info-guide.html"
          title="Bangkok Transit and Metro Guide"
          loading="eager"
          sandbox="allow-scripts"
          style={{ height: `${infoGuideHeight}px` }}
        />
      )}
    </AppShell>
  );
}
