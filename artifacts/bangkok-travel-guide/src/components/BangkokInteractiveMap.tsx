import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { divIcon, latLng, latLngBounds, type LeafletMouseEvent, type Map as LeafletMap } from 'leaflet';
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { AlertCircle, Check, Expand, LocateFixed, Map as MapIcon, Navigation, Satellite, Search, Volume2, VolumeX, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './BangkokInteractiveMap.css';
import { LocalizedBasemapLayer } from './EnglishBasemapLayer';
import { BANGKOK_CITY_BOUNDS, bangkokMapPlaces, isPointInBangkok, mapCategories, type BangkokMapPlace, type MapCategory } from '../data/bangkok-map';
import type { GuideCategory } from '../data/guide';
import { fetchBangkokMapPlaces, getCachedBangkokMapPlaces, OverpassHotelsError } from '../lib/overpass-hotels';
import { searchWorldwideLocations, type GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { consumeHotelDestination } from '../lib/hotel-map-handoff';
import { useLanguage } from '../i18n/LanguageProvider';
import { useListReviewSummaries, getListReviewSummariesQueryKey } from '@workspace/api-client-react';
import { fetchBangkokRoute, formatRouteDistance, formatRouteDuration, type BangkokRoute, type RouteMode } from '../lib/bangkok-routing';
import RouteComparisonPanel from './RouteComparisonPanel';

type Props = { onOpenGuideCategory(category: GuideCategory): void; enableAddressSearch?: boolean };
type TravelMode = RouteMode | 'transit';
type MapView = 'street' | 'satellite';
type LocationStatus = { kind: 'success' | 'error'; message: string } | null;
type ManualMode = 'map' | null;
type RouteView = {
  mode: TravelMode;
  status: 'idle' | 'loading' | 'ready' | 'error' | 'unavailable';
  distanceMeters?: number;
  durationSeconds?: number;
  coordinates?: [number, number][];
  steps?: string[];
  errorMessage?: string;
};
type ClickedMapLocation = {
  id: string;
  position: [number, number];
  name: string;
  address?: string;
  imageUrl?: string;
  imageCredit?: string;
  loading: boolean;
};
type ViewportBounds = { south: number; north: number; west: number; east: number };

const categoryColors: Record<MapCategory, string> = {
  Attractions: '#2563eb',
  Hotels: '#e11d48',
  Shopping: '#f59e0b',
  Restaurants: '#ea580c',
  Parks: '#16a34a',
  Temples: '#7c3aed',
  'Metro stations': '#0891b2',
};

const routeColors: Record<Exclude<TravelMode, 'transit'>, string> = {
  driving: '#f50057',
  walking: '#ffd600',
  cycling: '#00b8d9',
};

const WORLD_MAP_BOUNDS: [[number, number], [number, number]] = [
  [-85.0511, -180],
  [85.0511, 180],
];

const categorySymbols: Record<MapCategory, string> = {
  Attractions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 6H3l9-6Z"/><path d="M4 11h16M5 11v8m4-8v8m6-8v8m4-8v8M3 21h18"/></svg>',
  Hotels: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16"/><path d="M9 21v-4h6v4M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01"/></svg>',
  Shopping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 3h2l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5"/></svg>',
  Restaurants: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v7m-3-7v4a3 3 0 0 0 6 0V3M7 10v11M17 3v18m0-18c3 2 3 7 0 9"/></svg>',
  Parks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 5 6h-3l5 6h-5v6h-4v-6H5l5-6H7l5-6Z"/></svg>',
  Temples: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5H3l9-5ZM4 10h16M6 11v6m4-6v6m4-6v6m4-6v6M3 19h18M2 21h20"/></svg>',
  'Metro stations': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="17" rx="4"/><path d="M8 7h8v5H8zM8 20l-2 2m10-2 2 2M8 15h.01M16 15h.01"/></svg>',
};
const userLocationSymbol = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="1"/></svg>';

function pinFor(category: MapCategory, user = false) {
  const size = user ? 34 : 30;
  return divIcon({
    className: `bangkok-map__pin${user ? ' bangkok-map__pin--user' : ''}`,
    html: `<span style="--pin-color:${user ? '#397cb2' : categoryColors[category]}">${user ? userLocationSymbol : categorySymbols[category]}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function CategorySymbol({ category, className = '' }: { category: MapCategory; className?: string }) {
  return <span className={`bangkok-map__symbol ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: categorySymbols[category] }} />;
}

function UserLocationSymbol({ className = '' }: { className?: string }) {
  return <span className={`bangkok-map__symbol bangkok-map__symbol--user ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: userLocationSymbol }} />;
}

const userIcon = pinFor('Attractions', true);
const icons = Object.fromEntries(mapCategories.map((category) => [category, pinFor(category)])) as Record<MapCategory, ReturnType<typeof divIcon>>;
const searchResultIcon = divIcon({
  className: 'bangkok-map__pin bangkok-map__pin--search',
  html: '<span></span>',
  iconSize: [27, 27],
  iconAnchor: [13.5, 13.5],
  popupAnchor: [0, -12],
});

function MapResizeObserver() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const resize = () => map.invalidateSize({ animate: false });
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [map]);
  return null;
}

function MapReference({ mapRef }: { mapRef: React.MutableRefObject<LeafletMap | null> }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    return () => {
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [map, mapRef]);
  return null;
}

function MapLocationBounds({ outsideBangkok }: { outsideBangkok: boolean }) {
  const map = useMap();
  useEffect(() => {
    map.setMaxBounds(outsideBangkok ? WORLD_MAP_BOUNDS : BANGKOK_CITY_BOUNDS);
    map.setMinZoom(outsideBangkok ? 2 : 11);
  }, [map, outsideBangkok]);
  return null;
}

function MapViewportObserver({ onChange }: { onChange(bounds: ViewportBounds): void }) {
  const map = useMap();
  useEffect(() => {
    const update = () => {
      const bounds = map.getBounds();
      onChange({
        south: bounds.getSouth(),
        north: bounds.getNorth(),
        west: bounds.getWest(),
        east: bounds.getEast(),
      });
    };
    update();
    map.on('moveend zoomend', update);
    return () => {
      map.off('moveend zoomend', update);
    };
  }, [map, onChange]);
  return null;
}

function MapClickHandler({ active, onPick, onExplore }: { active: boolean; onPick(point: [number, number]): void; onExplore(point: [number, number]): void }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (!active) {
      container.classList.remove('bangkok-map__pick-mode');
      return;
    }
    const onClick = (event: LeafletMouseEvent) => {
      const target = event.originalEvent.target;
      if (target instanceof Element && target.closest('.leaflet-marker-icon, .leaflet-control, .leaflet-popup')) return;
      const point: [number, number] = [event.latlng.lat, event.latlng.lng];
      if (active) onPick(point);
      else onExplore(point);
    };
    container.classList.add('bangkok-map__pick-mode');
    map.on('click', onClick);
    return () => {
      container.classList.remove('bangkok-map__pick-mode');
      map.off('click', onClick);
    };
  }, [active, map, onExplore, onPick]);
  return null;
}

function flyToPlace(map: LeafletMap | null, place: BangkokMapPlace) {
  map?.flyTo(latLng(place.position), Math.max(map.getZoom(), 15), { duration: 0.65 });
}

function safeWebsiteUrl(value: string) {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function directionsLink(origin: [number, number], destination: [number, number], mode: Exclude<TravelMode, 'transit'>) {
  const engines = { driving: 'fossgis_osrm_car', walking: 'fossgis_osrm_foot', cycling: 'fossgis_osrm_bike' };
  const route = `${origin[0]},${origin[1]};${destination[0]},${destination[1]}`;
  return `https://www.openstreetmap.org/directions?engine=${engines[mode]}&route=${encodeURIComponent(route)}`;
}

function googleMapsTransitLink(origin: [number, number], destination: [number, number], locale: string) {
  const params = new URLSearchParams({
    api: '1',
    origin: `${origin[0]},${origin[1]}`,
    destination: `${destination[0]},${destination[1]}`,
    travelmode: 'transit',
    hl: locale,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function straightLineDistance([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]) {
  const radians = Math.PI / 180;
  const dLat = (lat2 - lat1) * radians;
  const dLng = (lng2 - lng1) * radians;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatLocationAccuracy(meters: number) {
  return meters >= 1_000 ? `${(meters / 1_000).toFixed(1)} km` : `${Math.max(1, Math.round(meters))} m`;
}

export default function BangkokInteractiveMap({ onOpenGuideCategory, enableAddressSearch = false }: Props) {
  const { locale } = useLanguage();
  const [mapPlacesCache] = useState(() => getCachedBangkokMapPlaces());
  const [hotels, setHotels] = useState<BangkokMapPlace[]>(() => mapPlacesCache?.places.filter((place) => place.category === 'Hotels') ?? []);
  const [osmGuidePlaces, setOsmGuidePlaces] = useState<BangkokMapPlace[]>(() => mapPlacesCache?.places.filter((place) => place.category !== 'Hotels') ?? []);
  const [hotelState, setHotelState] = useState<'loading' | 'ready' | 'stale' | 'error'>('loading');
  const [hotelError, setHotelError] = useState('');
  const [hotelAttempt, setHotelAttempt] = useState(0);
  const knownMapPlacesRef = useRef<BangkokMapPlace[]>(mapPlacesCache?.places ?? []);
  const [enabledCategories, setEnabledCategories] = useState<MapCategory[]>(() => mapCategories.filter(
    (category) => category !== 'Hotels' || (mapPlacesCache?.places.some((place) => place.category === 'Hotels') ?? false),
  ));
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [geocodedResults, setGeocodedResults] = useState<GeocodedBangkokLocation[]>([]);
  const [geocodeStatus, setGeocodeStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [selectedGeocodedLocation, setSelectedGeocodedLocation] = useState<GeocodedBangkokLocation | null>(null);
  const [manualDestination, setManualDestination] = useState<GeocodedBangkokLocation | null>(null);
  const [searchRequestVersion, setSearchRequestVersion] = useState(0);
  const submitSearchImmediately = useRef(false);
  const [originSearch, setOriginSearch] = useState('');
  const [originSearchOpen, setOriginSearchOpen] = useState(false);
  const [originSearchResults, setOriginSearchResults] = useState<GeocodedBangkokLocation[]>([]);
  const [originSearchStatus, setOriginSearchStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [location, setLocation] = useState<[number, number] | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [livePosition, setLivePosition] = useState<[number, number] | null>(null);
  const [originLabel, setOriginLabel] = useState('');
  const [originPlaceId, setOriginPlaceId] = useState('');
  const [manualMode, setManualMode] = useState<ManualMode>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const trackingWatchIdRef = useRef<number | null>(null);
  const hasTrackedFixRef = useRef(false);
  const [routeResults, setRouteResults] = useState<RouteView[]>([
    { mode: 'walking', status: 'idle' },
    { mode: 'driving', status: 'idle' },
    { mode: 'cycling', status: 'idle' },
    { mode: 'transit', status: 'unavailable' },
  ]);
  const [selectedMapPlace, setSelectedMapPlace] = useState<BangkokMapPlace | null>(null);
  const [clickedMapLocation, setClickedMapLocation] = useState<ClickedMapLocation | null>(null);
  const reverseLookupRef = useRef<AbortController | null>(null);
  const lastReverseLookupAtRef = useRef(0);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const reviewSummaries = useListReviewSummaries({
    query: { queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const [mapView, setMapView] = useState<MapView>('street');
  const [localizedBasemapReady, setLocalizedBasemapReady] = useState(false);
  const [mapViewport, setMapViewport] = useState<ViewportBounds | null>(null);
  const updateMapViewport = useCallback((bounds: ViewportBounds) => setMapViewport(bounds), []);
  const handleBasemapReady = useCallback(() => setLocalizedBasemapReady(true), []);
  useEffect(() => setLocalizedBasemapReady(false), [locale, mapView]);
  const [destinationId, setDestinationId] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('walking');
  const [focusHotelRoute, setFocusHotelRoute] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const handledHotelHandoffRef = useRef(false);

  useEffect(() => () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    reverseLookupRef.current?.abort();
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setHotelState('loading');
    setHotelError('');
    fetchBangkokMapPlaces({ force: hotelAttempt > 0, signal: controller.signal })
      .then((places) => {
        if (!active) return;
        knownMapPlacesRef.current = places;
        setHotels(places.filter((place) => place.category === 'Hotels'));
        setOsmGuidePlaces(places.filter((place) => place.category !== 'Hotels'));
        setHotelState('ready');
        setHotelError('');
        const fetchedCategories = new Set(places.map((place) => place.category));
        setEnabledCategories((current) => [...new Set([...current, ...fetchedCategories])]);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        const cached = knownMapPlacesRef.current;
        if (cached.length > 0) {
          setHotels(cached.filter((place) => place.category === 'Hotels'));
          setOsmGuidePlaces(cached.filter((place) => place.category !== 'Hotels'));
          setHotelState('stale');
          setHotelError('OpenStreetMap could not refresh all place pins. Showing saved Bangkok listings instead.');
          setEnabledCategories((current) => [...new Set([...current, ...cached.map((place) => place.category)])]);
          return;
        }
        setHotelState('error');
        const message = error instanceof OverpassHotelsError
          ? error.message
          : 'Bangkok listings could not be loaded from OpenStreetMap. The base map is still available.';
        setHotelError(message.includes('took too long') ? '' : message);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [hotelAttempt]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      mapRef.current?.invalidateSize({ animate: false });
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const allPlaces = useMemo(() => [...bangkokMapPlaces, ...hotels, ...osmGuidePlaces], [hotels, osmGuidePlaces]);
  const routePlaces = useMemo(() => [
    ...bangkokMapPlaces,
    ...allPlaces.filter((place) => place.category === 'Hotels' || place.category === 'Metro stations'),
  ], [allPlaces]);
  const nearbyCenter: [number, number] = location && isPointInBangkok(location) ? location : [13.7563, 100.5018];
  const nearbyGroups = useMemo(() => [
    { category: 'Hotels' as MapCategory, title: 'Hotels' },
    { category: 'Restaurants' as MapCategory, title: 'Restaurants & cafés' },
    { category: 'Metro stations' as MapCategory, title: 'Metro stations' },
  ].map((group) => ({
    ...group,
    places: allPlaces
      .filter((place) => place.category === group.category)
      .map((place) => ({ place, distance: straightLineDistance(nearbyCenter, place.position) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 4),
  })), [allPlaces, nearbyCenter[0], nearbyCenter[1]]);
  const availableCategories = useMemo(
    () => mapCategories.filter((category) => category === 'Hotels' || allPlaces.some((place) => place.category === category)),
    [allPlaces],
  );
  const visiblePlaces = useMemo(
    () => allPlaces.filter((place) => enabledCategories.includes(place.category) && (!mapViewport
      || (place.position[0] >= mapViewport.south && place.position[0] <= mapViewport.north
        && place.position[1] >= mapViewport.west && place.position[1] <= mapViewport.east))),
    [allPlaces, enabledCategories, mapViewport],
  );
  const matchingPlaces = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (term.length < 2) return [];
    return allPlaces.filter((place) => place.name.toLocaleLowerCase().includes(term)).slice(0, 7);
  }, [allPlaces, search]);
  useEffect(() => {
    const query = search.trim();
    if (!enableAddressSearch || query.length < 3) {
      setGeocodedResults([]);
      setGeocodeStatus('idle');
      return;
    }

    const controller = new AbortController();
    const delay = submitSearchImmediately.current ? 0 : 900;
    submitSearchImmediately.current = false;
    setGeocodeStatus('loading');
    let timedOut = false;
    let timeout: number | undefined;
    const timer = window.setTimeout(() => {
      timeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 10_000);
      searchWorldwideLocations(query, controller.signal, locale)
        .then((results) => {
          if (timeout !== undefined) window.clearTimeout(timeout);
          if (controller.signal.aborted) return;
          setGeocodedResults(results);
          setGeocodeStatus('ready');
        })
        .catch(() => {
          if (timeout !== undefined) window.clearTimeout(timeout);
          if (controller.signal.aborted && !timedOut) return;
          setGeocodedResults([]);
          setGeocodeStatus('error');
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      if (timeout !== undefined) window.clearTimeout(timeout);
      controller.abort();
    };
  }, [enableAddressSearch, locale, search, searchRequestVersion]);

  useEffect(() => {
    const query = originSearch.trim();
    if (query.length < 3) {
      setOriginSearchResults([]);
      setOriginSearchStatus('idle');
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    let timeout: number | undefined;
    const timer = window.setTimeout(() => {
      setOriginSearchStatus('loading');
      timeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 12_000);
      searchWorldwideLocations(query, controller.signal, locale)
        .then((results) => {
          if (timeout !== undefined) window.clearTimeout(timeout);
          if (controller.signal.aborted) return;
          setOriginSearchResults(results);
          setOriginSearchStatus('ready');
        })
        .catch(() => {
          if (timeout !== undefined) window.clearTimeout(timeout);
          if (controller.signal.aborted && !timedOut) return;
          setOriginSearchResults([]);
          setOriginSearchStatus('error');
        });
    }, 900);

    return () => {
      window.clearTimeout(timer);
      if (timeout !== undefined) window.clearTimeout(timeout);
      controller.abort();
    };
  }, [locale, originSearch]);
  const selectedDestination = destinationId === 'searched-destination'
    ? manualDestination
    : allPlaces.find((place) => place.id === destinationId);
  const reviewSummariesByPlace = useMemo(
    () => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])),
    [reviewSummaries.data?.summaries],
  );
  const selectedRoute = routeResults.find((route) => route.mode === travelMode);

  useEffect(() => {
    if (!location || !selectedDestination) {
      setRouteResults([
        { mode: 'walking', status: 'idle' },
        { mode: 'driving', status: 'idle' },
        { mode: 'cycling', status: 'idle' },
        { mode: 'transit', status: 'unavailable' },
      ]);
      return;
    }

    const controller = new AbortController();
    const origin = [...location] as [number, number];
    const destination = [...selectedDestination.position] as [number, number];
    const modes: RouteMode[] = ['walking', 'driving', 'cycling'];
    setRouteResults([
      ...modes.map((mode) => ({ mode, status: 'loading' as const })),
      { mode: 'transit', status: 'unavailable' },
    ]);
    const routeTimeout = window.setTimeout(() => {
      controller.abort();
      setRouteResults((current) => current.map((route) => route.status === 'loading'
        ? { ...route, status: 'error', errorMessage: 'Routing took too long to respond. The map is still available.' }
        : route));
    }, 15_000);

    Promise.all(modes.map(async (mode): Promise<RouteView> => {
      try {
        const route = await fetchBangkokRoute(origin, destination, mode, controller.signal);
        return {
          mode,
          status: 'ready',
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          coordinates: route.coordinates,
          steps: route.steps,
        };
      } catch (error) {
        return {
          mode,
          status: 'error',
          errorMessage: error instanceof Error ? error.message : 'Route could not be calculated.',
        };
      }
    })).then((results) => {
      window.clearTimeout(routeTimeout);
      if (!controller.signal.aborted) setRouteResults([...results, { mode: 'transit', status: 'unavailable' }]);
    });

    return () => {
      window.clearTimeout(routeTimeout);
      controller.abort();
    };
  }, [location?.[0], location?.[1], trackingEnabled, selectedDestination?.id, selectedDestination?.position[0], selectedDestination?.position[1]]);

  const exploreMapPoint = useCallback((point: [number, number]) => {
    if (!isPointInBangkok(point)) return;
    reverseLookupRef.current?.abort();
    setSelectedMapPlace(null);
    setSearchOpen(false);
    const id = `map-${point[0].toFixed(5)}-${point[1].toFixed(5)}`;
    setClickedMapLocation({ id, position: point, name: 'Looking up this Bangkok location…', loading: true });
    if (Date.now() - lastReverseLookupAtRef.current < 1_000) {
      setClickedMapLocation({ id, position: point, name: 'Bangkok map location', address: 'Wait a moment before looking up another place.', loading: false });
      return;
    }
    lastReverseLookupAtRef.current = Date.now();
    const query = new URLSearchParams({
      format: 'jsonv2',
      lat: String(point[0]),
      lon: String(point[1]),
      zoom: '18',
      addressdetails: '1',
      extratags: '1',
      'accept-language': 'en',
    });
    const controller = new AbortController();
    reverseLookupRef.current = controller;
    let lookupTimedOut = false;
    const lookupTimeout = window.setTimeout(() => {
      lookupTimedOut = true;
      controller.abort();
    }, 8_000);
    fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Location lookup failed.');
        return response.json() as Promise<{ name?: string; display_name?: string; extratags?: Record<string, string> }>;
      })
      .then((result) => {
        const taggedImage = result.extratags?.image;
        const commonsFile = result.extratags?.wikimedia_commons?.replace(/^File:/i, '').trim();
        const imageUrl = taggedImage && /^https?:\/\//i.test(taggedImage)
          ? taggedImage
          : commonsFile
            ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commonsFile)}?width=960`
            : undefined;
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: result.name || result.display_name?.split(',')[0] || 'Bangkok map location',
          address: result.display_name,
          imageUrl,
          imageCredit: imageUrl ? 'OpenStreetMap linked image' : undefined,
          loading: false,
        } : current);
      })
      .catch(() => {
        if (controller.signal.aborted && !lookupTimedOut) return;
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: 'Bangkok map location',
          address: 'Place name unavailable; showing the selected coordinates.',
          loading: false,
        } : current);
      })
      .finally(() => {
        window.clearTimeout(lookupTimeout);
        if (reverseLookupRef.current === controller) reverseLookupRef.current = null;
      });
  }, []);

  const selectMapPlace = useCallback((place: BangkokMapPlace) => {
    setSelectedMapPlace(place);
    setClickedMapLocation(null);
  }, []);

  const speakGuide = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) {
      setLocationStatus({ kind: 'error', message: 'Voice playback is not supported in this browser.' });
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.onstart = () => setVoicePlaying(true);
    utterance.onend = () => setVoicePlaying(false);
    utterance.onerror = () => setVoicePlaying(false);
    window.speechSynthesis.speak(utterance);
  }, [locale]);

  const stopVoice = useCallback(() => {
    window.speechSynthesis?.cancel();
    setVoicePlaying(false);
  }, []);

  const setStartingPoint = useCallback((point: [number, number], label: string, message: string, placeId = 'map-selected') => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    setTrackingEnabled(false);
    setLocation(point);
    setLocationAccuracy(null);
    setOriginLabel(label);
    setOriginPlaceId(placeId);
    setManualMode(null);
    setLocationStatus({ kind: 'success', message });
    const map = mapRef.current;
    if (!map) return;
    if (isPointInBangkok(point)) {
      map.setMaxBounds(BANGKOK_CITY_BOUNDS);
      map.setMinZoom(11);
      map.flyTo(point, 14, { duration: 0.7 });
    } else {
      const bounds = latLngBounds(BANGKOK_CITY_BOUNDS);
      bounds.extend(point);
      map.setMaxBounds(WORLD_MAP_BOUNDS);
      map.setMinZoom(2);
      map.flyToBounds(bounds.pad(0.12), { duration: 0.8, maxZoom: 5 });
    }
  }, []);

  const pickMapOrigin = useCallback((point: [number, number]) => {
    if (!isPointInBangkok(point)) {
      setLocationStatus({ kind: 'error', message: 'Choose a starting point inside Bangkok.' });
      return;
    }
    setStartingPoint(point, 'Map-selected starting point', 'Your route start was set from the map.', 'map-selected');
  }, [setStartingPoint]);

  const setDestination = (place: BangkokMapPlace) => {
    setManualDestination(null);
    setDestinationId(place.id);
    setEnabledCategories((current) => current.includes(place.category) ? current : [...current, place.category]);
  };

  const openMapPicker = () => {
    setManualMode('map');
    setLocationStatus({ kind: 'success', message: 'Click a point inside Bangkok to set your route start.' });
    mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const requestLocation = () => {
    const previousOriginId = originPlaceId;
    if (!navigator.geolocation) {
      setLocationStatus({ kind: 'error', message: 'Location sharing is not available in this browser. You can still browse the map.' });
      return;
    }
    setOriginPlaceId('current');
    setLocationLoading(true);
    setLocationStatus(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        const outsideBangkok = !isPointInBangkok(point);
        const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null;
        setLocationLoading(false);
        setManualMode(null);
        setLocation(point);
        setLocationAccuracy(accuracy);
        setOriginLabel('Current location');
        setOriginPlaceId('current');
        const map = mapRef.current;
        map?.setMaxBounds(outsideBangkok ? WORLD_MAP_BOUNDS : BANGKOK_CITY_BOUNDS);
        map?.setMinZoom(outsideBangkok ? 2 : 11);
        if (outsideBangkok) {
          const viewBounds = latLngBounds(BANGKOK_CITY_BOUNDS);
          viewBounds.extend(point);
          map?.flyToBounds(viewBounds, { padding: [32, 32], maxZoom: 14, duration: 0.8 });
        } else {
          map?.flyTo(point, 14, { duration: 0.7 });
        }
        if (accuracy !== null && accuracy > 2_000) {
          setLocationStatus({ kind: 'success', message: 'Your device returned an approximate location. Enable precise location in browser/device settings and retry.' });
        } else if (!outsideBangkok) {
          setLocationStatus({ kind: 'success', message: 'Your location is ready. Choose any Bangkok place as your destination.' });
        } else {
          setLocationStatus({ kind: 'success', message: 'Your location is outside Bangkok. The map zoomed out to include it; guide listings remain Bangkok-only.' });
        }
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. You can allow it in browser settings or continue browsing without it.'
          : error.code === error.TIMEOUT
            ? 'Your location took too long to load. Please try again when you have a clearer signal.'
            : 'Your location could not be determined. Check browser permissions and try again.';
        setOriginPlaceId(previousOriginId);
        setLocationLoading(false);
        setLocationStatus({ kind: 'error', message });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 25_000 },
    );
  };

  const startLiveTracking = () => {
    if (!navigator.geolocation) {
      setLocationStatus({ kind: 'error', message: 'Live location is not supported in this browser.' });
      return;
    }
    if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
    hasTrackedFixRef.current = false;
    setTrackingEnabled(true);
    setLocationAccuracy(null);
    setOriginPlaceId('current');
    setOriginLabel('Live location');
    setLocationStatus({ kind: 'success', message: 'Waiting for a location fix. Your live location stays in this browser session.' });
    trackingWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        const outsideBangkok = !isPointInBangkok(point);
        setLivePosition(point);
        setLocationAccuracy(Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null);
        setLocation((current) => {
          if (!current || !hasTrackedFixRef.current) {
            hasTrackedFixRef.current = true;
            return point;
          }
          const radians = Math.PI / 180;
          const dLat = (point[0] - current[0]) * radians;
          const dLng = (point[1] - current[1]) * radians;
          const a = Math.sin(dLat / 2) ** 2
            + Math.cos(current[0] * radians) * Math.cos(point[0] * radians) * Math.sin(dLng / 2) ** 2;
          return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) < 300 ? current : point;
        });
        setLocationStatus({ kind: 'success', message: 'Live location is on. Location is used only for this visit and is not saved.' });
        const map = mapRef.current;
        map?.setMaxBounds(outsideBangkok ? WORLD_MAP_BOUNDS : BANGKOK_CITY_BOUNDS);
        map?.setMinZoom(outsideBangkok ? 2 : 11);
        map?.panTo(point, { animate: true, duration: 0.35 });
      },
      (error) => {
        if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
        trackingWatchIdRef.current = null;
        setTrackingEnabled(false);
        const message = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Allow it in browser settings to use live tracking.'
          : error.code === error.TIMEOUT
            ? 'The live location fix timed out. Check your signal and try again.'
            : 'Live location could not be determined. Check browser permissions and try again.';
        setLocationStatus({ kind: 'error', message });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
  };

  const stopLiveTracking = () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    setTrackingEnabled(false);
    if (livePosition) setLocation(livePosition);
    setOriginLabel((current) => current === 'Live location' ? 'Current location' : current);
    setLocationStatus({ kind: 'success', message: 'Live tracking stopped.' });
  };

  const chooseOrigin = (value: string) => {
    if (value === 'current') {
      requestLocation();
      return;
    }
    if (value === 'map-selected' || value === 'manual-location') return;
    if (!value) {
      if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
      trackingWatchIdRef.current = null;
      setTrackingEnabled(false);
      setLocation(null);
      setOriginLabel('');
      setOriginPlaceId('');
      setManualMode(null);
      setLocationStatus(null);
      return;
    }
    const place = allPlaces.find((item) => item.id === value);
    if (place) setStartingPoint(place.position, place.name, `Route start set to ${place.name}.`, place.id);
  };

  const toggleCategory = (category: MapCategory) => {
    setEnabledCategories((current) => current.includes(category)
      ? current.filter((item) => item !== category)
      : [...current, category]);
  };

  const chooseSearchResult = (place: BangkokMapPlace) => {
    setSelectedGeocodedLocation(null);
    setManualDestination(null);
    setClickedMapLocation(null);
    selectMapPlace(place);
    setDestinationId(place.id);
    setSearch(place.name);
    setSearchOpen(false);
    setEnabledCategories((current) => current.includes(place.category) ? current : [...current, place.category]);
    flyToPlace(mapRef.current, place);
  };

  const chooseGeocodedResult = (result: GeocodedBangkokLocation) => {
    setSelectedGeocodedLocation(result);
    setManualDestination(result);
    setDestinationId('searched-destination');
    setSelectedMapPlace(null);
    setClickedMapLocation({ id: result.id, position: result.position, name: result.name, address: result.address, loading: false });
    setSearchOpen(false);
    const map = mapRef.current;
    if (!map) return;
    const origin = trackingEnabled && livePosition ? livePosition : location;
    if (!isPointInBangkok(result.position)) {
      map.setMaxBounds(WORLD_MAP_BOUNDS);
      map.setMinZoom(2);
    }
    if (origin) {
      map.fitBounds(latLngBounds(origin, result.position).pad(0.12), { maxZoom: 13, animate: true, duration: 0.75 });
    } else {
      map.flyTo(latLng(result.position), Math.min(18, Math.max(map.getZoom(), 13)), { duration: 0.75 });
    }
  };

  useEffect(() => {
    if (handledHotelHandoffRef.current) return;
    handledHotelHandoffRef.current = true;
    const destination = consumeHotelDestination();
    if (!destination) return;

    const result: GeocodedBangkokLocation = {
      id: `hotel:${destination.id}`,
      name: destination.name,
      address: destination.address,
      category: 'Hotels',
      position: destination.position,
      ...(destination.imageUrl ? { imageUrl: destination.imageUrl } : {}),
      ...(destination.description ? { description: destination.description } : {}),
    };
    setSelectedGeocodedLocation(result);
    setManualDestination(result);
    setDestinationId('searched-destination');
    setSelectedMapPlace(null);
    setClickedMapLocation(null);
    setSearch(destination.name);
    setSearchOpen(false);
    setEnabledCategories((current) => current.includes('Hotels') ? current : [...current, 'Hotels']);
    setFocusHotelRoute(true);
    mapRef.current?.flyTo(latLng(destination.position), 15, { duration: 0.7 });
    startLiveTracking();
  }, [startLiveTracking]);

  useEffect(() => {
    if (!focusHotelRoute || !selectedGeocodedLocation) return;
    const origin = trackingEnabled && livePosition ? livePosition : location;
    const map = mapRef.current;
    if (!origin || !map) return;
    map.fitBounds(latLngBounds(origin, selectedGeocodedLocation.position).pad(0.12), { maxZoom: 14, animate: true, duration: 0.75 });
    setFocusHotelRoute(false);
  }, [focusHotelRoute, livePosition, location, selectedGeocodedLocation, trackingEnabled]);

  const chooseWorldwideOrigin = (result: GeocodedBangkokLocation) => {
    setOriginSearch('');
    setOriginSearchResults([]);
    setOriginSearchOpen(false);
    setStartingPoint(
      result.position,
      result.name,
      `${result.name} is set as your route starting point.`,
      'manual-location',
    );
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchOpen(true);
    if (enableAddressSearch && geocodedResults[0]) {
      chooseGeocodedResult(geocodedResults[0]);
      return;
    }
    if (enableAddressSearch && geocodeStatus === 'loading') return;
    if (matchingPlaces[0]) {
      chooseSearchResult(matchingPlaces[0]);
      return;
    }
    if (enableAddressSearch && search.trim().length >= 3) {
      submitSearchImmediately.current = true;
      setSearchRequestVersion((version) => version + 1);
    }
  };

  const toggleFullscreen = async () => {
    const container = mapWrapRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await container.requestFullscreen();
    } catch {
      setLocationStatus({ kind: 'error', message: 'Fullscreen is not available in this browser. The map remains fully usable.' });
    }
  };

  const routeHref = location && selectedDestination && travelMode !== 'transit'
    ? directionsLink(location, selectedDestination.position, travelMode)
    : undefined;
  const transitDirectionsHref = location && selectedDestination
    ? googleMapsTransitLink(location, selectedDestination.position, locale)
    : undefined;

  return (
    <section className="bangkok-map" aria-label="Bangkok City Map">
      <div className="bangkok-map__toolbar">
        <div className="bangkok-map__toolbar-search-wrap">
          <form className="bangkok-map__search" onSubmit={submitSearch}>
            {!enableAddressSearch && <Search size={15} aria-hidden="true" />}
            <input
              id="bangkok-map-search"
              type="search"
              autoComplete="off"
              maxLength={160}
              value={search}
              placeholder={enableAddressSearch ? 'Search a place, street or address' : 'Find a place in Bangkok'}
              aria-label={enableAddressSearch ? 'Search a place, street or address' : 'Search Bangkok places'}
              aria-expanded={searchOpen && (matchingPlaces.length > 0 || geocodedResults.length > 0 || geocodeStatus !== 'idle')}
              aria-controls="bangkok-map-search-results"
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
              onChange={(event) => { setSearch(event.target.value); setGeocodedResults([]); setGeocodeStatus('idle'); setSelectedGeocodedLocation(null); setSearchOpen(true); }}
              data-testid="input-map-search"
            />
            {search && <button type="button" className="bangkok-map__search-clear" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSearch(''); setGeocodedResults([]); setGeocodeStatus('idle'); setSelectedGeocodedLocation(null); setSearchOpen(false); }}><X size={14} /></button>}
            {enableAddressSearch && <button type="submit" className="bangkok-map__search-submit" aria-label="Search Bangkok map" title="Search Bangkok map" onMouseDown={(event) => event.preventDefault()}><Search size={15} /></button>}
          </form>
          {searchOpen && (matchingPlaces.length > 0 || geocodedResults.length > 0 || (enableAddressSearch && geocodeStatus !== 'idle')) && (
            <div className="bangkok-map__suggestions" id="bangkok-map-search-results" role="listbox" aria-label="Bangkok map search results">
              {geocodedResults.map((result) => <button key={result.id} type="button" role="option" aria-selected={selectedGeocodedLocation?.id === result.id} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseGeocodedResult(result)} data-testid={`option-map-search-osm-${result.id}`}>
                <strong>{result.name}</strong><small>OpenStreetMap · {result.category}</small><small className="bangkok-map__suggestion-address">{result.address}</small>
              </button>)}
              {matchingPlaces.map((place) => <button key={place.id} type="button" role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseSearchResult(place)} data-testid={`option-map-search-guide-${place.id}`}>
                <strong>{place.name}</strong><small>Guide marker · {place.category}</small>
              </button>)}
              {enableAddressSearch && geocodeStatus === 'loading' && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-loading">Searching locations…</div>}
              {enableAddressSearch && geocodeStatus === 'error' && geocodedResults.length === 0 && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-error">Location search is unavailable. Try again shortly.</div>}
              {enableAddressSearch && geocodeStatus === 'ready' && geocodedResults.length === 0 && matchingPlaces.length === 0 && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-empty">No matching location found.</div>}
            </div>
          )}
        </div>
        <div className="bangkok-map__tools">
          <button className="bangkok-map__button" type="button" onClick={requestLocation} disabled={locationLoading} data-testid="button-map-location">
            <LocateFixed size={14} />{locationLoading ? 'Finding location…' : location ? 'Refresh location' : 'Use my location'}
          </button>
          <button className="bangkok-map__button" type="button" onClick={trackingEnabled ? stopLiveTracking : startLiveTracking} data-testid="button-map-live-tracking" aria-pressed={trackingEnabled}>
            <LocateFixed size={14} />{trackingEnabled ? 'Stop live tracking' : 'Start live tracking'}
          </button>
        </div>
      </div>

      {selectedGeocodedLocation && <div className="bangkok-map__search-selected" role="status" data-testid="status-map-search-selected">
        <span><Check size={14} /> Showing <strong>{selectedGeocodedLocation.name}</strong> · {selectedGeocodedLocation.position[0].toFixed(5)}, {selectedGeocodedLocation.position[1].toFixed(5)}</span>
        <button type="button" onClick={() => setSelectedGeocodedLocation(null)}>Clear pin</button>
      </div>}

      {availableCategories.length > 0 && <section className="bangkok-map__filter-panel">
        <div className="bangkok-map__filter-heading">
          <span>Map categories</span>
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {filtersOpen ? 'Hide filters' : 'Show filters'}
          </button>
        </div>
        {filtersOpen && <div className="bangkok-map__filters" role="group" aria-label="Map categories">
          {availableCategories.map((category) => {
            const pressed = enabledCategories.includes(category);
            return <button
              key={category}
              type="button"
              className="bangkok-map__filter"
              style={{ '--category-color': categoryColors[category] } as CSSProperties}
              aria-pressed={pressed}
              onClick={() => toggleCategory(category)}
              data-testid={`toggle-map-category-${category.toLowerCase()}`}
            >
              <CategorySymbol category={category} className="bangkok-map__filter-mark" />{category}
            </button>;
          })}
        </div>}
      </section>}

      <div className="bangkok-map__canvas" ref={mapWrapRef}>
        <button
          className="bangkok-map__view-toggle"
          type="button"
          aria-label={mapView === 'street' ? 'Satellite view' : 'Street map'}
          title={mapView === 'street' ? 'Satellite view' : 'Street map'}
          aria-pressed={mapView === 'satellite'}
          onClick={() => setMapView((current) => current === 'street' ? 'satellite' : 'street')}
          data-testid="button-map-view-toggle"
        >
          {mapView === 'street' ? <Satellite size={15} aria-hidden="true" /> : <MapIcon size={15} aria-hidden="true" />}
          <span>{mapView === 'street' ? 'Satellite view' : 'Street map'}</span>
        </button>
        <MapContainer
          center={[13.7563, 100.5018]}
          zoom={11}
          minZoom={11}
          maxZoom={19}
          maxBounds={BANGKOK_CITY_BOUNDS}
          maxBoundsViscosity={1}
          scrollWheelZoom
          zoomControl
        >
          <MapReference mapRef={mapRef} />
          <MapLocationBounds outsideBangkok={Boolean(
            (location && !isPointInBangkok(location))
            || (selectedDestination && !isPointInBangkok(selectedDestination.position)),
          )} />
          <MapResizeObserver />
          <MapViewportObserver onChange={updateMapViewport} />
          <MapClickHandler active={manualMode === 'map'} onPick={pickMapOrigin} onExplore={exploreMapPoint} />
          <LocalizedBasemapLayer locale={locale} labelsOnly={mapView === 'satellite'} onReady={handleBasemapReady} />
          {mapView === 'satellite'
            ? <TileLayer
              attribution='Imagery &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, Vantor, Earthstar Geographics, and the GIS User Community · Powered by <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            : !localizedBasemapReady && <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />}
          {visiblePlaces.map((place) => <Marker key={place.id} position={place.position} icon={icons[place.category]} eventHandlers={{ click: () => selectMapPlace(place) }}>
            <Tooltip
              direction="top"
              offset={[0, -8]}
              permanent={mapView === 'satellite'}
              className={mapView === 'satellite' ? 'bangkok-map__satellite-tooltip' : undefined}
            >{place.name}</Tooltip>
            <Popup>
              <div className="bangkok-map__popup">
                {place.imageUrl && <img className="bangkok-map__popup-image" src={place.imageUrl} alt={place.imageAlt || place.name} loading="lazy" />}
                <span className="bangkok-map__popup-category">{place.category}</span>
                <strong>{place.name}</strong>
                {place.description && <p>{place.description}</p>}
                {place.imageCredit && <small className="bangkok-map__photo-credit">Photo: {place.imageCredit}</small>}
                <div className="bangkok-map__popup-facts">
                  <span>{place.coordinatesSource === 'osm' ? 'OpenStreetMap location' : 'Bangkok guide location'} · {place.position[0].toFixed(5)}, {place.position[1].toFixed(5)}</span>
                  {place.address && <span>Address: {place.address}</span>}
                  {place.stars && <span>OSM listing rating: {place.stars}</span>}
                  {place.propertyType && <span>Stay type: {place.propertyType}</span>}
                  {place.openingHours && <span>Opening hours: {place.openingHours}</span>}
                  {place.cuisine && <span>Cuisine: {place.cuisine}</span>}
                  {place.operator && <span>Operator: {place.operator}</span>}
                  {place.phone && <span>Phone: {place.phone}</span>}
                  {place.website && <span>Website: {safeWebsiteUrl(place.website)
                    ? <a href={safeWebsiteUrl(place.website)} target="_blank" rel="noopener noreferrer">{place.website}</a>
                    : place.website}</span>}
                </div>
                {(() => {
                  const guideId = place.guideEntryId || (place.id.startsWith('guide-') ? place.id.slice('guide-'.length) : place.id);
                  const rating = reviewSummariesByPlace.get(guideId);
                  return rating?.total ? <span className="bangkok-map__popup-rating"><strong>★ {rating.averageRating?.toFixed(1) ?? 'Rated'}</strong> · {rating.total} traveler {rating.total === 1 ? 'review' : 'reviews'}</span> : place.guideCategory ? <span className="bangkok-map__popup-rating">No traveler ratings yet</span> : null;
                })()}
                <div className="bangkok-map__popup-actions">
                  <button type="button" onClick={() => { setDestination(place); selectMapPlace(place); }}>{destinationId === place.id ? 'Destination selected' : 'Set as destination'}</button>
                  <button type="button" onClick={() => { selectMapPlace(place); speakGuide(`${place.name}. ${place.description || ''} ${place.address || ''} ${place.openingHours ? `Opening hours: ${place.openingHours}.` : ''}`); }}>Listen to guide</button>
                  {place.guideCategory && <button type="button" onClick={() => onOpenGuideCategory(place.guideCategory!)}>Open guide</button>}
                </div>
              </div>
            </Popup>
          </Marker>)}
          {selectedRoute?.status === 'ready' && selectedRoute.coordinates && travelMode !== 'transit' && <>
            <Polyline positions={selectedRoute.coordinates} pathOptions={{ color: '#111827', weight: 11, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }} />
            <Polyline positions={selectedRoute.coordinates} pathOptions={{ color: '#ffffff', weight: 7, opacity: 0.98, lineCap: 'round', lineJoin: 'round' }} />
            <Polyline
              positions={selectedRoute.coordinates}
              pathOptions={{
                color: routeColors[travelMode],
                weight: 4.5,
                opacity: 1,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: travelMode === 'walking' ? '2 6' : travelMode === 'cycling' ? '9 6' : undefined,
              }}
            />
          </>}
          {clickedMapLocation && <Marker key={clickedMapLocation.id} position={clickedMapLocation.position} icon={searchResultIcon}>
            <Tooltip direction="top" offset={[0, -10]} permanent>{clickedMapLocation.name}</Tooltip>
            <Popup>
              <div className="bangkok-map__popup">
                {clickedMapLocation.imageUrl && <img className="bangkok-map__popup-image" src={clickedMapLocation.imageUrl} alt={`Photo of ${clickedMapLocation.name}`} loading="lazy" />}
                <span className="bangkok-map__popup-category">OpenStreetMap location</span>
                <strong>{clickedMapLocation.name}</strong>
                {clickedMapLocation.loading ? <p>Looking up place details…</p> : <p>{clickedMapLocation.address || 'Place details are unavailable.'}</p>}
                {clickedMapLocation.imageCredit && <small className="bangkok-map__photo-credit">Photo: {clickedMapLocation.imageCredit}</small>}
                <span>{clickedMapLocation.position[0].toFixed(5)}, {clickedMapLocation.position[1].toFixed(5)}</span>
                <div className="bangkok-map__popup-actions">
                  <button type="button" onClick={() => { setStartingPoint(clickedMapLocation.position, clickedMapLocation.name, 'Route start set from the selected map location.', 'map-selected'); }}>Use as starting point</button>
                </div>
              </div>
            </Popup>
          </Marker>}
          {(trackingEnabled ? livePosition : location) && locationAccuracy !== null && <Circle center={(trackingEnabled ? livePosition : location)!} radius={locationAccuracy} pathOptions={{ color: '#397cb2', weight: 1, fillColor: '#397cb2', fillOpacity: 0.1 }} />}
          {trackingEnabled && livePosition && <CircleMarker center={livePosition} radius={18} pathOptions={{ color: '#397cb2', weight: 2, fillColor: '#397cb2', fillOpacity: 0.15 }} />}
          {selectedGeocodedLocation && <Marker key={selectedGeocodedLocation.id} position={selectedGeocodedLocation.position} icon={selectedGeocodedLocation.category === 'Hotels' ? icons.Hotels : searchResultIcon}>
            <Tooltip direction="top" offset={[0, -10]} permanent>{selectedGeocodedLocation.name}</Tooltip>
            <Popup>
              <div className="bangkok-map__popup">
                {selectedGeocodedLocation.imageUrl && <img className="bangkok-map__popup-image" src={selectedGeocodedLocation.imageUrl} alt={`Photo of ${selectedGeocodedLocation.name}`} loading="lazy" />}
                <span className="bangkok-map__popup-category">{selectedGeocodedLocation.category === 'Hotels' ? 'Bangkok hotel' : 'OpenStreetMap location'}</span>
                <strong>{selectedGeocodedLocation.name}</strong>
                <p>{selectedGeocodedLocation.description || selectedGeocodedLocation.address}</p>
                {selectedGeocodedLocation.description && selectedGeocodedLocation.address && <small>{selectedGeocodedLocation.address}</small>}
                <div className="bangkok-map__popup-facts">
                  <span>OSM coordinates: {selectedGeocodedLocation.position[0].toFixed(6)}, {selectedGeocodedLocation.position[1].toFixed(6)}</span>
                  <span>Place type: {selectedGeocodedLocation.category}</span>
                </div>
              </div>
            </Popup>
          </Marker>}
          {(trackingEnabled ? livePosition : location) && <Marker position={(trackingEnabled ? livePosition : location)!} icon={userIcon}><Tooltip direction="top" offset={[0, -8]} permanent={mapView === 'satellite'} className={mapView === 'satellite' ? 'bangkok-map__satellite-tooltip' : undefined}>{originLabel}</Tooltip><Popup><div className="bangkok-map__popup"><span className="bangkok-map__popup-category">{trackingEnabled ? 'Live location' : originLabel === 'Current location' ? 'Your location' : 'Route start'}</span><strong>{originLabel}</strong>{(originLabel === 'Current location' || trackingEnabled) && <p>Shared from this browser for this visit.</p>}<span>{(trackingEnabled ? livePosition : location)![0].toFixed(5)}, {(trackingEnabled ? livePosition : location)![1].toFixed(5)}</span>{locationAccuracy !== null && <span>Location accuracy: ±{formatLocationAccuracy(locationAccuracy)}</span>}</div></Popup></Marker>}
        </MapContainer>
        {manualMode === 'map' && <div className="bangkok-map__pick-banner" role="status">
          <span>Click a point inside Bangkok to set your route start.</span>
          <button type="button" onClick={() => setManualMode(null)}>Cancel</button>
        </div>}
        <button type="button" className="bangkok-map__fullscreen" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit fullscreen map' : 'View map fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'View fullscreen'} data-testid="button-map-fullscreen">
          {fullscreen ? <X size={17} /> : <Expand size={17} />}
        </button>
      </div>

      <div className="bangkok-map__legend" aria-label="Map marker legend">
        <span className="bangkok-map__legend-title">Map key</span>
        {availableCategories.map((category) => <span key={category} className="bangkok-map__legend-item" style={{ '--category-color': categoryColors[category] } as CSSProperties}><CategorySymbol category={category} className="bangkok-map__legend-mark" />{category}</span>)}
        {location && <span className="bangkok-map__legend-item"><UserLocationSymbol className="bangkok-map__legend-mark" />{trackingEnabled ? 'Live location' : originLabel === 'Current location' ? 'Your location' : 'Route start'}</span>}
      </div>

      <section className="bangkok-map__nearby" aria-labelledby="map-nearby-title" data-testid="section-map-nearby">
        <header>
          <div>
            <span className="bangkok-map__popup-category">Bangkok listings</span>
            <h2 id="map-nearby-title">Nearby places</h2>
            <p>{location && isPointInBangkok(location) ? 'Closest to your current location.' : 'Closest to central Bangkok. Allow location access to sort around you.'} Distances are straight-line estimates.</p>
          </div>
        </header>
        <div className="bangkok-map__nearby-groups">
          {nearbyGroups.map((group) => <section className="bangkok-map__nearby-group" key={group.category} aria-label={`Nearby ${group.title.toLowerCase()}`}>
            <h3>{group.title}</h3>
            {group.places.length ? group.places.map(({ place, distance }) => <button
              className="bangkok-map__nearby-place"
              type="button"
              key={place.id}
              onClick={() => {
                setDestination(place);
                selectMapPlace(place);
                flyToPlace(mapRef.current, place);
              }}
              data-testid={`button-nearby-place-${place.id}`}
            >
              {place.imageUrl ? <img src={place.imageUrl} alt="" loading="lazy" /> : <span className="bangkok-map__nearby-image-fallback" aria-hidden="true">{place.category === 'Hotels' ? 'STAY' : place.category === 'Restaurants' ? 'EAT' : 'RAIL'}</span>}
              <span className="bangkok-map__nearby-copy"><strong>{place.name}</strong><small>{place.propertyType || place.description || group.title}</small></span>
              <span className="bangkok-map__nearby-distance">{distance < 1_000 ? `${Math.round(distance)} m` : `${(distance / 1_000).toFixed(1)} km`}</span>
            </button>) : <p className="bangkok-map__nearby-empty">{hotelState === 'loading' ? 'Loading Bangkok listings…' : 'No matching OpenStreetMap listing is available here.'}</p>}
          </section>)}
        </div>
        <small className="bangkok-map__nearby-source">OpenStreetMap listings are community-maintained; coverage and opening information can vary.</small>
      </section>

      {selectedMapPlace && <article className="bangkok-map__place-detail" data-testid={`card-map-place-${selectedMapPlace.id}`}>
        {selectedMapPlace.imageUrl
          ? <img className="bangkok-map__place-image" src={selectedMapPlace.imageUrl} alt={selectedMapPlace.imageAlt || selectedMapPlace.name} loading="lazy" />
          : <div className="bangkok-map__place-image-placeholder" aria-label="No verified photo is available for this location">Photo not available</div>}
        <div className="bangkok-map__place-copy">
          <span className="bangkok-map__popup-category">{selectedMapPlace.category}</span>
          <h3>{selectedMapPlace.name}</h3>
          {selectedMapPlace.description && <p>{selectedMapPlace.description}</p>}
          {selectedMapPlace.imageCredit && <small className="bangkok-map__photo-credit">Photo: {selectedMapPlace.imageCredit}</small>}
          <div className="bangkok-map__popup-facts">
            {selectedMapPlace.address && <span>Address: {selectedMapPlace.address}</span>}
            {selectedMapPlace.openingHours && <span>Opening hours: {selectedMapPlace.openingHours}</span>}
            {selectedMapPlace.cuisine && <span>Cuisine: {selectedMapPlace.cuisine}</span>}
            {selectedMapPlace.operator && <span>Operator: {selectedMapPlace.operator}</span>}
            {selectedMapPlace.phone && <span>Phone: {selectedMapPlace.phone}</span>}
          </div>
          {(() => {
            const id = selectedMapPlace.guideEntryId || (selectedMapPlace.id.startsWith('guide-') ? selectedMapPlace.id.slice('guide-'.length) : selectedMapPlace.id);
            const rating = reviewSummariesByPlace.get(id);
            return rating?.total
              ? <span className="bangkok-map__popup-rating"><strong>★ {rating.averageRating?.toFixed(1) ?? 'Rated'}</strong> · {rating.total} traveler {rating.total === 1 ? 'review' : 'reviews'}</span>
              : selectedMapPlace.guideCategory ? <span className="bangkok-map__popup-rating">No traveler ratings yet</span> : null;
          })()}
          <div className="bangkok-map__popup-actions">
            <button type="button" onClick={() => { setDestination(selectedMapPlace); setLocationStatus({ kind: 'success', message: `${selectedMapPlace.name} is set as your destination.` }); }} data-testid="button-map-place-destination">Set as destination</button>
            <button type="button" onClick={() => voicePlaying ? stopVoice() : speakGuide(`${selectedMapPlace.name}. ${selectedMapPlace.description || ''} ${selectedMapPlace.address || ''} ${selectedMapPlace.openingHours ? `Opening hours: ${selectedMapPlace.openingHours}.` : ''}`)} aria-pressed={voicePlaying} data-testid="button-map-place-voice">
              {voicePlaying ? <><VolumeX size={14} />Stop voice guide</> : <><Volume2 size={14} />Listen to place guide</>}
            </button>
            {selectedMapPlace.guideCategory && <button type="button" onClick={() => onOpenGuideCategory(selectedMapPlace.guideCategory!)}>Open full guide</button>}
          </div>
        </div>
      </article>}
      {clickedMapLocation && <div className="bangkok-map__clicked-location" role="status" data-testid="status-map-clicked-location">
        {clickedMapLocation.imageUrl && <img className="bangkok-map__clicked-image" src={clickedMapLocation.imageUrl} alt={`Photo of ${clickedMapLocation.name}`} loading="lazy" />}
        <span><strong>{clickedMapLocation.name}</strong>{clickedMapLocation.loading ? ' · Loading place details…' : clickedMapLocation.address ? ` · ${clickedMapLocation.address}` : ' · Place details are unavailable.'}</span>
        <span>{clickedMapLocation.position[0].toFixed(5)}, {clickedMapLocation.position[1].toFixed(5)}</span>
      </div>}

      {hotelState === 'loading' && <div className="bangkok-map__status" role="status">
        <span className="bangkok-map__status-text">Hotel, restaurant and metro pins are loading separately; the base map is ready.</span>
      </div>}
      {(hotelState === 'error' || hotelState === 'stale') && hotelError && <div className={`bangkok-map__status${hotelState === 'error' ? ' bangkok-map__status--error' : ''}`} role={hotelState === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text"><AlertCircle size={15} />{hotelError}</span>
      </div>}
      {hotelState === 'ready' && hotels.length === 0 && <div className="bangkok-map__status" role="status">OpenStreetMap returned no English-named hotel pins inside Bangkok. Existing map and guide places are still available.</div>}
      {locationStatus && <div className={`bangkok-map__status bangkok-map__status--${locationStatus.kind}`} role={locationStatus.kind === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text">{locationStatus.kind === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}{locationStatus.message}</span>
        {locationStatus.kind === 'error' && <button type="button" className="bangkok-map__status-dismiss" aria-label="Dismiss message" onClick={() => setLocationStatus(null)}><X size={14} /></button>}
      </div>}

      <div className="bangkok-map__route">
        <div className="bangkok-map__route-title"><Navigation size={16} /><span>Plan a route</span></div>
        <div className="bangkok-map__route-fields">
          <label>Your location
            <select
              value={originPlaceId}
              disabled={locationLoading}
              onChange={(event) => chooseOrigin(event.target.value)}
              data-testid="select-map-origin"
            >
              <option value="">Choose a starting point</option>
              <option value="current">Use my current location</option>
              {location && originPlaceId === 'map-selected' && <option value="map-selected">Point selected on map</option>}
              {location && originPlaceId === 'manual-location' && <option value="manual-location">{originLabel}</option>}
              {routePlaces.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
            </select>
          </label>
          <label>Destination
            <select
              value={destinationId}
              onChange={(event) => {
                const nextId = event.target.value;
                if (nextId !== 'searched-destination') setManualDestination(null);
                setDestinationId(nextId);
              }}
              data-testid="select-map-destination"
            >
              <option value="">Choose any map place</option>
              {destinationId === 'searched-destination' && manualDestination && <option value="searched-destination">{manualDestination.name}</option>}
              {routePlaces.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
            </select>
          </label>
        </div>
        <form
          className="bangkok-map__origin-search"
          onSubmit={(event) => {
            event.preventDefault();
            if (originSearchResults[0]) chooseWorldwideOrigin(originSearchResults[0]);
          }}
        >
          <div className="bangkok-map__origin-search-input">
            <input
              type="search"
              value={originSearch}
              placeholder="Search a place, street or address"
              aria-label="Search a place, street or address"
              autoComplete="off"
              onFocus={() => setOriginSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setOriginSearchOpen(false), 150)}
              onChange={(event) => {
                setOriginSearch(event.target.value);
                setOriginSearchOpen(true);
              }}
              data-testid="input-map-worldwide-origin"
            />
            <button type="submit" aria-label="Search worldwide locations" disabled={!originSearchResults.length}>
              <Search size={15} />
            </button>
          </div>
          {originSearchOpen && originSearch.trim().length >= 3 && <div className="bangkok-map__origin-search-results" role="listbox" aria-label="Location search results">
            {originSearchStatus === 'loading' && <span className="bangkok-map__origin-search-message" role="status">Searching locations…</span>}
            {originSearchStatus === 'error' && <span className="bangkok-map__origin-search-message" role="status">Location search is unavailable. Try again shortly.</span>}
            {originSearchStatus === 'ready' && originSearchResults.length === 0 && <span className="bangkok-map__origin-search-message" role="status">No matching location found.</span>}
            {originSearchResults.map((result) => <button
              key={result.id}
              type="button"
              role="option"
              aria-selected={false}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseWorldwideOrigin(result)}
              data-testid={`option-map-worldwide-origin-${result.id}`}
            >
              <strong>{result.name}</strong>
              <small>{result.address}</small>
            </button>)}
          </div>}
        </form>
        <div className="bangkok-map__origin-tools" role="group" aria-label="Choose a route starting point">
          <button className="bangkok-map__button" type="button" aria-pressed={manualMode === 'map'} onClick={openMapPicker} disabled={locationLoading}>Choose on map</button>
        </div>
        {location && <div className="bangkok-map__origin-summary" title={originLabel}>
          <span>Starting point</span><strong>{originLabel}</strong>
        </div>}
        <RouteComparisonPanel
          routes={routeResults}
          selectedMode={travelMode}
          onSelectMode={setTravelMode}
          originLabel={originLabel || (location ? 'Starting point' : '')}
          destinationLabel={selectedDestination?.name}
        />
        {travelMode === 'transit'
          ? transitDirectionsHref && <a className="bangkok-map__button bangkok-map__button--primary" href={transitDirectionsHref} target="_blank" rel="noopener noreferrer" data-testid="link-open-transit-directions">Open bus/train directions in Google Maps</a>
          : routeHref && <a className="bangkok-map__button bangkok-map__button--primary" href={routeHref} target="_blank" rel="noopener noreferrer" data-testid="link-open-directions">Open directions in OpenStreetMap</a>}
        {selectedRoute?.status === 'ready' && selectedRoute.steps?.length ? <button
          className="bangkok-map__button"
          type="button"
          onClick={() => voicePlaying
            ? stopVoice()
            : speakGuide(`Route from ${originLabel} to ${selectedDestination?.name}. ${formatRouteDistance(selectedRoute.distanceMeters ?? 0)}, about ${formatRouteDuration(selectedRoute.durationSeconds ?? 0)}. ${selectedRoute.steps?.slice(0, 12).join('. ')}`)}
          aria-pressed={voicePlaying}
          data-testid="button-map-route-voice"
        >
          {voicePlaying ? <><VolumeX size={14} />Stop voice guide</> : <><Volume2 size={14} />Listen to route guide</>}
        </button> : null}
        <p className="bangkok-map__note">Location is requested only when you choose it. Live tracking can be stopped at any time and is not saved. Live metro arrivals and departures need an operator data feed and are not shown yet.</p>
      </div>
    </section>
  );
}
