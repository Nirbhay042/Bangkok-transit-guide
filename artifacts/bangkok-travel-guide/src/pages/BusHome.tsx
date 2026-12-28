import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLocation, useSearch } from 'wouter';
import { recordMetroCalculationUsage } from '@workspace/api-client-react';
import {
  ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpDown, ArrowUpRight, BusFront,
  ChevronDown, ChevronRight, CircleHelp, FileText, LockKeyhole, MapPin, Search, X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PremiumUnlockDialog, type LockedPremiumItem } from '../components/PremiumUnlock';
import { busRoutePath } from '../lib/bus-seo';
import { goBackOrFallback } from '../lib/bus-navigation';
import busRouteDataUrl from '../data/bangkok-bus-routes-public.json?url';
import './BusHome.css';

type BusStop = { direction: string; sequence: number; name: string };
type BusSummary = {
  displayName: string; alternateNumber: string; operator: string; fareNote: string; routeType: string;
  frequent: boolean | null; operatingHours: string; inboundStopCount: number; outboundStopCount: number;
  totalStopCount: number; inboundRoute: string; outboundRoute: string;
};
type BusRoute = { code: string; summary: BusSummary | null; stops: BusStop[] };
type BusDirectoryStop = { name: string; routeCodes: string[]; latitude?: number; longitude?: number };
type BusStopGroup = {
  name: string;
  entries: { route: BusRoute; stop: BusStop }[];
  directoryRouteCodes: string[];
  directoryAliases: string[];
  latitude?: number;
  longitude?: number;
  hasDirectoryRecord: boolean;
};
type GuideRow = { topic: string; value: string; notes: string };
type BusData = {
  directoryCount: number; summaryCount: number; routes: BusRoute[]; directoryStops?: BusDirectoryStop[]; operatorGuideRows: GuideRow[];
};
type GuideGroup = { title: string; rows: GuideRow[] };
type Match = { route: BusRoute; direction: string; fromStop: BusStop; toStop: BusStop };
type RecentSearchHistory = { fromStops: string[]; toStops: string[]; busNumbers: string[] };
type BusNumberSuggestion = { kind: 'recent'; value: string } | { kind: 'route'; route: BusRoute };
type View = 'home' | 'routes' | 'stops' | 'fares' | 'results';
type FareTab = 'fares' | 'operators' | 'tickets' | 'notes';
type StopPicker = 'from' | 'to' | null;
type BusQuotaState = {
  requestId: string;
  status: 'checking' | 'allowed' | 'blocked' | 'error';
  used?: number;
  limit?: number;
  remaining?: number | null;
  premium?: boolean;
};
const RECENT_SEARCH_STORAGE_KEY = 'bangkok-bus-recent-searches-v1';
const MAX_RECENT_SEARCHES = 6;
const notListed = (value: string | number | null | undefined) =>
  value === null || value === undefined || String(value).trim() === '' ? 'Not listed' : String(value);
const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ').trim();
const emptyRecentSearchHistory = (): RecentSearchHistory => ({ fromStops: [], toStops: [], busNumbers: [] });
function readRecentSearchHistory(): RecentSearchHistory {
  try {
    const stored = window.localStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
    if (!stored) return emptyRecentSearchHistory();
    const parsed = JSON.parse(stored) as Partial<RecentSearchHistory>;
    return {
      fromStops: Array.isArray(parsed.fromStops) ? parsed.fromStops.filter((value): value is string => typeof value === 'string').slice(0, MAX_RECENT_SEARCHES) : [],
      toStops: Array.isArray(parsed.toStops) ? parsed.toStops.filter((value): value is string => typeof value === 'string').slice(0, MAX_RECENT_SEARCHES) : [],
      busNumbers: Array.isArray(parsed.busNumbers) ? parsed.busNumbers.filter((value): value is string => typeof value === 'string').slice(0, MAX_RECENT_SEARCHES) : [],
    };
  } catch {
    return emptyRecentSearchHistory();
  }
}
function addRecentSearches(existing: string[], newest: string[]) {
  const seen = new Set<string>();
  return [...newest, ...existing].filter((value) => {
    const key = value.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_RECENT_SEARCHES);
}
const routeName = (route: BusRoute) => route.summary?.displayName || `Bus line ${route.code}`;
const routeAlternateNumber = (route: BusRoute) => {
  const alternate = route.summary?.alternateNumber?.trim();
  return alternate && alternate !== '-' && !/^(not listed|unspecified)$/i.test(alternate) ? alternate : undefined;
};
const routeNumberIdentifiers = (route: BusRoute) => {
  const alternate = routeAlternateNumber(route);
  return [route.code, alternate, alternate ? `${route.code} (${alternate})` : undefined].filter(
    (value): value is string => Boolean(value),
  );
};
const fullRouteNumber = (route: BusRoute) => {
  const alternate = routeAlternateNumber(route);
  return alternate ? `${route.code} (${alternate})` : route.code;
};
const directionSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function groupGuideRows(rows: GuideRow[]): GuideGroup[] {
  const groups: GuideGroup[] = [];
  for (const row of rows) {
    const heading = row.topic.match(/^\d+\.\s*(.+)$/);
    if (heading) groups.push({ title: heading[1], rows: [] });
    else groups.at(-1)?.rows.push(row);
  }
  return groups;
}

function RouteCard({ route, onOpen }: { route: BusRoute; onOpen: (route: BusRoute) => void }) {
  const summary = route.summary;
  const routePreview = summary?.inboundRoute || summary?.outboundRoute;
  return <article className="btg-route-card" data-testid={`card-route-${route.code}`}>
    <button className="btg-route-card__open" type="button" onClick={() => onOpen(route)} data-testid={`button-open-route-${route.code}`}>
      <span className="btg-route-card__top"><b>{route.code}</b>{summary?.frequent && <span>Frequent</span>}</span>
      <strong>{routeName(route)}</strong>
      <span className="btg-route-card__meta">{notListed(summary?.alternateNumber)} <i /> {notListed(summary?.operator)}</span>
      {routePreview && <span className="btg-route-card__line"><span>{routePreview}</span></span>}
      <span className="btg-route-card__foot">View route details <ArrowUpRight size={15} /></span>
    </button>
  </article>;
}

function DirectoryRouteCard({ route, onOpen }: { route: BusRoute; onOpen: (route: BusRoute) => void }) {
  const summary = route.summary;
  const endpoint = summary?.inboundRoute || summary?.outboundRoute;
  const metadata = [
    summary?.operator === 'Unspecified' ? 'Operator not listed' : summary?.operator,
    summary?.operatingHours,
    summary?.totalStopCount ? `${summary.totalStopCount} stops listed` : undefined,
  ].filter(Boolean);

  return <article className="btg-directory-route" data-testid={`card-route-${route.code}`}>
    <button className="btg-directory-route__open" type="button" onClick={() => onOpen(route)} data-testid={`button-open-route-${route.code}`}>
      <span className="btg-directory-route__icon" aria-hidden="true"><BusFront size={20} /></span>
      <span className="btg-directory-route__copy">
        <span className="btg-directory-route__title">
          <strong>{routeName(route)}</strong>
          {summary?.frequent && <span className="btg-directory-route__frequent">Frequent</span>}
        </span>
        <span className="btg-directory-route__endpoint">{endpoint || 'Route endpoints not listed'}</span>
        {metadata.length > 0 && <span className="btg-directory-route__meta">{metadata.join(' · ')}</span>}
      </span>
      {summary?.routeType && <span className="btg-directory-route__type">{summary.routeType}</span>}
      <ChevronRight className="btg-directory-route__chevron" size={18} aria-hidden="true" />
    </button>
  </article>;
}

export default function BusHome() {
  const [location, setLocation] = useLocation();
  const search = useSearch();
  const [data, setData] = useState<BusData | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<View>(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/bus/routes') return 'routes';
    if (path === '/bus/stops') return 'stops';
    if (path === '/bus/fares') return 'fares';
    if (path === '/bus/search') return 'results';
    return 'home';
  });
  const [searchMode, setSearchMode] = useState<'journey' | 'number'>('journey');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openStopPicker, setOpenStopPicker] = useState<StopPicker>(null);
  const [activeStopOptionIndex, setActiveStopOptionIndex] = useState(-1);
  const [journey, setJourney] = useState<{ from: string; to: string } | null>(null);
  const [journeyError, setJourneyError] = useState('');
  const [busQuota, setBusQuota] = useState<BusQuotaState | null>(null);
  const [quotaRetry, setQuotaRetry] = useState(0);
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);
  const [busNumber, setBusNumber] = useState('');
  const [busNumberError, setBusNumberError] = useState('');
  const [openBusNumberPicker, setOpenBusNumberPicker] = useState(false);
  const [activeBusNumberOptionIndex, setActiveBusNumberOptionIndex] = useState(-1);
  const [routeQuery, setRouteQuery] = useState('');
  const [recentSearchHistory, setRecentSearchHistory] = useState(readRecentSearchHistory);
  const [operator, setOperator] = useState('All operators');
  const [routeType, setRouteType] = useState('All route types');
  const [fareTab, setFareTab] = useState<FareTab>('fares');
  const [homeFareTab, setHomeFareTab] = useState<FareTab>('fares');
  const [routePage, setRoutePage] = useState(1);
  const [stopQuery, setStopQuery] = useState('');
  const [stopPage, setStopPage] = useState(1);
  const [selectedStop, setSelectedStop] = useState('');
  const selectedStopPanelRef = useRef<HTMLElement | null>(null);
  const searchQuery = new URLSearchParams(search).get('query') ?? '';
  const currentPath = location.split('?')[0].replace(/\/+$/, '');
  const currentUrlParams = new URLSearchParams(search);
  const activeUsageId = currentUrlParams.get('usageId');
  const currentBusQuota = activeUsageId && busQuota?.requestId === activeUsageId ? busQuota : null;
  const isBusJourneySearch = currentPath === '/bus/search'
    && Boolean(currentUrlParams.get('from') && currentUrlParams.get('to'));
  const isBusNumberSearch = currentPath === '/bus/routes' && Boolean(searchQuery.trim());
  const pageSize = 24;

  useEffect(() => {
    const path = location.split('?')[0].replace(/\/+$/, '');
    if (path === '/bus/routes') setView('routes');
    else if (path === '/bus/stops') setView('stops');
    else if (path === '/bus/fares') setView('fares');
    else if (path === '/bus/search') setView('results');
    else setView('home');
  }, [location]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(recentSearchHistory));
    } catch {
      // Search remains usable when browser storage is unavailable.
    }
  }, [recentSearchHistory]);

  useEffect(() => {
    if (view !== 'results') return;
    const params = new URLSearchParams(search);
    const origin = params.get('from');
    const destination = params.get('to');
    const query = params.get('query');
    if (origin && destination) {
      setJourney(null);
      setJourneyError('');
      setFrom(origin);
      setTo(destination);
    } else if (query) {
      setRouteQuery(query);
      setRoutePage(1);
      setView('routes');
      setLocation(`/bus/routes?query=${encodeURIComponent(query)}`);
    }
  }, [search, view]);

  useEffect(() => {
    const path = location.split('?')[0].replace(/\/+$/, '');
    const params = new URLSearchParams(search);
    const origin = path === '/bus/search' ? params.get('from') : null;
    const destination = path === '/bus/search' ? params.get('to') : null;
    const isJourneySearch = Boolean(origin && destination);
    const isNumberSearch = path === '/bus/routes' && Boolean(params.get('query')?.trim());
    if (!isJourneySearch && !isNumberSearch) return;

    let requestId = params.get('usageId');
    if (!requestId) {
      requestId = window.crypto.randomUUID();
      params.set('usageId', requestId);
      const query = params.toString();
      setLocation(`${path}?${query}`, { replace: true });
      return;
    }

    let active = true;
    const controller = new AbortController();
    setBusQuota({ requestId, status: 'checking' });
    if (isJourneySearch) setJourney(null);

    void recordMetroCalculationUsage(
      { requestId, feature: 'bus' },
      { signal: controller.signal },
    ).then((usage) => {
      if (!active) return;
      setBusQuota({
        requestId,
        status: usage.allowed ? 'allowed' : 'blocked',
        used: usage.used,
        limit: usage.limit,
        remaining: usage.remaining,
        premium: usage.premium,
      });
      if (isJourneySearch && usage.allowed) {
        setJourney({ from: origin!, to: destination! });
        setJourneyError('');
      } else if (isJourneySearch) {
        setJourney(null);
      }
      if (!usage.allowed) {
        setLockedPremiumItem({
          title: isJourneySearch ? 'Bus journey search' : 'Bus route search',
          feature: 'Bus daily limit',
        });
      }
    }).catch(() => {
      if (!active) return;
      setBusQuota({ requestId, status: 'error' });
      if (isJourneySearch) {
        setJourney(null);
        setJourneyError('The daily bus search limit could not be checked. Connect to the internet and try again.');
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [location, quotaRetry, search, setLocation]);

  useEffect(() => {
    let cancelled = false;
    setData(null); setError('');
    fetch(busRouteDataUrl).then((response) => {
      if (!response.ok) throw new Error('Data could not be loaded');
      return response.json() as Promise<BusData>;
    }).then((payload) => {
      if (!Array.isArray(payload.routes) || !Array.isArray(payload.operatorGuideRows)
        || (payload.directoryStops !== undefined && !Array.isArray(payload.directoryStops))) {
        throw new Error('Unexpected data format');
      }
      if (!cancelled) setData(payload);
    }).catch(() => { if (!cancelled) setError('The bus directory could not be loaded. Please try again.'); });
    return () => { cancelled = true; };
  }, [retry]);

  const routeStops = useMemo(() => {
    const groups = new Map<string, { name: string; entries: { route: BusRoute; stop: BusStop }[] }>();
    for (const route of data?.routes ?? []) for (const stop of route.stops) {
      const key = stop.name;
      const group = groups.get(key) ?? { name: stop.name, entries: [] };
      group.entries.push({ route, stop });
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [data]);
  const stops = useMemo(() => {
    const groups: BusStopGroup[] = routeStops.map((group) => ({
      ...group,
      directoryRouteCodes: [],
      directoryAliases: [],
      hasDirectoryRecord: false,
    }));
    const byNormalizedName = new Map<string, BusStopGroup>();
    for (const group of groups) {
      const key = normalize(group.name);
      if (!byNormalizedName.has(key)) byNormalizedName.set(key, group);
    }
    for (const record of data?.directoryStops ?? []) {
      const key = normalize(record.name);
      const existing = byNormalizedName.get(key);
      if (existing) {
        existing.hasDirectoryRecord = true;
        if (record.name !== existing.name && !existing.directoryAliases.includes(record.name)) {
          existing.directoryAliases.push(record.name);
        }
        existing.directoryRouteCodes = [...new Set([...existing.directoryRouteCodes, ...record.routeCodes])];
        if (existing.latitude === undefined && record.latitude !== undefined) existing.latitude = record.latitude;
        if (existing.longitude === undefined && record.longitude !== undefined) existing.longitude = record.longitude;
        continue;
      }
      const group: BusStopGroup = {
        name: record.name,
        entries: [],
        directoryRouteCodes: [...new Set(record.routeCodes)],
        directoryAliases: [],
        latitude: record.latitude,
        longitude: record.longitude,
        hasDirectoryRecord: true,
      };
      groups.push(group);
      byNormalizedName.set(key, group);
    }
    return groups.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [data, routeStops]);
  const recentFromStopNames = useMemo(() => new Set(recentSearchHistory.fromStops.map(normalize)), [recentSearchHistory.fromStops]);
  const recentToStopNames = useMemo(() => new Set(recentSearchHistory.toStops.map(normalize)), [recentSearchHistory.toStops]);
  const fromStopSuggestions = useMemo(() => {
    const query = normalize(from);
    const matching = routeStops.filter((stop) => !query || normalize(stop.name).includes(query));
    const byName = new Map(matching.map((stop) => [normalize(stop.name), stop]));
    const recent = recentSearchHistory.fromStops.map((name) => byName.get(normalize(name))).filter((stop) => stop !== undefined);
    const recentKeys = new Set(recent.map((stop) => normalize(stop.name)));
    return [...recent, ...matching.filter((stop) => !recentKeys.has(normalize(stop.name)))].slice(0, 8);
  }, [from, recentSearchHistory.fromStops, routeStops]);
  const toStopSuggestions = useMemo(() => {
    const query = normalize(to);
    const matching = routeStops.filter((stop) => !query || normalize(stop.name).includes(query));
    const byName = new Map(matching.map((stop) => [normalize(stop.name), stop]));
    const recent = recentSearchHistory.toStops.map((name) => byName.get(normalize(name))).filter((stop) => stop !== undefined);
    const recentKeys = new Set(recent.map((stop) => normalize(stop.name)));
    return [...recent, ...matching.filter((stop) => !recentKeys.has(normalize(stop.name)))].slice(0, 8);
  }, [recentSearchHistory.toStops, routeStops, to]);
  const busNumberSuggestions = useMemo<BusNumberSuggestion[]>(() => {
    const query = busNumber.trim().toLocaleLowerCase();
    const routes = data?.routes ?? [];
    const recent = recentSearchHistory.busNumbers
      .filter((value) => !query || value.toLocaleLowerCase().includes(query))
      .slice(0, 6);
    const exactRecentRouteCodes = new Set(routes
      .filter((route) => recent.some((value) => routeNumberIdentifiers(route)
        .some((number) => number.toLocaleLowerCase() === value.toLocaleLowerCase())))
      .map((route) => route.code));
    const matchingRoutes = routes
      .filter((route) => !query || routeNumberIdentifiers(route)
        .some((number) => number.toLocaleLowerCase().includes(query)))
      .filter((route) => !exactRecentRouteCodes.has(route.code));
    const orderedRoutes = query
      ? matchingRoutes
      : [...matchingRoutes].sort((a, b) => Number(Boolean(b.summary?.frequent)) - Number(Boolean(a.summary?.frequent)));
    const options: BusNumberSuggestion[] = [
      ...recent.map((value): BusNumberSuggestion => ({ kind: 'recent', value })),
      ...orderedRoutes.slice(0, Math.max(0, 8 - recent.length)).map((route): BusNumberSuggestion => ({ kind: 'route', route })),
    ];
    return options.slice(0, 8);
  }, [busNumber, data, recentSearchHistory.busNumbers]);
  const matches = useMemo<Match[]>(() => {
    if (!journey || !data) return [];
    const a = normalize(journey.from); const b = normalize(journey.to);
    const found: Match[] = [];
    for (const route of data.routes) {
      const directions = [...new Set(route.stops.map((stop) => stop.direction))];
      for (const direction of directions) {
        const ordered = route.stops.filter((stop) => stop.direction === direction).slice().sort((x, y) => x.sequence - y.sequence);
        for (const origin of ordered) {
          if (normalize(origin.name) !== a) continue;
          const destination = ordered.find((stop) => normalize(stop.name) === b && stop.sequence > origin.sequence);
          if (destination) { found.push({ route, direction, fromStop: origin, toStop: destination }); break; }
        }
      }
    }
    return found;
  }, [journey, data]);
  const filteredRoutes = useMemo(() => {
    const query = routeQuery.trim().toLocaleLowerCase();
    return (data?.routes ?? []).filter((route) => {
      const summary = route.summary;
      const queryMatch = !query || [route.code, summary?.alternateNumber, summary?.displayName, summary?.operator]
        .some((field) => field?.toLocaleLowerCase().includes(query));
      const operatorMatch = operator === 'All operators' || (operator === 'Operator not listed'
        ? !summary || !summary.operator.trim() || summary.operator === 'Unspecified' : summary?.operator === operator);
      return queryMatch && operatorMatch && (routeType === 'All route types' || summary?.routeType === routeType);
    });
  }, [data, routeQuery, operator, routeType]);
  const numberResults = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return (data?.routes ?? []).filter((route) => !query
      || routeNumberIdentifiers(route).some((number) => number.toLocaleLowerCase().includes(query)));
  }, [data, searchQuery]);
  const filteredStops = useMemo(() => {
    const query = normalize(stopQuery);
    return stops.filter((group) => !query || normalize(group.name).includes(query)
      || group.directoryRouteCodes.some((code) => code.toLowerCase().includes(query))
      || group.entries.some(({ route, stop }) => route.code.toLowerCase().includes(query) || stop.direction.toLowerCase().includes(query)));
  }, [stops, stopQuery]);
  const guideGroups = useMemo(() => groupGuideRows(data?.operatorGuideRows ?? []), [data]);

  const go = (next: View, replace = false) => {
    const paths: Record<View, string> = { home: '/bus', routes: '/bus/routes', stops: '/bus/stops', fares: '/bus/fares', results: '/bus/search' };
    setView(next);
    setLocation(paths[next], { replace });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const goBack = () => goBackOrFallback(setLocation, () => go('home', true));
  const selectStop = (name: string) => {
    setSelectedStop(name);
    if (!window.matchMedia('(max-width: 900px)').matches) return;

    window.requestAnimationFrame(() => {
      const panel = selectedStopPanelRef.current;
      if (!panel) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      panel.scrollIntoView({ behavior, block: 'start' });
    });
  };
  const scrollToHomeFares = () => {
    setHomeFareTab('fares');
    const target = document.getElementById('btg-home-fares');
    if (!target) return;
    const topOffset = window.matchMedia('(max-width: 650px)').matches ? 14 : 88;
    const top = target.getBoundingClientRect().top + window.scrollY - topOffset;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top, behavior });
  };
  const chooseStop = (direction: Exclude<StopPicker, null>, name: string) => {
    if (direction === 'from') setFrom(name);
    else setTo(name);
    setOpenStopPicker(null);
    setActiveStopOptionIndex(-1);
    setJourneyError('');
  };
  const chooseBusNumber = (suggestion: BusNumberSuggestion) => {
    setBusNumber(suggestion.kind === 'recent' ? suggestion.value : fullRouteNumber(suggestion.route));
    setOpenBusNumberPicker(false);
    setActiveBusNumberOptionIndex(-1);
    setBusNumberError('');
  };
  const clearStop = (direction: Exclude<StopPicker, null>) => {
    if (direction === 'from') setFrom('');
    else setTo('');
    setOpenStopPicker(direction);
    setActiveStopOptionIndex(-1);
    setJourneyError('');
    document.getElementById(`btg-stop-${direction}`)?.focus();
  };
  const swapStops = () => {
    setFrom(to);
    setTo(from);
    setOpenStopPicker(null);
    setActiveStopOptionIndex(-1);
    setJourneyError('');
  };
  const handleStopPickerKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    direction: Exclude<StopPicker, null>,
    suggestions: typeof routeStops,
    query: string,
  ) => {
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault();
      setOpenStopPicker(direction);
      setActiveStopOptionIndex((index) => Math.min(index + 1, suggestions.length - 1));
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault();
      setOpenStopPicker(direction);
      setActiveStopOptionIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && openStopPicker === direction && suggestions.length) {
      const exactIndex = suggestions.findIndex((stop) => normalize(stop.name) === normalize(query));
      const selectedIndex = activeStopOptionIndex >= 0 ? activeStopOptionIndex : exactIndex;
      if (selectedIndex >= 0) {
        event.preventDefault();
        chooseStop(direction, suggestions[selectedIndex]!.name);
      }
    } else if (event.key === 'Escape') {
      setOpenStopPicker(null);
      setActiveStopOptionIndex(-1);
    }
  };
  const handleBusNumberPickerKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && busNumberSuggestions.length) {
      event.preventDefault();
      setOpenBusNumberPicker(true);
      setActiveBusNumberOptionIndex((index) => Math.min(index + 1, busNumberSuggestions.length - 1));
    } else if (event.key === 'ArrowUp' && busNumberSuggestions.length) {
      event.preventDefault();
      setOpenBusNumberPicker(true);
      setActiveBusNumberOptionIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && openBusNumberPicker && activeBusNumberOptionIndex >= 0) {
      event.preventDefault();
      const suggestion = busNumberSuggestions[activeBusNumberOptionIndex];
      if (suggestion) chooseBusNumber(suggestion);
    } else if (event.key === 'Escape') {
      setOpenBusNumberPicker(false);
      setActiveBusNumberOptionIndex(-1);
    }
  };
  const openRoute = (route: BusRoute, highlightStops: string[] = []) => {
    const query = new URLSearchParams();
    for (const name of highlightStops) if (name.trim()) query.append('highlight', name.trim());
    const queryString = query.toString();
    setLocation(`${busRoutePath(route.code)}${queryString ? `?${queryString}` : ''}`);
  };
  const submitJourney = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setJourneyError('');
    const origin = routeStops.find((entry) => normalize(entry.name) === normalize(from));
    const destination = routeStops.find((entry) => normalize(entry.name) === normalize(to));
    if (!origin || !destination) { setJourney(null); setJourneyError('Choose both stop names from the suggestions.'); return; }
    if (normalize(origin.name) === normalize(destination.name)) { setJourney(null); setJourneyError('Choose two different stops.'); return; }
    setRecentSearchHistory((history) => ({
      ...history,
      fromStops: addRecentSearches(history.fromStops, [origin.name]),
      toStops: addRecentSearches(history.toStops, [destination.name]),
    }));
    setLocation(`/bus/search?from=${encodeURIComponent(origin.name)}&to=${encodeURIComponent(destination.name)}&usageId=${window.crypto.randomUUID()}`);
    setView('results');
  };
  const submitBusNumber = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOpenBusNumberPicker(false);
    setActiveBusNumberOptionIndex(-1);
    const query = busNumber.trim();
    if (!query) { setBusNumberError('Enter a bus number or alternate number.'); return; }
    setBusNumberError('');
    setRecentSearchHistory((history) => ({
      ...history,
      busNumbers: addRecentSearches(history.busNumbers, [query]),
    }));
    setRouteQuery(query); setOperator('All operators'); setRouteType('All route types'); setRoutePage(1);
    setLocation(`/bus/routes?query=${encodeURIComponent(query)}&usageId=${window.crypto.randomUUID()}`);
    setView('routes');
  };
  const visibleRoutes = filteredRoutes.slice(0, routePage * pageSize);
  const visibleNumberResults = numberResults.slice(0, routePage * pageSize);
  const visibleStops = filteredStops.slice(0, stopPage * pageSize);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const currentPath = location.split('?')[0].replace(/\/+$/, '');
    if (currentPath === '/bus/stops') {
      setStopQuery(params.get('stop') ?? '');
      setStopPage(1);
      setSelectedStop('');
    } else if (currentPath === '/bus/routes') {
      const legacyPlace = params.get('place');
      if (legacyPlace) {
        setLocation(`/bus/stops?stop=${encodeURIComponent(legacyPlace)}`);
        return;
      }
      setRouteQuery(params.get('query') ?? '');
      setRoutePage(1);
    }
  }, [location, search, setLocation]);

  useEffect(() => {
    if (!filteredStops.length) {
      if (selectedStop) setSelectedStop('');
      return;
    }
    if (!filteredStops.some((stop) => stop.name === selectedStop)) setSelectedStop(filteredStops[0].name);
  }, [filteredStops, selectedStop]);

  if (!data) return <AppShell eyebrow="Bangkok buses" title="" hideHeading className="bus-page-shell">
    <div className="btg-bus"><div className={`btg-state${error ? ' is-error' : ' is-loading'}`} role={error ? 'alert' : 'status'}>
      <span className="btg-kicker">{error ? 'Directory unavailable' : 'Loading bus routes'}</span><h1>{error ? 'Bus information did not load' : 'Loading the route directory'}</h1>
      <p>{error || 'Preparing route summaries, ordered stops and the operator guide.'}</p>
      {error && <button type="button" className="btg-button btg-button--outline" onClick={() => setRetry((value) => value + 1)} data-testid="button-retry-bus-data">Try again</button>}
    </div></div>
  </AppShell>;

  const routeTypes = [...new Set(data.routes.map((route) => route.summary?.routeType).filter((value): value is string => Boolean(value)))].sort();
  const operators = [...new Set(data.routes.map((route) => route.summary?.operator).filter((value): value is string => Boolean(value) && value !== 'Unspecified'))].sort();
  const networkOverview = guideGroups.find((group) => group.title.includes('DATASET SUMMARY'));
  const operatorGuide = guideGroups.filter((group) => /BMTA|THAI SMILE BUS|GENERAL BUS GUIDE/i.test(group.title));
  const homeFareGroups = operatorGuide.filter((group) => /BMTA|THAI SMILE BUS/i.test(group.title));
  const homeOperatorCards = homeFareGroups.map((group) => {
    const isBmta = group.title.includes('BMTA');
    const operatorRow = group.rows.find((row) => /operator type/i.test(row.topic));
    return {
      name: isBmta ? 'BMTA' : 'Thai Smile Bus',
      mark: isBmta ? 'BMTA' : 'TSB',
      type: operatorRow?.value ?? '',
      details: operatorRow?.notes ?? '',
    };
  });
  const homeFareRows = homeFareGroups.flatMap((group) => {
    const operator = group.title.includes('BMTA') ? 'BMTA' : 'Thai Smile Bus';
    return group.rows.filter((row) => /fare|baht|cap/i.test(row.topic))
      .map((row) => ({ ...row, operator }));
  });
  const homeTicketRows = homeFareGroups.flatMap((group) => {
    const operator = group.title.includes('BMTA') ? 'BMTA' : 'Thai Smile Bus';
    return group.rows.filter((row) => /ticket|advance|pass|card/i.test(row.topic))
      .map((row) => ({ ...row, operator }));
  });
  const homeFareLabel = (topic: string) => ({
    'Regular Bus Fare': 'Regular bus fare',
    'Air-Conditioned (AC) Bus Fare': 'Air-conditioned bus fare',
    'Single Journey Fare': 'Single journey fare',
    'Daily Maximum Fare Cap (Bus)': 'Daily bus fare cap',
    'Daily Maximum Fare Cap (Bus + Boat)': 'Daily bus + boat cap',
    'Weekly Advance Ticket (Regular)': 'Weekly regular pass',
    'Weekly Advance Ticket (AC)': 'Weekly air-conditioned pass',
    'Monthly Advance Ticket (Regular)': 'Monthly regular pass',
    'Monthly Advance Ticket (AC)': 'Monthly air-conditioned pass',
  }[topic] ?? topic);
  const homeFareNote = (topic: string, note: string) => ({
    'Regular Bus Fare': 'Buy a cash ticket from the conductor on board.',
    'Air-Conditioned (AC) Bus Fare': 'The fare depends on distance. Pay on board.',
    'Single Journey Fare': 'The fare depends on distance.',
    'Daily Maximum Fare Cap (Bus)': 'The daily limit applies to Thai Smile Bus rides.',
    'Daily Maximum Fare Cap (Bus + Boat)': 'The daily limit includes Thai Smile Bus and boat rides.',
    'Weekly Advance Ticket (Regular)': 'Unlimited travel on regular buses for one week.',
    'Weekly Advance Ticket (AC)': 'Unlimited travel on air-conditioned buses for one week.',
    'Monthly Advance Ticket (Regular)': 'Unlimited travel on regular buses for one month.',
    'Monthly Advance Ticket (AC)': 'Unlimited travel on air-conditioned buses for one month.',
    'HOP Card': 'Tap when boarding and getting off. Top up through a banking app.',
  }[topic] ?? note);
  const fareTabs: { id: FareTab; label: string }[] = [
    { id: 'fares', label: 'Fare Guide' },
    { id: 'operators', label: 'Operators' },
    { id: 'tickets', label: 'Ticket Info' },
    { id: 'notes', label: 'Important Notes' },
  ];
  const visibleFareGroups = operatorGuide.map((group) => ({
    ...group,
    rows: group.rows.filter((row) => {
      if (fareTab === 'fares') return /fare|baht|cap/i.test(row.topic);
      if (fareTab === 'operators') return /operator type/i.test(row.topic);
      if (fareTab === 'tickets') return /ticket|advance|pass|card/i.test(row.topic);
      return !/fare|baht|cap|operator type|ticket|advance|pass|card/i.test(row.topic);
    }),
  })).filter((group) => group.rows.length > 0);
  const fareOperatorCards = operatorGuide
    .filter((group) => /BMTA|THAI SMILE BUS/i.test(group.title))
    .map((group) => {
      const operatorRow = group.rows.find((row) => /operator type/i.test(row.topic));
      return {
        name: group.title.includes('BMTA') ? 'BMTA' : 'Thai Smile Bus',
        mark: group.title.includes('BMTA') ? 'BMTA' : 'TSB',
        routeCount: data.routes.filter((route) => route.summary?.operator === (group.title.includes('BMTA') ? 'BMTA' : 'TSB')).length,
      type: operatorRow?.value.startsWith('Public governmental')
        ? 'Public bus operator'
        : operatorRow?.value ?? '',
      details: operatorRow?.notes.replace('Overview states ', '').replace('~', 'about ') ?? '',
      };
    });
  const networkMetrics = networkOverview?.rows ?? [];
  const listedStopEntries = routeStops.reduce((total, stop) => total + stop.entries.length, 0);
  const activeStop = stops.find((stop) => stop.name === selectedStop);
  const additionalDirectoryRouteCodes = activeStop
    ? activeStop.directoryRouteCodes.filter((code) => !activeStop.entries.some(({ route }) => route.code === code))
    : [];
  const networkMetricLabel = (topic: string) => ({
    'Route Listings': 'Bus routes listed',
    'BMTA Bus Lines (tagged)': 'BMTA routes',
    'Thai Smile Bus / TSB Lines (tagged)': 'Thai Smile Bus routes',
    'Unspecified Operator Lines': 'Operator not listed',
    'Frequent Routes': 'Routes marked frequent',
    'Routes with Hours Shown': 'Routes with hours shown',
    'Total Bus Stop Entries': 'Stops across route listings',
  }[topic] ?? topic);

  return <AppShell eyebrow="Bangkok buses" title="" hideHeading className="bus-page-shell">
    <div className="btg-bus">
      {currentBusQuota?.status === 'allowed'
        && !currentBusQuota.premium
        && currentBusQuota.remaining !== null
        && currentBusQuota.remaining !== undefined
        && <p className="btg-bus-quota-note" role="status">
          {`You have ${currentBusQuota.remaining} of ${currentBusQuota.limit ?? 10} free bus searches left today. The limit resets at Bangkok midnight.`}
        </p>}
      {currentBusQuota?.status === 'blocked' && <p className="btg-bus-quota-note is-limit-reached" role="status">
        {`You’ve used all ${currentBusQuota.limit ?? 10} free bus searches for today. A Premium pass removes the daily search limit.`}
      </p>}
      {currentBusQuota?.status === 'error' && <p className="btg-bus-quota-note is-error" role="alert">
        The daily bus search limit could not be checked. Connect to the internet and try again.
        <button type="button" onClick={() => setQuotaRetry((value) => value + 1)}>Try again</button>
      </p>}
      {view === 'home' && <div className="btg-home">
        <section className="btg-hero" aria-labelledby="btg-home-title">
          <div className="btg-hero__image" aria-hidden="true" />
          <div className="btg-hero__content">
            <div className="btg-hero__copy">
              <p className="btg-kicker">Bangkok bus routes</p>
              <h1 id="btg-home-title">Find the right bus.<br /><em>Travel with <span className="btg-hero__confidence">confidence.</span></em></h1>
              <p>Search between listed stops or look up a bus number.</p>
            </div>
            <form className="btg-journey-form" onSubmit={searchMode === 'journey' ? submitJourney : submitBusNumber}>
              <div className="btg-search-modes" role="tablist" aria-label="Choose search type">
                <button type="button" role="tab" id="btg-tab-journey" aria-selected={searchMode === 'journey'} aria-controls="btg-search-panel"
                  className={searchMode === 'journey' ? 'is-active' : ''} onClick={() => { setSearchMode('journey'); setJourneyError(''); }} data-testid="tab-search-journey">From &amp; To</button>
                <button type="button" role="tab" id="btg-tab-number" aria-selected={searchMode === 'number'} aria-controls="btg-search-panel"
                  className={searchMode === 'number' ? 'is-active' : ''} onClick={() => { setSearchMode('number'); setBusNumberError(''); }} data-testid="tab-search-bus-number">Bus number</button>
              </div>
              <div id="btg-search-panel" role="tabpanel" aria-labelledby={searchMode === 'journey' ? 'btg-tab-journey' : 'btg-tab-number'}>
                {searchMode === 'journey' ? <>
                  <div className="btg-form-title"><div><span className="btg-kicker">Journey search</span><h3>Where are you going?</h3></div><span className="btg-step">01 / 02</span></div>
                  <div className="btg-stop-field">
                    <label htmlFor="btg-stop-from">From</label>
                    <div className="btg-stop-autocomplete">
                      <div className="btg-input"><MapPin size={17} aria-hidden="true" /><input id="btg-stop-from" value={from} onChange={(event) => { setFrom(event.target.value); setJourneyError(''); setOpenStopPicker('from'); setActiveStopOptionIndex(-1); }} onFocus={() => { setOpenStopPicker('from'); setActiveStopOptionIndex(-1); }} onBlur={() => setOpenStopPicker((open) => open === 'from' ? null : open)} onKeyDown={(event) => handleStopPickerKeyDown(event, 'from', fromStopSuggestions, from)} placeholder="Choose a listed stop" autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={openStopPicker === 'from'} aria-controls="btg-stop-options-from" aria-activedescendant={openStopPicker === 'from' && activeStopOptionIndex >= 0 ? `btg-stop-options-from-${activeStopOptionIndex}` : undefined} data-testid="input-bus-from" />
                        {from && <button className="btg-stop-clear" type="button" aria-label="Clear From stop" title="Clear From stop" onPointerDown={(event) => event.preventDefault()} onClick={() => clearStop('from')} data-testid="button-clear-bus-from"><X size={15} aria-hidden="true" /></button>}
                      </div>
                      {openStopPicker === 'from' && <div className="btg-stop-options" id="btg-stop-options-from" role="listbox" aria-label="From stop suggestions">
                        {fromStopSuggestions.length ? fromStopSuggestions.map((stop, index) => <button className="btg-stop-option" id={`btg-stop-options-from-${index}`} key={stop.name} type="button" role="option" aria-selected={activeStopOptionIndex === index || from === stop.name} onPointerDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveStopOptionIndex(index)} onClick={() => chooseStop('from', stop.name)}>
                          <MapPin size={15} aria-hidden="true" /><span><strong>{stop.name}</strong><small>{recentFromStopNames.has(normalize(stop.name)) ? 'Recent search · ' : ''}{stop.entries.length} {stop.entries.length === 1 ? 'route' : 'routes'}</small></span>
                        </button>) : <p className="btg-stop-empty" role="status">No matching stops</p>}
                      </div>}
                    </div>
                  </div>
                  <button className="btg-stop-swap" type="button" aria-label="Swap From and To stops" title="Swap stops" onClick={swapStops} data-testid="button-swap-bus-stops">
                    <ArrowLeftRight className="btg-stop-swap__desktop" size={17} aria-hidden="true" />
                    <ArrowUpDown className="btg-stop-swap__mobile" size={17} aria-hidden="true" />
                  </button>
                  <div className="btg-stop-field">
                    <label htmlFor="btg-stop-to">To</label>
                    <div className="btg-stop-autocomplete">
                      <div className="btg-input"><MapPin size={17} aria-hidden="true" /><input id="btg-stop-to" value={to} onChange={(event) => { setTo(event.target.value); setJourneyError(''); setOpenStopPicker('to'); setActiveStopOptionIndex(-1); }} onFocus={() => { setOpenStopPicker('to'); setActiveStopOptionIndex(-1); }} onBlur={() => setOpenStopPicker((open) => open === 'to' ? null : open)} onKeyDown={(event) => handleStopPickerKeyDown(event, 'to', toStopSuggestions, to)} placeholder="Choose a listed stop" autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={openStopPicker === 'to'} aria-controls="btg-stop-options-to" aria-activedescendant={openStopPicker === 'to' && activeStopOptionIndex >= 0 ? `btg-stop-options-to-${activeStopOptionIndex}` : undefined} data-testid="input-bus-to" />
                        {to && <button className="btg-stop-clear" type="button" aria-label="Clear To stop" title="Clear To stop" onPointerDown={(event) => event.preventDefault()} onClick={() => clearStop('to')} data-testid="button-clear-bus-to"><X size={15} aria-hidden="true" /></button>}
                      </div>
                      {openStopPicker === 'to' && <div className="btg-stop-options" id="btg-stop-options-to" role="listbox" aria-label="To stop suggestions">
                        {toStopSuggestions.length ? toStopSuggestions.map((stop, index) => <button className="btg-stop-option" id={`btg-stop-options-to-${index}`} key={stop.name} type="button" role="option" aria-selected={activeStopOptionIndex === index || to === stop.name} onPointerDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveStopOptionIndex(index)} onClick={() => chooseStop('to', stop.name)}>
                          <MapPin size={15} aria-hidden="true" /><span><strong>{stop.name}</strong><small>{recentToStopNames.has(normalize(stop.name)) ? 'Recent search · ' : ''}{stop.entries.length} {stop.entries.length === 1 ? 'route' : 'routes'}</small></span>
                        </button>) : <p className="btg-stop-empty" role="status">No matching stops</p>}
                      </div>}
                    </div>
                  </div>
                  <button className="btg-button btg-button--primary btg-search-icon-button" type="submit" aria-label="Search buses" title="Search buses" data-testid="button-search-bus-journey"><Search size={19} aria-hidden="true" /></button>
                  {journeyError && <p className="btg-form-note has-error" role="alert">{journeyError}</p>}
                </> : <>
                  <div className="btg-form-title"><div><span className="btg-kicker">Bus number search</span><h3>Which bus are you looking for?</h3></div><span className="btg-step">{data.directoryCount.toLocaleString()} routes</span></div>
                  <div className="btg-bus-number-field">
                    <label htmlFor="btg-search-bus-number">Bus number or alternate number</label>
                    <div className="btg-stop-autocomplete">
                      <div className="btg-input"><BusFront size={17} aria-hidden="true" /><input
                        id="btg-search-bus-number"
                        value={busNumber}
                        onChange={(event) => { setBusNumber(event.target.value); setBusNumberError(''); setOpenBusNumberPicker(true); setActiveBusNumberOptionIndex(-1); }}
                        onFocus={() => { setOpenBusNumberPicker(true); setActiveBusNumberOptionIndex(-1); }}
                        onBlur={() => setOpenBusNumberPicker(false)}
                        onKeyDown={handleBusNumberPickerKeyDown}
                        placeholder="e.g. 3 or 2-37"
                        autoComplete="off"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={openBusNumberPicker}
                        aria-controls="btg-bus-number-options"
                        aria-activedescendant={openBusNumberPicker && activeBusNumberOptionIndex >= 0 ? `btg-bus-number-option-${activeBusNumberOptionIndex}` : undefined}
                        data-testid="input-search-bus-number"
                      /></div>
                      {openBusNumberPicker && <div className="btg-stop-options" id="btg-bus-number-options" role="listbox" aria-label="Bus number suggestions">
                        {busNumberSuggestions.length ? busNumberSuggestions.map((suggestion, index) => {
                          const isRecent = suggestion.kind === 'recent';
                          const route = suggestion.kind === 'route' ? suggestion.route : null;
                          const value = isRecent ? suggestion.value : route!.code;
                          return <button
                            className="btg-stop-option"
                            id={`btg-bus-number-option-${index}`}
                            key={`${suggestion.kind}-${value}`}
                            type="button"
                            role="option"
                            aria-selected={activeBusNumberOptionIndex === index}
                            onPointerDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setActiveBusNumberOptionIndex(index)}
                            onClick={() => chooseBusNumber(suggestion)}
                            data-testid={`option-bus-number-${value}`}
                          >
                            <BusFront size={15} aria-hidden="true" />
                            <span><strong>{isRecent ? suggestion.value : routeName(route!)}</strong><small>{isRecent ? 'Recent search' : `Route ${route!.code} · Alternate ${notListed(route!.summary?.alternateNumber)} · ${notListed(route!.summary?.operator)}`}</small></span>
                          </button>;
                        }) : <p className="btg-stop-empty" role="status">No matching bus numbers</p>}
                      </div>}
                    </div>
                  </div>
                  <button className="btg-button btg-button--primary" type="submit" data-testid="button-search-bus-number">Find buses <ArrowRight size={17} /></button>
                  {busNumberError && <p className="btg-form-note has-error" role="alert">{busNumberError}</p>}
                </>}
              </div>
            </form>
          </div>
        </section>
        <section className="btg-home-features" aria-label="Bus guide sections">
          <button type="button" onClick={() => go('routes')} data-testid="button-quick-routes">
            <span className="btg-quick-icon"><BusFront aria-hidden="true" /></span>
            <span><b>Bus routes</b><small>Browse route numbers</small></span><ArrowUpRight aria-hidden="true" />
          </button>
          <button type="button" onClick={() => go('stops')} data-testid="button-quick-stops">
            <span className="btg-quick-icon"><MapPin aria-hidden="true" /></span>
            <span><b>Bus stops</b><small>Find stops and directions</small></span><ArrowUpRight aria-hidden="true" />
          </button>
          <button type="button" onClick={scrollToHomeFares} data-testid="button-quick-fares">
            <span className="btg-quick-icon"><FileText aria-hidden="true" /></span>
            <span><b>Fares &amp; operators</b><small>See fare and ticket details</small></span><ArrowUpRight aria-hidden="true" />
          </button>
          <button type="button" onClick={() => { setSearchMode('number'); setBusNumberError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }} data-testid="button-quick-number-search">
            <span className="btg-quick-icon"><Search aria-hidden="true" /></span>
            <span><b>Search by number</b><small>Look up a bus route</small></span><ArrowUpRight aria-hidden="true" />
          </button>
        </section>
        <section className="btg-home-fares" id="btg-home-fares" aria-labelledby="btg-home-fares-title">
          <header className="btg-home-fares__heading">
            <span className="btg-kicker">Bus fares &amp; operators</span>
            <h2 id="btg-home-fares-title">Fares &amp; Operators</h2>
            <p>Know the fare and operator details before you travel</p>
            <div className="btg-fare-tabs btg-home-fares__tabs" role="tablist" aria-label="Fare and operator information">
              {fareTabs.map((tab) => <button type="button" role="tab" id={`btg-home-fare-tab-${tab.id}`}
                aria-selected={homeFareTab === tab.id} aria-controls="btg-home-fare-panel"
                className={homeFareTab === tab.id ? 'is-selected' : ''} key={tab.id}
                onClick={() => setHomeFareTab(tab.id)}>{tab.label}</button>)}
            </div>
          </header>
          <div className="btg-home-fares__panel" role="tabpanel" id="btg-home-fare-panel"
            aria-labelledby={`btg-home-fare-tab-${homeFareTab}`}>
            {homeFareTab === 'fares' && <div className="btg-home-fares__layout">
              <section className="btg-home-fare-list" aria-labelledby="btg-home-fare-list-title">
                <h3 id="btg-home-fare-list-title">Fare Guide</h3>
                {homeFareRows.map((row) => <article className="btg-home-fare-list__row" key={`${row.operator}-${row.topic}`}>
                  <div className="btg-home-fare-list__top">
                    <strong>{homeFareLabel(row.topic)}</strong><span>{row.operator}</span><b>{row.value}</b>
                  </div>
                  {row.notes && <p>{homeFareNote(row.topic, row.notes)}</p>}
                </article>)}
              </section>
              <aside className="btg-home-operators" aria-label="Popular operators">
                <h3>Popular Operators</h3>
                <div className="btg-home-operators__grid">
                  {homeOperatorCards.map((card) => <article className="btg-home-operator-card" key={card.mark}>
                    <img className="btg-home-operator-card__mark"
                      src={card.mark === 'BMTA' ? '/bmta-official-logo.png' : '/tsb-official-logo.png'}
                      alt={`${card.name} official logo`} />
                    <div><h4>{card.name}</h4><p>{card.type}</p><small>{card.details}</small></div>
                  </article>)}
                </div>
              </aside>
            </div>}
            {homeFareTab === 'operators' && <div className="btg-home-operators btg-home-operators--all" aria-label="Bus operators">
              <h3>Operators</h3>
              <div className="btg-home-operators__grid">
                {homeOperatorCards.map((card) => <article className="btg-home-operator-card" key={card.mark}>
                  <img className="btg-home-operator-card__mark"
                    src={card.mark === 'BMTA' ? '/bmta-official-logo.png' : '/tsb-official-logo.png'}
                    alt={`${card.name} official logo`} />
                  <div><h4>{card.name}</h4><p>{card.type}</p><small>{card.details}</small></div>
                </article>)}
              </div>
            </div>}
            {homeFareTab === 'tickets' && <section className="btg-home-fare-list btg-home-fare-list--tickets" aria-label="Ticket information">
              {homeTicketRows.map((row) => <article className="btg-home-fare-list__row" key={`${row.operator}-${row.topic}`}>
                <div className="btg-home-fare-list__top">
                  <strong>{homeFareLabel(row.topic)}</strong><span>{row.operator}</span><b>{row.value}</b>
                </div>
                {row.notes && <p>{homeFareNote(row.topic, row.notes)}</p>}
              </article>)}
            </section>}
            {homeFareTab === 'notes' && <section className="btg-home-fare-notes" aria-label="Important fare notes">
              {homeFareRows.concat(homeTicketRows).filter((row) => row.notes).map((row) =>
                <article key={`${row.operator}-${row.topic}`}><span>{row.operator}</span><div><h3>{homeFareLabel(row.topic)}</h3><p>{homeFareNote(row.topic, row.notes)}</p></div></article>)}
            </section>}
          </div>
        </section>
      </div>}

      {view === 'results' && <section className="btg-view">
        <button className="btg-back" type="button" onClick={goBack} data-testid="button-back-bus-home"><ArrowLeft size={16} /> Back to search</button>
        {searchQuery ? <>
          <div className="btg-number-results">
            <header className="btg-section-head btg-section-head--results btg-section-head--number-results">
              <div><span className="btg-kicker">Bus number search</span><h1>Results for “{searchQuery}”</h1><p>Matching route numbers and alternate numbers.</p></div>
              <strong className="btg-count"><span>{numberResults.length}</span>{numberResults.length === 1 ? 'route' : 'routes'}</strong>
            </header>
            {visibleNumberResults.length ? <div className="btg-number-results__list">
              {visibleNumberResults.map((route) => <div className="btg-number-result" key={route.code} data-testid={`result-bus-number-${route.code}`}>
                <RouteCard route={route} onOpen={openRoute} />
                {route.summary?.fareNote?.trim() && <p className="btg-number-result__fare"><span>Fare guidance</span><strong>{route.summary.fareNote}</strong></p>}
              </div>)}
            </div> :
              <div className="btg-empty btg-empty--large"><CircleHelp /><h3>No matching bus number</h3><p>Try another route number or alternate number.</p></div>}
            {visibleNumberResults.length < numberResults.length && <button className="btg-button btg-button--outline btg-load-more" type="button" onClick={() => setRoutePage((page) => page + 1)} data-testid="button-load-more-search-results">Show next {Math.min(pageSize, numberResults.length - visibleNumberResults.length)} routes <ArrowDown size={16} /></button>}
          </div>
        </> : isBusJourneySearch && currentBusQuota?.status !== 'allowed' ? (
          <div className={`btg-empty btg-empty--large${currentBusQuota?.status === 'blocked' ? ' is-limit-reached' : ''}`} role={currentBusQuota?.status === 'error' ? 'alert' : 'status'}>
            {currentBusQuota?.status === 'blocked'
              ? <><LockKeyhole size={24} /><h3>Daily bus search limit reached</h3><p>Get Premium to keep searching today.</p></>
              : currentBusQuota?.status === 'error'
                ? <><CircleHelp /><h3>Could not check your daily limit</h3><p>Reconnect to the internet and try again.</p></>
                : <><CircleHelp /><h3>Checking your free bus searches</h3><p>Please wait while we verify today’s allowance.</p></>}
          </div>
        ) : !journey ? <div className="btg-empty btg-empty--large"><CircleHelp /><h3>Start with a search</h3><p>Choose two listed stops or enter a bus number to see matching routes.</p><button className="btg-button btg-button--primary" type="button" onClick={goBack}>Back to bus search <ArrowRight size={16} /></button></div>
        : <div className="btg-journey-results">
          <header className="btg-section-head btg-section-head--results">
            <div className="btg-journey-results__heading">
              <h1><Search size={23} aria-hidden="true" /> Search Results</h1>
              <div className="btg-result-query" aria-label={`Journey from ${journey.from} to ${journey.to}`}>
                <span>{journey.from}</span><ArrowRight size={15} aria-hidden="true" /><span>{journey.to}</span>
              </div>
            </div>
            <strong className="btg-count"><span>{matches.length}</span>{matches.length === 1 ? 'route' : 'routes'}</strong>
          </header>
          {matches.length ? <div className="btg-journey-results__content">
            <div className="btg-journey-results__list-column">
              <div className="btg-journey-results__filter-row" role="status" aria-live="polite">
                 <span className="btg-journey-results__section-label">Direct matches</span>
                 <span className="btg-journey-results__list-note">Both stops appear in this direction, in the listed order</span>
              </div>
              <div className="btg-results">{matches.map(({ route, direction, fromStop, toStop }, index) => <article className="btg-result" key={`${route.code}-${direction}-${index}`} data-testid={`result-bus-${route.code}-${directionSlug(direction)}`}>
                 <div className="btg-result__top">
                  <div className="btg-result__route">
                    <span className="btg-number">{route.code}</span>
                    <div><h3>{routeName(route)}</h3><p>{notListed(route.summary?.operator)} <i aria-hidden="true" /> {direction}</p></div>
                  </div>
                </div>
                <div className="btg-result__stops">
                  <span className="btg-result__stop btg-result__stop--origin"><small><MapPin size={12} aria-hidden="true" /> FROM <b>{fromStop.sequence}</b></small><strong>{fromStop.name}</strong></span>
                  <span className="btg-result__track" aria-hidden="true"><i /><ArrowRight size={16} /></span>
                  <span className="btg-result__stop btg-result__stop--destination"><small><MapPin size={12} aria-hidden="true" /> TO <b>{toStop.sequence}</b></small><strong>{toStop.name}</strong></span>
                </div>
                <div className="btg-result__bottom">
                  {route.summary?.fareNote?.trim() && <p className="btg-result__fare"><small>Fare guidance</small><strong>{route.summary.fareNote}</strong></p>}
                    <div className="btg-result__meta"><button type="button" onClick={() => openRoute(route, [fromStop.name, toStop.name])} data-testid={`button-result-details-${route.code}-${directionSlug(direction)}`}>View route details <ArrowUpRight size={14} /></button></div>
                </div>
              </article>)}</div>
            </div>
            {matches[0] && <aside className="btg-journey-overview" aria-label="Schematic journey overview">
              <div className="btg-journey-overview__heading">
                <span className="btg-journey-overview__eyebrow">Route overview</span>
                <h2>Stops along the way</h2>
                <p>A simple view of your selected route.</p>
              </div>
              <div className="btg-journey-overview__diagram" role="group" aria-label="Schematic journey overview; not a geographic map">
                <div className="btg-journey-overview__route-label"><BusFront size={15} aria-hidden="true" /><span>Bus {matches[0].route.code}</span><i /><span>{matches[0].direction}</span></div>
                <div className="btg-journey-overview__stop btg-journey-overview__stop--start">
                  <span className="btg-journey-overview__node" aria-hidden="true" />
                  <small>FROM · {matches[0].fromStop.sequence}</small>
                  <strong>{matches[0].fromStop.name}</strong>
                </div>
                <div className="btg-journey-overview__connector" aria-hidden="true"><i /></div>
                <div className="btg-journey-overview__stop btg-journey-overview__stop--end">
                  <span className="btg-journey-overview__node" aria-hidden="true" />
                  <small>TO · {matches[0].toStop.sequence}</small>
                  <strong>{matches[0].toStop.name}</strong>
                </div>
              </div>
              <p className="btg-journey-overview__note">Schematic only — not a geographic map.</p>
            </aside>}
          </div>
          : <div className="btg-empty btg-empty--large" data-testid="status-no-bus-journey-results"><CircleHelp /><h3>No matching route found</h3><p>No listed route includes both stops in the same direction, with the origin first.</p></div>}
        </div>}
      </section>}

      {view === 'routes' && <section className="btg-view btg-routes-page" data-testid="bus-routes-page">
        <header className="btg-routes-hero">
          <button className="btg-page-back btg-routes-hero__back" type="button" onClick={goBack} aria-label="Back to bus search">
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
          <div className="btg-routes-hero__content">
            <span className="btg-kicker">Bangkok bus network</span>
            <h1>Bus Routes</h1>
            <p>Search and explore the bus routes listed for Bangkok.</p>
            <form className={`btg-routes-search${routeQuery ? ' has-query' : ''}`} role="search" onSubmit={(event) => {
              event.preventDefault();
              setRoutePage(1);
              const query = routeQuery.trim();
              setLocation(query
                ? `/bus/routes?query=${encodeURIComponent(query)}&usageId=${window.crypto.randomUUID()}`
                : '/bus/routes');
            }}>
              <Search size={19} aria-hidden="true" />
              <input type="search" value={routeQuery}
                onChange={(event) => {
                const nextQuery = event.target.value;
                setRouteQuery(nextQuery);
                setRoutePage(1);
                if (!nextQuery.trim()) setLocation('/bus/routes');
              }} placeholder="Search any route, e.g. 1, 8, 511" aria-label="Search bus routes"
                data-testid="input-bus-directory-search" />
              <button type="submit" data-testid="button-search-bus-directory"><span>Search</span><Search size={17} aria-hidden="true" /></button>
            </form>
          </div>
        </header>
        <div className="btg-route-directory">
          <div className="btg-route-directory__main">
            <div className="btg-route-directory__filters">
              <div className="btg-route-type-tabs" role="group" aria-label="Filter by route type">
                <button type="button" aria-pressed={routeType === 'All route types'} className={routeType === 'All route types' ? 'is-selected' : ''} onClick={() => { setRouteType('All route types'); setRoutePage(1); }}>All routes</button>
                {routeTypes.map((value) => <button type="button" key={value} aria-pressed={routeType === value} className={routeType === value ? 'is-selected' : ''} onClick={() => { setRouteType(value); setRoutePage(1); }}>
                  {value.replace(/air-conditioned/i, 'Air conditioned').replace(/expressway/i, 'Express')}
                </button>)}
              </div>
              <label className="btg-route-directory__operator">
                <span className="sr-only">Filter by operator</span>
                <select value={operator} onChange={(event) => { setOperator(event.target.value); setRoutePage(1); }} data-testid="select-bus-operator">
                  <option>All operators</option>{operators.map((value) => <option key={value}>{value}</option>)}<option>Operator not listed</option>
                </select>
              </label>
            </div>
            {isBusNumberSearch && currentBusQuota?.status !== 'allowed' ? (
              <div className={`btg-empty btg-empty--large${currentBusQuota?.status === 'blocked' ? ' is-limit-reached' : ''}`} role={currentBusQuota?.status === 'error' ? 'alert' : 'status'}>
                {currentBusQuota?.status === 'blocked'
                  ? <><LockKeyhole size={24} /><h3>Daily bus search limit reached</h3><p>Get Premium to keep searching today.</p></>
                  : currentBusQuota?.status === 'error'
                    ? <><CircleHelp /><h3>Could not check your daily limit</h3><p>Reconnect to the internet and try again.</p></>
                    : <><CircleHelp /><h3>Checking your free bus searches</h3><p>Please wait while we verify today’s allowance.</p></>}
              </div>
            ) : visibleRoutes.length ? <div className="btg-directory-route-list">{visibleRoutes.map((route) => <DirectoryRouteCard key={route.code} route={route} onOpen={openRoute} />)}</div> :
              <div className="btg-empty"><CircleHelp /><h3>No routes found</h3><p>Adjust the search or filters to see more routes.</p></div>}
            {visibleRoutes.length < filteredRoutes.length && <button className="btg-button btg-button--outline btg-load-more" type="button" onClick={() => setRoutePage((page) => page + 1)} data-testid="button-load-more-routes">Show next {Math.min(pageSize, filteredRoutes.length - visibleRoutes.length)} routes <ArrowDown size={16} /></button>}
          </div>
          <aside className="btg-network-panel btg-route-directory__summary" aria-label="Bus network summary" data-testid="bus-network-summary">
            <div className="btg-network-panel__heading"><span className="btg-kicker">Bangkok network</span><h2>At a glance</h2><p>Quick counts from the route and stop directory.</p></div>
            <dl className="btg-network-panel__metrics">
              {networkMetrics.map((row) => <div key={row.topic}><dt>{networkMetricLabel(row.topic)}</dt><dd>{row.value}</dd></div>)}
            </dl>
          </aside>
        </div>
      </section>}

      {view === 'stops' && <section className="btg-view btg-stops-view">
        <header className="btg-stops-hero">
          <button className="btg-page-back btg-stops-hero__back" type="button" onClick={goBack} data-testid="button-back-bus-home-stops">
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
          <div className="btg-stops-hero__image" aria-hidden="true" />
          <div className="btg-stops-hero__copy">
            <span className="btg-kicker">Find bus stops</span>
            <h1>Bus Stops</h1>
            <p>Search bus stops by name or route. Some stops have no listed route details.</p>
            <form className="btg-stops-search" role="search" onSubmit={(event) => { event.preventDefault(); setStopPage(1); }}>
              <Search size={19} aria-hidden="true" />
              <input type="search" value={stopQuery} onChange={(event) => { setStopQuery(event.target.value); setStopPage(1); }}
                placeholder="Search stop name or bus number" aria-label="Search bus stops by name or route" data-testid="input-bus-stop-search" />
              <button type="submit" aria-label="Search stops" data-testid="button-search-bus-stops"><Search size={18} aria-hidden="true" /></button>
            </form>
          </div>
        </header>
        <div className="btg-stops-layout">
          <div className="btg-stops-directory">
            <div className="btg-stop-stats" aria-label="Bus network counts">
              <div><span className="btg-stop-stats__icon"><MapPin size={20} /></span><strong>{stops.length.toLocaleString()}</strong><span>Stop names</span></div>
              <div><span className="btg-stop-stats__icon"><BusFront size={20} /></span><strong>{data.routes.length.toLocaleString()}</strong><span>Bus routes</span></div>
              <div><span className="btg-stop-stats__icon"><FileText size={20} /></span><strong>{listedStopEntries.toLocaleString()}</strong><span>Stops across route listings</span></div>
            </div>
            <div className="btg-stop-list-heading">
              <h2>Stop directory</h2>
              <span>{filteredStops.length.toLocaleString()} listed</span>
            </div>
            <div className="btg-stop-index">
              <div className="btg-stop-list">{visibleStops.map((group, index) => <article className={`btg-stop-entry${selectedStop === group.name ? ' is-selected' : ''}`} key={normalize(group.name)} data-testid={`row-bus-stop-${index}`}>
                <button type="button" className="btg-stop-entry__toggle" aria-pressed={selectedStop === group.name}
                  onClick={() => selectStop(group.name)} data-testid={`button-toggle-stop-${index}`}>
                  <span className="btg-stop-pin"><MapPin size={17} /></span>
                  <span><strong>{group.name || 'Not listed'}</strong><small>{group.entries.length
                    ? `${group.entries.length} listed route ${group.entries.length === 1 ? 'entry' : 'entries'}`
                    : group.directoryRouteCodes.length
                      ? `${group.directoryRouteCodes.length} routes listed · stop order unavailable`
                      : 'No route details listed'}</small></span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </article>)}</div>
              {!visibleStops.length && <div className="btg-empty"><CircleHelp /><h3>No matching stop names</h3><p>Try a different name or bus number.</p></div>}
              {visibleStops.length < filteredStops.length && <button className="btg-button btg-button--outline btg-load-more" type="button" onClick={() => setStopPage((page) => page + 1)} data-testid="button-load-more-stops">Show next {Math.min(pageSize, filteredStops.length - visibleStops.length)} stop names <ArrowDown size={16} /></button>}
            </div>
          </div>
          <aside ref={selectedStopPanelRef} className="btg-stop-panel" aria-label="Selected bus stop details" data-testid="bus-stop-details">
            {activeStop ? <>
              <span className="btg-kicker">Selected stop</span>
              <h2>{activeStop.name || 'Not listed'}</h2>
              <p>{activeStop.entries.length
                ? `Appears in ${activeStop.entries.length} listed route ${activeStop.entries.length === 1 ? 'entry' : 'entries'}.`
                : 'No listed route order is available for this stop.'}</p>
              {activeStop.directoryAliases.length > 0 && <p className="btg-stop-panel__catalog-note">Also listed as: {activeStop.directoryAliases.join(', ')}</p>}
              {activeStop.hasDirectoryRecord && <div className="btg-stop-panel__catalog">
                {additionalDirectoryRouteCodes.length > 0
                  ? <><strong>Additional routes without stop order</strong><div className="btg-stop-panel__route-codes">
                    {additionalDirectoryRouteCodes.map((code) => <span key={code}>Bus {code}</span>)}
                  </div></>
                  : activeStop.entries.length === 0 && <p>No bus route association is listed.</p>}
                {activeStop.latitude !== undefined && activeStop.longitude !== undefined && <a
                  className="btg-stop-panel__map-link"
                  href={`https://www.google.com/maps/search/?api=1&query=${activeStop.latitude},${activeStop.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                >Open map location <ArrowUpRight size={13} aria-hidden="true" /></a>}
              </div>}
              <div className="btg-stop-panel__services">{activeStop.entries.map(({ route, stop }, index) => <div className="btg-stop-panel__service" key={`${route.code}-${stop.direction}-${stop.sequence}-${index}`}>
                <span className="btg-number">{route.code}</span>
                <span>{routeName(route)}</span>
                <small>{stop.direction} · Stop {notListed(stop.sequence)}</small>
                <button type="button" onClick={() => openRoute(route, selectedStop ? [selectedStop] : [])} data-testid={`button-stop-panel-route-${route.code}-${index}`}>Route details <ArrowUpRight size={13} /></button>
              </div>)}</div>
            </> : <div className="btg-stop-panel__empty">
              <span className="btg-stop-panel__empty-icon"><MapPin size={23} /></span>
              <span className="btg-kicker">Stop details</span>
              <h2>Choose a stop</h2>
              <p>Select a stop name to see the routes and directions recorded for it.</p>
            </div>}
          </aside>
        </div>
      </section>}

      {view === 'fares' && <section className="btg-view btg-fares-view">
        <header className="btg-fares-hero">
          <div className="btg-fares-hero__image" aria-hidden="true" />
          <div className="btg-fares-hero__copy">
            <span className="btg-kicker">Bus fares &amp; operators</span>
            <h1>Fares &amp; Operators</h1>
            <p>Know the fare and operator details before you travel</p>
            <div className="btg-fare-tabs" role="tablist" aria-label="Fare and operator information">
              {fareTabs.map((tab) => <button type="button" role="tab" id={`btg-fare-tab-${tab.id}`} aria-selected={fareTab === tab.id}
                aria-controls="btg-fare-panel" className={fareTab === tab.id ? 'is-selected' : ''} key={tab.id}
                onClick={() => setFareTab(tab.id)} data-testid={`tab-bus-fares-${tab.id}`}>{tab.label}</button>)}
            </div>
          </div>
        </header>
        <div className="btg-fare-panel" role="tabpanel" id="btg-fare-panel" aria-labelledby={`btg-fare-tab-${fareTab}`}>
          {fareTab === 'operators' ? <div className="btg-fare-operator-grid">
            {fareOperatorCards.map((card) => <article className="btg-fare-operator-card" key={card.mark} data-testid={`card-fare-operator-${card.mark}`}>
              <img src={card.mark === 'BMTA' ? '/bmta-official-logo.png' : '/tsb-official-logo.png'} alt={`${card.name} official logo`} />
              <div>
                <span className="btg-kicker">Bus operator</span>
                <h2>{card.name}</h2>
                <p>{card.type}</p>
                <strong>{card.routeCount.toLocaleString()} listed routes</strong>
                <small>{card.details}</small>
              </div>
            </article>)}
          </div> : <div className={`btg-fare-content${fareTab === 'fares' ? ' is-fare-guide' : ''}`}>
            <div className={`btg-fare-groups${fareTab === 'fares' ? ' is-stacked' : ''}`}>
              {visibleFareGroups.map((group, groupIndex) => {
                const title = group.title.includes('BMTA') ? 'BMTA'
                  : group.title.includes('THAI SMILE') ? 'Thai Smile Bus'
                    : group.title.includes('DATA AVAILABILITY') ? 'Trip details'
                      : 'Passenger guide';
                return <section className="btg-fare-group" key={group.title} aria-labelledby={`bus-fares-group-${groupIndex}`}>
                  <h2 id={`bus-fares-group-${groupIndex}`}>{title}</h2>
                  <div className="btg-guide-table-wrap"><table className="btg-guide-table">
                    <thead><tr>
                      <th scope="col">{fareTab === 'fares' ? 'Fare item' : 'Item'}</th>
                      <th scope="col">{fareTab === 'fares' ? 'Fare (THB)' : 'Details'}</th>
                      <th scope="col">{fareTab === 'fares' ? 'Fare notes' : 'Notes'}</th>
                    </tr></thead>
                    <tbody>{group.rows.map((row, index) => <tr key={`${row.topic}-${index}`} data-testid={`row-operator-guide-${groupIndex}-${index}`}>
                      <th scope="row">{notListed(row.topic)}</th>
                      <td data-label={fareTab === 'fares' ? 'Fare (THB)' : 'Details'}>{notListed(row.value)}</td>
                      <td data-label={fareTab === 'fares' ? 'Fare notes' : 'Notes'}>{notListed(row.notes)}</td>
                    </tr>)}</tbody>
                  </table></div>
                </section>;
              })}
            </div>
            {fareTab === 'fares' && <aside className="btg-operator-cards" aria-label="Popular bus operators">
              <h2>Popular Operators</h2>
              <div className="btg-operator-cards__logos">
                {fareOperatorCards.map((card) => <article className="btg-operator-logo-card" key={card.mark}>
                  <img src={card.mark === 'BMTA' ? '/bmta-official-logo.png' : '/tsb-official-logo.png'} alt="" />
                  <strong>{card.name}</strong>
                </article>)}
              </div>
            </aside>}
          </div>}
        </div>
      </section>}
    </div>
    <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
  </AppShell>;
}
