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
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'wouter';
import { WifiOff } from 'lucide-react';
import {
  getGetSubscriptionAccessPolicyQueryKey,
  recordMetroCalculationUsage,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from './AppShell';
import { SeoFaqSection } from './SeoFaqSection';
import { useLanguage } from '../i18n/LanguageProvider';
import { mapUiTranslations } from '../i18n/templateTranslations';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import type { MetroWorkbookRoute } from '../data/metro-route-workbook';
import { trackAnalyticsFeature } from '../lib/siteAnalyticsEvents';
import { useConnectionStatus } from '../lib/connectionStatus';
import {
  buildMetroPlannerLines,
  buildMetroStationOptions,
  normalizeStationName,
  STATION_LINE_LABEL_COLORS,
  STATION_LINE_NAMES,
} from '../data/metro-station-options';
import { STITCHED_MAP_HEIGHT, STITCHED_MAP_WIDTH } from '../data/stitched-map-geometry';
import { MetroSchematicMap } from './MetroSchematicMap';
import { PremiumUnlockDialog, type LockedPremiumItem } from './PremiumUnlock';
import {
  findStitchedRoute,
  findStitchedRouteByLineGroups,
  findWorkbookRouteOnStitchedMap,
  getStationAnchor,
  isStationOnStitchedMap,
  listStationAnchors,
  type RouteEdge,
} from '../lib/stitched-map-route';
import { isSameMetroItinerary } from '../lib/metro-itinerary-alignment';
import { calculateMetroAdultFare } from '../lib/metro-fares';
import { useAuth } from '../lib/auth-client';
import './MetroSections.css';

type MetroSection = 'timings' | 'info';
type TransitLine = { name: string; color: string };
type Station = { name: string; aliases: string[]; lines: TransitLine[] };
type WorkbookMapOption = {
  data: MetroWorkbookRoute;
  route: RouteEdge[] | null;
  fareRoute: RouteEdge[] | null;
  inferred: boolean;
};
const MIN_MAP_ZOOM = 0.2;
const MAX_MAP_ZOOM = 6;

function MobileRouteSheetPlacement({ children }: { children: ReactNode }) {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  if (!isMobile || typeof document === 'undefined') return <>{children}</>;

  return createPortal(
    <div className="metro-route-sheet-portal planner-shell--metro-sections metro-timings-page">
      {children}
    </div>,
    document.body,
  );
}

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

type ViaRouteStop = { name: string; transfer?: boolean };
type ViaRouteLeg = {
  lineName: string;
  color: string;
  stops: ViaRouteStop[];
  transferAt?: string;
};

function getViaLineDetails(lineName: string, colorFallback?: string) {
  const matched = LINE_DETAILS[lineName]
    ?? Object.values(LINE_DETAILS).find((line) => line.name === lineName);
  return matched ?? { name: lineName, color: colorFallback ?? '#536579' };
}

function getWorkbookViaLegs(
  routeData: MetroWorkbookRoute,
  fromStation: string,
  toStation: string,
): ViaRouteLeg[] {
  const makeLeg = (lineName: string, startStation?: ViaRouteStop): ViaRouteLeg => {
    const line = getViaLineDetails(lineName);
    return { lineName: line.name, color: line.color, stops: startStation ? [startStation] : [] };
  };
  const legs: ViaRouteLeg[] = [];
  let currentLeg = makeLeg(routeData.fromLine, { name: fromStation });

  for (const step of routeData.intermediatePath) {
    step.stations.forEach((name, index) => {
      const isTransferStation = Boolean(
        step.transferToLine && index === step.stations.length - 1,
      );
      currentLeg.stops.push({ name, ...(isTransferStation ? { transfer: true } : {}) });
      if (isTransferStation) currentLeg.transferAt = name;
    });
    if (step.transferToLine) {
      legs.push(currentLeg);
      const transferStation = currentLeg.stops[currentLeg.stops.length - 1];
      currentLeg = makeLeg(
        step.transferToLine,
        transferStation ? { name: transferStation.name, transfer: true } : undefined,
      );
    }
  }

  const lastStop = currentLeg.stops[currentLeg.stops.length - 1];
  if (!lastStop || normalizeStationName(lastStop.name) !== normalizeStationName(toStation)) {
    currentLeg.stops.push({ name: toStation });
  }
  if (currentLeg.stops.length || !legs.length) legs.push(currentLeg);
  return legs;
}

function getMapViaLegs(
  route: RouteEdge[],
  fromStation: string,
  toStation: string,
  destinationLines: TransitLine[] = [],
): ViaRouteLeg[] {
  const legs: ViaRouteLeg[] = [];
  let currentLeg: ViaRouteLeg | null = null;

  for (const edge of route) {
    if (edge.line === 'transfer') {
      const isDifferentStationTransfer = (
        normalizeStationName(edge.from) !== normalizeStationName(edge.to)
      );
      if (isDifferentStationTransfer) {
        legs.push({
          lineName: 'Station transfer',
          color: '#607089',
          stops: [{ name: edge.from }, { name: edge.to }],
        });
      }
      if (currentLeg) {
        const lastStop = currentLeg.stops[currentLeg.stops.length - 1];
        if (lastStop && normalizeStationName(lastStop.name) === normalizeStationName(edge.from)) {
          lastStop.transfer = true;
        } else {
          currentLeg.stops.push({ name: edge.from, transfer: true });
        }
        currentLeg.transferAt = edge.from;
      }
      currentLeg = null;
      continue;
    }

    if (!currentLeg || currentLeg.lineName !== getViaLineDetails(edge.line, edge.color).name) {
      const line = getViaLineDetails(edge.line, edge.color);
      const startStation = legs.length === 0 ? fromStation : edge.from;
      currentLeg = { lineName: line.name, color: line.color, stops: [{ name: startStation }] };
      legs.push(currentLeg);
    }
    const lastStop = currentLeg.stops[currentLeg.stops.length - 1];
    if (!lastStop || normalizeStationName(lastStop.name) !== normalizeStationName(edge.to)) {
      currentLeg.stops.push({ name: edge.to });
    }
  }

  const lastEdge = route.at(-1);
  const finalLeg = legs[legs.length - 1];
  if (finalLeg && lastEdge?.line !== 'transfer') {
    const lastStop = finalLeg.stops[finalLeg.stops.length - 1];
    if (!lastStop || normalizeStationName(lastStop.name) !== normalizeStationName(toStation)) {
      finalLeg.stops.push({ name: toStation });
    }
  }
  if (
    lastEdge?.line === 'transfer'
    && normalizeStationName(lastEdge.to) === normalizeStationName(toStation)
    && normalizeStationName(lastEdge.from) === normalizeStationName(lastEdge.to)
  ) {
    const lastRailLine = [...route].reverse().find((edge) => edge.line !== 'transfer')?.line;
    const terminalLine = destinationLines.find((line) => line.name !== getViaLineDetails(lastRailLine ?? '').name);
    if (terminalLine) {
      legs.push({
        lineName: terminalLine.name,
        color: terminalLine.color,
        stops: [{ name: toStation }],
      });
    }
  }
  return legs;
}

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
    return STATIONS.filter((station) => {
      const lineNames = station.lines.map((line) => line.name);
      const label = lineNames.length ? `${station.name} (${lineNames.join(' / ')})` : station.name;
      return !term || label.toLocaleLowerCase().includes(term);
    });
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
    <div
      className={`metro-station-field metro-station-field--${direction}${selectedStation ? ' is-selected' : ''}`}
      ref={containerRef}
      style={{
        '--station-line-color': selectedStation?.lines[0]?.color ?? (direction === 'from' ? '#ce5981' : '#2522e3'),
      } as CSSProperties}
    >
      <label className="metro-station-field__label" htmlFor={`metro-${direction}-station`}>
        <span className={`metro-station-field__marker metro-station-field__marker--${direction}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${direction}-station`}
        type="search"
        value={query}
        placeholder="Choose a station"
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
              <span className="metro-station-field__option-copy">
                <strong
                  className="metro-station-field__option-name"
                  style={{ color: station.lines[0]?.color ?? '#1e293b' }}
                >
                  {station.name}
                </strong>
                {station.lines.length > 0 && (
                  <span className="metro-station-field__option-lines">
                    {station.lines.map((line) => (
                      <span
                        key={`${station.name}-${line.name}`}
                        className="metro-station-field__option-line"
                        style={{ '--station-line-color': line.color } as CSSProperties}
                      >
                        {line.name}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          )) : (
            <div className="metro-station-field__empty" role="status">
              No matching stations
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
  const subscriptionAccessPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    },
  });
  const offlineText = (source: string) => metroFieldTranslations[locale]?.[source] ?? source;
  const routeMaskId = `metro-route-reveal-${useId().replace(/:/g, '')}`;
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const mapPanRef = useRef({ x: 0, y: 0 });
  const autoFitRouteKeyRef = useRef('');
  const mapPanFrameRef = useRef<number | null>(null);
  const wheelZoomFrameRef = useRef<number | null>(null);
  const pendingWheelZoomRef = useRef<{ deltaY: number; anchor: { x: number; y: number } } | null>(null);
  const mapZoomEndTimerRef = useRef<number | null>(null);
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
  const [isMapZooming, setIsMapZooming] = useState(false);
  const [selectedFrom, setSelectedFrom] = useState<Station | null>(() => getInitialStationFromQuery('from'));
  const [selectedTo, setSelectedTo] = useState<Station | null>(() => getInitialStationFromQuery('to'));
  const connectionStatus = useConnectionStatus();
  const isOnline = connectionStatus !== 'offline';
  const infoGuideFrameRef = useRef<HTMLIFrameElement>(null);
  const [infoGuideHeight, setInfoGuideHeight] = useState(720);
  const [infoStationChoices, setInfoStationChoices] = useState<{
    from: string[];
    to: string[];
    ready: boolean;
  }>({ from: [], to: [], ready: false });
  const [workbookRouteCandidates, setWorkbookRouteCandidates] = useState<MetroWorkbookRoute[] | null>(null);
  const [workbookRouteLoading, setWorkbookRouteLoading] = useState(false);
  const [workbookRouteLoadError, setWorkbookRouteLoadError] = useState(false);
  const [workbookRouteRetry, setWorkbookRouteRetry] = useState(0);
  const [routeDataLoading, setRouteDataLoading] = useState(false);
  const [routeQuota, setRouteQuota] = useState<{
    pairKey: string;
    status: 'checking' | 'allowed' | 'blocked' | 'error';
    used?: number;
    limit?: number;
    remaining?: number | null;
    premium?: boolean;
  } | null>(null);
  const [quotaRetry, setQuotaRetry] = useState(0);
  const quotaRequestRef = useRef<{ pairKey: string; userId: string | null; requestId: string } | null>(null);
  const [isRouteSheetExpanded, setIsRouteSheetExpanded] = useState(false);
  const [expandedRouteLegs, setExpandedRouteLegs] = useState<Set<number>>(() => new Set());
  const routeSheetExpandedRef = useRef(false);
  const routeSheetGestureRef = useRef<{
    pointerId: number;
    startY: number;
    startExpanded: boolean;
    moved: boolean;
  } | null>(null);
  useEffect(() => {
    if (section !== 'info') return;
    let active = true;
    setInfoStationChoices((current) => ({ ...current, ready: false }));
    void import('../data/metro-route-workbook')
      .then(({ getMetroWorkbookStations }) => {
        if (!active) return;
        setInfoStationChoices({
          from: getMetroWorkbookStations(selectedTo?.name),
          to: getMetroWorkbookStations(selectedFrom?.name),
          ready: true,
        });
      })
      .catch(() => {
        if (!active) return;
        setInfoStationChoices({ from: [], to: [], ready: true });
      });
    return () => {
      active = false;
    };
  }, [section, selectedFrom?.name, selectedTo?.name]);
  useEffect(() => {
    let active = true;
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name) {
      setWorkbookRouteCandidates(null);
      setWorkbookRouteLoading(false);
      setWorkbookRouteLoadError(false);
      return () => {
        active = false;
      };
    }

    setWorkbookRouteCandidates(null);
    setWorkbookRouteLoading(true);
    setWorkbookRouteLoadError(false);
    void import('../data/metro-route-workbook')
      .then(({ getMetroWorkbookRouteCandidates }) => {
        if (!active) return;
        setWorkbookRouteCandidates(
          getMetroWorkbookRouteCandidates(selectedFrom.name, selectedTo.name),
        );
      })
      .catch(() => {
        if (active) setWorkbookRouteLoadError(true);
      })
      .finally(() => {
        if (active) setWorkbookRouteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedFrom?.name, selectedTo?.name, workbookRouteRetry]);
  const [mapCopyStatus, setMapCopyStatus] = useState('');
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);
  const [mapLocationPopup, setMapLocationPopup] = useState<{ text: string; x: number; y: number } | null>(null);
  const routePairKey = selectedFrom && selectedTo
    ? `${selectedFrom.name.toLocaleLowerCase()}>>${selectedTo.name.toLocaleLowerCase()}`
    : '';
  const routeQuotaAllowsPair = !isOnline || Boolean(
    routeQuota?.pairKey === routePairKey && routeQuota.status === 'allowed',
  );
  const routeSheetContentId = `${routeMaskId}-details`;
  function setRouteSheetExpanded(expanded: boolean) {
    routeSheetExpandedRef.current = expanded;
    setIsRouteSheetExpanded(expanded);
  }
  useEffect(() => {
    setRouteSheetExpanded(false);
    setExpandedRouteLegs(new Set());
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

  const hasAvailableMapRoute = Boolean(workbookRouteCandidates?.length);
  const selectedMapOption = useMemo<WorkbookMapOption | null>(() => {
    if (!workbookRouteCandidates?.length || !selectedFrom || !selectedTo || !routeQuotaAllowsPair) {
      return null;
    }
    const rankedOptions = workbookRouteCandidates.map((data) => {
      const mappedRoute = findWorkbookRouteOnStitchedMap(
        selectedFrom.name,
        selectedTo.name,
        data.fromLine,
        data.toLine,
        data.intermediatePath,
      );
      const workbookLegs = getWorkbookViaLegs(data, selectedFrom.name, selectedTo.name);
      const mappedLegs = mappedRoute?.length
        ? getMapViaLegs(mappedRoute, selectedFrom.name, selectedTo.name, selectedTo.lines)
        : [];
      const startsAtSelectedStation = Boolean(
        mappedRoute?.length
        && normalizeStationName(mappedRoute[0]!.from) === normalizeStationName(selectedFrom.name),
      );
      const endsAtSelectedStation = Boolean(
        mappedRoute?.length
        && normalizeStationName(mappedRoute.at(-1)!.to) === normalizeStationName(selectedTo.name),
      );
      const mappedItineraryMatches = Boolean(
        mappedRoute?.length
        && startsAtSelectedStation
        && endsAtSelectedStation
        && isSameMetroItinerary(workbookLegs, mappedLegs),
      );
      const routeLines = [
        data.fromLine,
        ...data.intermediatePath.flatMap((step) => step.transferToLine ? [step.transferToLine] : []),
        data.toLine,
      ].filter((line, index, lines) => index === 0 || line !== lines[index - 1]);
      const groupedRoute = mappedItineraryMatches || !routeLines.length
        ? null
        : findStitchedRouteByLineGroups(selectedFrom.name, selectedTo.name, {
          lineGroups: routeLines.map((line) => [line]),
          transferStations: Array.from({ length: Math.max(0, routeLines.length - 1) }, () => null),
        });
      const legacyRoute = mappedRoute?.length
        ? mappedRoute
        : findStitchedRoute(selectedFrom.name, selectedTo.name);
      const inferredRoute = mappedItineraryMatches
        ? null
        : groupedRoute ?? legacyRoute;
      const route = mappedItineraryMatches ? mappedRoute : inferredRoute;
      const fare = calculateMetroAdultFare(legacyRoute);
      return {
        data,
        route,
        fareRoute: legacyRoute,
        inferred: !mappedItineraryMatches && Boolean(inferredRoute?.length),
        fare: fare?.status === 'available' ? fare.total : Number.POSITIVE_INFINITY,
      };
    });
    rankedOptions.sort((left, right) => (
      left.data.transfers - right.data.transfers
      || left.fare - right.fare
      || left.data.intermediateCount - right.data.intermediateCount
      || left.data.timeMinutes - right.data.timeMinutes
      || left.data.distanceKm - right.data.distanceKm
    ));
    return rankedOptions[0] ?? null;
  }, [workbookRouteCandidates, selectedFrom?.name, selectedTo?.name, routeQuotaAllowsPair]);
  const route = selectedMapOption?.route ?? null;
  const isInferredRoute = selectedMapOption?.inferred ?? false;
  const selectedRouteData = selectedMapOption?.data ?? null;
  const mapRouteItinerary = route?.length
    ? [route[0]!.from, ...route.map((edge) => edge.to)]
      .filter((name, index, names) => index === 0 || name !== names[index - 1])
      .join(' → ')
    : '';
  const viaRouteLegs = useMemo(() => {
    if (!selectedRouteData || !route?.length) return [];
    return getMapViaLegs(
      route,
      selectedFrom?.name ?? selectedRouteData.from,
      selectedTo?.name ?? selectedRouteData.to,
      selectedTo?.lines,
    );
  }, [selectedRouteData, route, selectedFrom?.name, selectedTo?.name]);
  const viaStopCount = isInferredRoute
    ? new Set(
      viaRouteLegs.flatMap((leg) => leg.stops.map((stop) => normalizeStationName(stop.name)))
        .filter((name) => (
          name !== normalizeStationName(selectedFrom?.name ?? selectedRouteData?.from ?? '')
          && name !== normalizeStationName(selectedTo?.name ?? selectedRouteData?.to ?? '')
        )),
    ).size
    : selectedRouteData?.intermediateCount ?? 0;
  const displayedTransferCount = isInferredRoute && route
    ? route.filter((edge) => edge.line === 'transfer').length
    : selectedRouteData?.transfers ?? null;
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
    if (!route) return [];
    const lastEdge = route.at(-1);
    if (lastEdge?.line !== 'transfer'
      || normalizeStationName(lastEdge.to) !== normalizeStationName(selectedTo?.name ?? '')) {
      return verticalRouteLegs;
    }
    if (normalizeStationName(lastEdge.from) !== normalizeStationName(lastEdge.to)) {
      return [{ line: 'Station transfer', color: '#607089' }, ...verticalRouteLegs];
    }
    const lastRailLine = [...route].reverse().find((edge) => edge.line !== 'transfer')?.line;
    const terminalLine = selectedTo?.lines.find((line) => (
      line.name !== getViaLineDetails(lastRailLine ?? '').name
    ));
    if (!terminalLine) return verticalRouteLegs;
    return [{ line: terminalLine.name, color: terminalLine.color }, ...verticalRouteLegs];
  }, [route, selectedTo?.name, selectedTo?.lines, verticalRouteLegs]);
  const selectedFare = calculateMetroAdultFare(selectedMapOption?.fareRoute ?? route);
  const routeMetricLabels = {
    distance: mapUiTranslations[locale].Distance ?? 'Distance',
    time: mapUiTranslations[locale]['Estimated time'] ?? 'Estimated time',
    unavailable: metroFieldTranslations[locale]['Not provided'] ?? 'Not provided',
  };
  const routeSheetLabels = {
    time: mapUiTranslations[locale].Time ?? 'Time',
    fare: mapUiTranslations[locale].Fare ?? 'Fare',
    adultFare: mapUiTranslations[locale]['Adult one-way fare'] ?? 'Adult one-way fare',
    estimatedFare: metroFieldTranslations[locale]['Estimated fare'] ?? 'Estimated fare',
    expand: mapUiTranslations[locale]['Expand route details'] ?? 'Expand route details',
    collapse: mapUiTranslations[locale]['Collapse route details'] ?? 'Collapse route details',
  };
  const compactRouteDistance = selectedRouteData
    ? `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(selectedRouteData.distanceKm)} km`
    : routeMetricLabels.unavailable;
  const compactRouteTime = selectedRouteData
    ? `${new Intl.NumberFormat(locale).format(selectedRouteData.timeMinutes)} min`
    : routeMetricLabels.unavailable;
  const compactRouteFare = selectedFare?.status === 'available'
    ? `${selectedFare.accuracy === 'estimated' ? '~' : ''}฿${selectedFare.total}`
    : '—';
  const routeLegsFromStart = displayedRouteLegs.slice().reverse();
  const routeStartLineName = routeLegsFromStart[0]
    ? routeLegsFromStart[0].displayName
      ?? LINE_DETAILS[routeLegsFromStart[0].line]?.name
      ?? routeLegsFromStart[0].line
    : selectedRouteData?.fromLine;
  const routeEndLineName = routeLegsFromStart.length
    ? routeLegsFromStart[routeLegsFromStart.length - 1]!.displayName
      ?? LINE_DETAILS[routeLegsFromStart[routeLegsFromStart.length - 1]!.line]?.name
      ?? routeLegsFromStart[routeLegsFromStart.length - 1]!.line
    : selectedRouteData?.toLine;
  const routeStartColor = selectedFrom?.lines.find((line) => line.name === routeStartLineName)?.color
    ?? routeLegsFromStart[0]?.color
    ?? selectedFrom?.lines[0]?.color;
  const routeEndColor = selectedTo?.lines.find((line) => line.name === routeEndLineName)?.color
    ?? routeLegsFromStart[routeLegsFromStart.length - 1]?.color
    ?? selectedTo?.lines[0]?.color;
  const showRouteSheet = Boolean(
    selectedFrom && selectedTo && routeQuotaAllowsPair && !routeDataLoading
    && !workbookRouteLoading && selectedRouteData,
  );

  function postInfoGuideState() {
    infoGuideFrameRef.current?.contentWindow?.postMessage({
      type: 'metro-info-guide-planner-state',
      stations: STATIONS,
      supportedStationsFrom: infoStationChoices.from,
      supportedStationsTo: infoStationChoices.to,
      stationListsReady: infoStationChoices.ready,
      fromName: selectedFrom?.name ?? '',
      toName: selectedTo?.name ?? '',
      route: route ?? [],
      fare: selectedFare,
      estimatedFareLabel: routeSheetLabels.estimatedFare,
      distance: compactRouteDistance,
      time: compactRouteTime,
      transferCount: displayedTransferCount,
      hasWorkbookRoute: Boolean(selectedRouteData),
      routeMapAvailable: Boolean(route?.length),
      isInferredRoute,
      workbookItinerary: isInferredRoute ? mapRouteItinerary : selectedRouteData?.intermediateStations ?? '',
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
    };
    window.addEventListener('message', handleGuideMessage);
    return () => window.removeEventListener('message', handleGuideMessage);
  }, [section, selectedFrom?.name, selectedTo?.name, route, selectedFare, compactRouteDistance, compactRouteTime, infoStationChoices]);

  useEffect(() => {
    if (section === 'info') postInfoGuideState();
  }, [section, selectedFrom?.name, selectedTo?.name, route, selectedFare, compactRouteDistance, compactRouteTime, infoStationChoices]);

  useEffect(() => {
    let active = true;
    if (!selectedFrom || !selectedTo || selectedFrom.name === selectedTo.name || !hasAvailableMapRoute) {
      setRouteDataLoading(false);
      setRouteQuota(null);
      quotaRequestRef.current = null;
      return () => { active = false; };
    }

    trackAnalyticsFeature('metro_route');
    if (!isOnline) {
      setRouteDataLoading(false);
      setRouteQuota(null);
      return () => { active = false; };
    }

    if (subscriptionAccessPolicy.data?.enabled === false) {
      quotaRequestRef.current = null;
      setRouteDataLoading(false);
      setRouteQuota({
        pairKey: routePairKey,
        status: 'allowed',
        used: 0,
        limit: subscriptionAccessPolicy.data.freeLimits.metroCalculationsPerDay,
        remaining: null,
        premium: false,
      });
      return () => { active = false; };
    }

    if (!subscriptionAccessPolicy.data) {
      const isCheckingPolicy = subscriptionAccessPolicy.isLoading || subscriptionAccessPolicy.isFetching;
      setRouteDataLoading(isCheckingPolicy);
      setRouteQuota({ pairKey: routePairKey, status: isCheckingPolicy ? 'checking' : 'error' });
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

    setRouteDataLoading(true);
    setRouteQuota({ pairKey: routePairKey, status: 'checking' });
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    void recordMetroCalculationUsage({ requestId }, { signal: controller.signal })
      .then((usage) => {
        window.clearTimeout(timeoutId);
        if (!active) return;
        setRouteQuota({
          pairKey: routePairKey,
          status: usage.allowed ? 'allowed' : 'blocked',
          used: usage.used,
          limit: usage.limit,
          remaining: usage.remaining,
          premium: usage.premium,
        });
        if (!usage.allowed) {
          setLockedPremiumItem({
            title: 'Metro route and fare calculator',
            feature: 'Metro daily limit',
          });
          setRouteDataLoading(false);
          return;
        }
        setRouteDataLoading(false);
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        if (!active) return;
        setRouteQuota({ pairKey: routePairKey, status: 'error' });
        setRouteDataLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    selectedFrom,
    selectedTo,
    hasAvailableMapRoute,
    isOnline,
    routePairKey,
    quotaRetry,
    userId,
    subscriptionAccessPolicy.data,
  ]);

  function selectFromStation(station: Station | null) {
    setSelectedFrom(station);
  }

  function selectToStation(station: Station | null) {
    setSelectedTo(station);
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

  function applyMapTransform(zoom: number, pan: { x: number; y: number }, syncState = true) {
    const boundedZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
    mapZoomRef.current = boundedZoom;
    mapPanRef.current = pan;
    const canvas = mapCanvasRef.current;
    canvas?.style.setProperty('width', `${boundedZoom * 100}%`);
    canvas?.style.setProperty('--map-pan-x', `${pan.x}px`);
    canvas?.style.setProperty('--map-pan-y', `${pan.y}px`);
    if (syncState) setMapZoom(boundedZoom);
  }

  useEffect(() => {
    if (section !== 'timings' || !routePairKey || !route?.length) {
      autoFitRouteKeyRef.current = '';
      return;
    }
    if (autoFitRouteKeyRef.current === routePairKey) return;

    const frame = window.requestAnimationFrame(() => {
      const viewport = mapViewportRef.current;
      const bounds = viewport?.getBoundingClientRect();
      if (!bounds?.width || !bounds.height) return;

      const points = route.flatMap((edge) => edge.points);
      if (!points.length) return;
      const minX = Math.min(...points.map((point) => point.x));
      const maxX = Math.max(...points.map((point) => point.x));
      const minY = Math.min(...points.map((point) => point.y));
      const maxY = Math.max(...points.map((point) => point.y));
      const padding = Math.min(64, Math.max(36, Math.min(bounds.width, bounds.height) * 0.1));
      const baseWidth = bounds.width;
      const baseHeight = baseWidth * STITCHED_MAP_HEIGHT / STITCHED_MAP_WIDTH;
      const routeWidth = Math.max(1, maxX - minX);
      const routeHeight = Math.max(1, maxY - minY);
      const zoom = Math.min(
        MAX_MAP_ZOOM,
        Math.max(
          MIN_MAP_ZOOM,
          Math.min(
            (bounds.width - padding * 2) / (baseWidth * routeWidth / STITCHED_MAP_WIDTH),
            (bounds.height - padding * 2) / (baseHeight * routeHeight / STITCHED_MAP_HEIGHT),
          ),
        ),
      );
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const pan = {
        x: baseWidth * zoom * (0.5 - centerX / STITCHED_MAP_WIDTH),
        y: baseHeight * zoom * (0.5 - centerY / STITCHED_MAP_HEIGHT),
      };

      applyMapTransform(zoom, pan);
      autoFitRouteKeyRef.current = routePairKey;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [section, routePairKey, route]);

  function changeMapZoom(
    nextZoom: number | ((current: number) => number),
    anchor = { x: 0, y: 0 },
    syncState = true,
  ) {
    const currentZoom = mapZoomRef.current;
    const requestedZoom = typeof nextZoom === 'function' ? nextZoom(currentZoom) : nextZoom;
    const zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, requestedZoom));
    const pan = mapPanRef.current;
    const mapPointX = (anchor.x - pan.x) / currentZoom;
    const mapPointY = (anchor.y - pan.y) / currentZoom;
    applyMapTransform(zoom, {
      x: anchor.x - mapPointX * zoom,
      y: anchor.y - mapPointY * zoom,
    }, syncState);
  }

  function scheduleMapZoomEnd() {
    setIsMapZooming(true);
    if (mapZoomEndTimerRef.current !== null) {
      window.clearTimeout(mapZoomEndTimerRef.current);
    }
    mapZoomEndTimerRef.current = window.setTimeout(() => {
      mapZoomEndTimerRef.current = null;
      setMapZoom(mapZoomRef.current);
      setIsMapZooming(false);
    }, 120);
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
      const deltaMultiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? bounds.height
          : 1;
      const anchor = {
          x: event.clientX - (bounds.left + bounds.width / 2),
          y: event.clientY - (bounds.top + bounds.height / 2),
      };
      const pending = pendingWheelZoomRef.current;
      pendingWheelZoomRef.current = {
        deltaY: (pending?.deltaY ?? 0) + event.deltaY * deltaMultiplier,
        anchor,
      };
      scheduleMapZoomEnd();
      if (wheelZoomFrameRef.current !== null) return;
      wheelZoomFrameRef.current = window.requestAnimationFrame(() => {
        wheelZoomFrameRef.current = null;
        const queued = pendingWheelZoomRef.current;
        pendingWheelZoomRef.current = null;
        if (!queued) return;
        changeMapZoom(
          (current) => current * Math.exp(-queued.deltaY * 0.0028),
          queued.anchor,
          false,
        );
      });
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
      const pinchScale = distance / pinchStart.distance;
      const zoom = Math.max(
        MIN_MAP_ZOOM,
        Math.min(MAX_MAP_ZOOM, pinchStart.zoom * Math.pow(pinchScale, 1.15)),
      );
      const mapPointX = (pinchStart.midpointX - pinchStart.panX) / pinchStart.zoom;
      const mapPointY = (pinchStart.midpointY - pinchStart.panY) / pinchStart.zoom;
      pendingTransform = {
        zoom,
        x: midpointX - mapPointX * zoom,
        y: midpointY - mapPointY * zoom,
      };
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
      if (wheelZoomFrameRef.current !== null) {
        window.cancelAnimationFrame(wheelZoomFrameRef.current);
        wheelZoomFrameRef.current = null;
      }
      pendingWheelZoomRef.current = null;
      if (mapZoomEndTimerRef.current !== null) {
        window.clearTimeout(mapZoomEndTimerRef.current);
        mapZoomEndTimerRef.current = null;
      }
    };
  }, [section]);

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
      pendingMapPanRef.current = {
        pointerId: event.pointerId,
        x: drag.panX + deltaX,
        y: drag.panY + deltaY,
      };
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
      className={`planner-shell--metro-sections${section === 'info' ? ' metro-info-page' : ' metro-timings-page'}`}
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
            {workbookRouteLoading && (
              <p className="metro-route-data-status" role="status" data-testid="metro-route-workbook-loading">
                Loading Metro route data…
              </p>
            )}
            {workbookRouteLoadError && selectedFrom && selectedTo && (
              <div className="metro-route-data-status is-error" role="alert" data-testid="metro-route-workbook-error">
                <span>Metro route data could not load. Check your connection and try again.</span>
                <button
                  type="button"
                  onClick={() => setWorkbookRouteRetry((retry) => retry + 1)}
                  data-testid="button-retry-metro-route-data"
                >
                  Retry
                </button>
              </div>
            )}
            {routeDataLoading && (
              <p className="metro-route-data-status" role="status">Checking today’s Metro route limit…</p>
            )}
            {routeQuota?.pairKey === routePairKey && routeQuota.status === 'error' && (
              <div className="metro-route-data-status is-error" role="alert">
                <span>{offlineText('Your daily Metro limit could not be checked. Check your connection and try again.')}</span>
                <button
                  type="button"
                  onClick={() => {
                    void subscriptionAccessPolicy.refetch();
                    setQuotaRetry((retry) => retry + 1);
                  }}
                  data-testid="button-retry-metro-limit"
                >
                  {offlineText('Retry')}
                </button>
              </div>
            )}
            {routeQuota?.pairKey === routePairKey
              && routeQuota.status === 'allowed'
              && !routeQuota.premium
              && (
                <p className="metro-route-data-status" role="status" data-testid="metro-free-calculations-remaining">
                  {routeQuota.remaining === null
                    ? offlineText('Metro route and fare calculations are currently unlimited.')
                    : routeQuota.remaining === 0
                      ? offlineText('You’ve used all {{0}} free Metro calculations for today. Your limit resets at Bangkok midnight.')
                        .replace('{{0}}', String(routeQuota.limit ?? 0))
                      : offlineText('You have {{0}} of {{1}} free Metro calculations left today.')
                        .replace('{{0}}', String(routeQuota.remaining ?? 0))
                        .replace('{{1}}', String(routeQuota.limit ?? 0))}
                </p>
            )}
            {selectedFrom && selectedTo && !routeDataLoading && route && (
              <MobileRouteSheetPlacement>
              <div className="metro-route-summary-surface">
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
                    <strong style={routeStartColor ? { color: routeStartColor } : undefined}>{selectedFrom.name}</strong>
                    <span aria-hidden="true">→</span>
                    <strong style={routeEndColor ? { color: routeEndColor } : undefined}>{selectedTo.name}</strong>
                  </span>
                  <span
                    className="metro-route-sheet__preview-metrics"
                    aria-label={`${routeMetricLabels.distance} ${compactRouteDistance}, ${routeSheetLabels.time} ${compactRouteTime}, ${routeSheetLabels.fare} ${compactRouteFare}`}
                  >
                    <span className="metro-route-sheet__metric metro-route-sheet__metric--distance">
                      <small>{routeMetricLabels.distance}</small><strong>{compactRouteDistance}</strong>
                    </span>
                    <span className="metro-route-sheet__metric metro-route-sheet__metric--time">
                      <small>{routeSheetLabels.time}</small><strong>{compactRouteTime}</strong>
                    </span>
                    <span className="metro-route-sheet__metric metro-route-sheet__metric--fare">
                      <small>{routeSheetLabels.fare}</small><strong>{compactRouteFare}</strong>
                    </span>
                  </span>
                  <span className="metro-route-sheet__arrow" aria-hidden="true">
                    {isRouteSheetExpanded ? '↑' : '↓'}
                  </span>
                </button>
                <div className="metro-route-sheet__content" id={routeSheetContentId}>
                  <div className={`metro-route-sheet__body${displayedRouteLegs.length ? ' has-route-legs' : ''}`}>
                    <div className="metro-route-summary__heading-row">
                      <div className="metro-route-summary__heading">
                        {isInferredRoute
                          ? 'Map-inferred route'
                          : 'Recommended route'}
                      </div>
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
                              style={{
                                color: leg.colors?.[0] ?? leg.color,
                                ...(leg.colors && leg.colors.length > 1
                                  ? { background: `linear-gradient(to bottom, ${leg.colors.join(', ')})` }
                                  : { backgroundColor: leg.color }),
                              }}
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
                          {offlineText('Metro map, station search, routes and fares use built-in data. Live timetable updates need internet.')}
                        </p>
                      )}
                      {!route && selectedRouteData && (
                        <p className="metro-offline-note" role="status" data-testid="metro-route-map-unavailable">
                          The recommended route could not be matched to the map, so its fare cannot be calculated.
                        </p>
                      )}
                      {isInferredRoute && selectedRouteData && (
                        <p className="metro-offline-note" role="status" data-testid="metro-route-inferred">
                          The highlighted path is inferred from station connections. Fare, distance, and time may differ from that path. Station transfers are listed separately without a transfer duration.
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
                          <>
                            <strong className="metro-route-fare__total">
                              {selectedFare.accuracy === 'estimated' ? '~' : ''}฿{selectedFare.total}
                            </strong>
                            {selectedFare.accuracy === 'estimated' && (
                              <small className="metro-route-fare__accuracy">{routeSheetLabels.estimatedFare}</small>
                            )}
                          </>
                        ) : (
                          <span className="metro-route-fare__unavailable">
                            Fare unavailable
                          </span>
                        )}
                      </div>
                      {selectedRouteData && (
                        <>
                          <p className="metro-route-source-description" data-testid="metro-route-counts">
                            {displayedTransferCount ?? 0} {displayedTransferCount === 1 ? 'transfer' : 'transfers'} · {viaStopCount} intermediate {viaStopCount === 1 ? 'stop' : 'stops'}
                          </p>
                          <section className="metro-route-itinerary" data-testid="metro-route-itinerary" aria-label="Complete station sequence and transfers">
                            <div className="metro-route-itinerary__heading">
                              <strong>{isInferredRoute ? 'Map path by line' : 'Complete station sequence'}</strong>
                              <span>{viaStopCount} intermediate {viaStopCount === 1 ? 'stop' : 'stops'}</span>
                            </div>
                            <ol className="metro-route-itinerary__legs">
                              {viaRouteLegs.map((leg, index) => {
                                const expanded = expandedRouteLegs.has(index);
                                const firstStop = leg.stops[0];
                                const remainingStops = leg.stops.slice(1);
                                const lastStop = remainingStops[remainingStops.length - 1];
                                const intermediateStops = remainingStops.slice(0, -1);
                                const stopListId = `${routeMaskId}-leg-${index}-stops`;
                                const toggleExpanded = () => {
                                  setExpandedRouteLegs((current) => {
                                    const next = new Set(current);
                                    if (next.has(index)) next.delete(index);
                                    else next.add(index);
                                    return next;
                                  });
                                };
                                return (
                                  <li
                                    className="metro-route-itinerary__leg"
                                    key={`${leg.lineName}-${index}`}
                                    style={{ '--metro-route-line': leg.color } as CSSProperties}
                                  >
                                    <div className="metro-route-itinerary__line-heading">
                                      <span className="metro-route-itinerary__line-dot" aria-hidden="true" />
                                      <strong>{leg.lineName}</strong>
                                    </div>
                                    <ol className="metro-route-itinerary__stops">
                                      {firstStop && (
                                        <li className="metro-route-itinerary__stop is-start">
                                          {intermediateStops.length > 0 ? (
                                            <button
                                              type="button"
                                              className="metro-route-itinerary__stop-trigger"
                                              aria-expanded={expanded}
                                              aria-controls={stopListId}
                                              aria-label={`${expanded ? 'Hide' : 'Show'} ${intermediateStops.length} stations after ${firstStop.name}`}
                                              onClick={toggleExpanded}
                                            >
                                              <span className="metro-route-itinerary__stop-dot" aria-hidden="true" />
                                              <span className="metro-route-itinerary__stop-name">{firstStop.name}</span>
                                              <small>{expanded ? 'Hide stations' : `Show ${intermediateStops.length} stations`}</small>
                                              <span className={`metro-route-itinerary__stop-chevron${expanded ? ' is-expanded' : ''}`} aria-hidden="true">⌄</span>
                                            </button>
                                          ) : (
                                            <>
                                              <span className="metro-route-itinerary__stop-dot" aria-hidden="true" />
                                              <span className="metro-route-itinerary__stop-name">{firstStop.name}</span>
                                              <small>{index === 0 ? 'Start' : 'Transfer stop'}</small>
                                            </>
                                          )}
                                        </li>
                                      )}
                                      {intermediateStops.length > 0 && (
                                        <li
                                          className="metro-route-itinerary__continuation"
                                          id={stopListId}
                                          hidden={!expanded}
                                        >
                                          <ol className="metro-route-itinerary__stops metro-route-itinerary__stops--nested">
                                            {intermediateStops.map((stop, stopIndex) => (
                                              <li
                                                className={`metro-route-itinerary__stop${stop.transfer ? ' is-transfer' : ''}`}
                                                key={`${stop.name}-${stopIndex}`}
                                              >
                                                <span className="metro-route-itinerary__stop-dot" aria-hidden="true" />
                                                <span className="metro-route-itinerary__stop-name">{stop.name}</span>
                                                {stop.transfer && <small>Change line</small>}
                                              </li>
                                            ))}
                                          </ol>
                                        </li>
                                      )}
                                      {lastStop && (
                                        <li className={`metro-route-itinerary__stop is-end${lastStop.transfer ? ' is-transfer' : ''}`}>
                                          <span className="metro-route-itinerary__stop-dot" aria-hidden="true" />
                                          <span className="metro-route-itinerary__stop-name">{lastStop.name}</span>
                                          <small>{lastStop.transfer ? 'Change line' : index === viaRouteLegs.length - 1 ? 'Destination' : 'Next line'}</small>
                                        </li>
                                      )}
                                    </ol>
                                    {leg.transferAt && index < viaRouteLegs.length - 1 && (
                                      <div className="metro-route-itinerary__transfer">
                                        <span className="metro-route-itinerary__transfer-icon" aria-hidden="true">↕</span>
                                        <span><strong>Change at {leg.transferAt}</strong><small>Continue on</small></span>
                                        <strong
                                          className="metro-route-itinerary__next-line"
                                          style={{ '--metro-route-line': viaRouteLegs[index + 1]!.color } as CSSProperties}
                                        >
                                          {viaRouteLegs[index + 1]!.lineName}
                                        </strong>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ol>
                          </section>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                </section>
              </div>
              </MobileRouteSheetPlacement>
            )}
          </div>
          <div className="metro-timings-map-wrap">
            <div className="metro-timings-map-frame">
              <div
                className={`metro-timings-map-viewport${mapZoom > 1 ? ' is-zoomed' : ''}${mapZoom < 1 ? ' is-zoomed-out' : ''}${isMapDragging ? ' is-dragging' : ''}${isMapZooming ? ' is-zooming' : ''}`}
                ref={mapViewportRef}
                onClick={handleMapClick}
                onCopy={handleMapCopy}
                onPointerDown={handleMapPointerDown}
                onPointerMove={handleMapPointerMove}
                onPointerUp={handleMapPointerEnd}
                onPointerCancel={handleMapPointerEnd}
                role="region"
                aria-label="Bangkok transit map. Drag to move the map. Click a location to show its name. Select labels to copy. Pinch to zoom on touchscreens, or hold Control or Command while scrolling."
              >
                <div
                  className={`metro-timings-map-canvas${route ? ' has-active-route' : ''}`}
                  ref={mapCanvasRef}
                  style={{ width: `${mapZoom * 100}%` } as CSSProperties}
                >
                    <MetroSchematicMap
                      route={route}
                      embedded
                      onStationSelect={selectMapStation}
                      selectedStationNames={[selectedFrom?.name, selectedTo?.name].filter(
                        (name): name is string => Boolean(name),
                      )}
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
      <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
    </AppShell>
  );
}
