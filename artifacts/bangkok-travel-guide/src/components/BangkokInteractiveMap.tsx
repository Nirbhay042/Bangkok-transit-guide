import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { AlertCircle, Bookmark, Check, Expand, Layers, LocateFixed, MapPin, Navigation, Search, Volume2, VolumeX, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import './BangkokInteractiveMap.css';
import GoogleMapsDashboardCanvas, { type GoogleMapsEngineStatus } from './GoogleMapsDashboardCanvas';
import MapboxDashboardCanvas from './MapboxDashboardCanvas';
import MapLibreDashboardCanvas from './MapLibreDashboardCanvas';
import { BANGKOK_CITY_BOUNDS, bangkokGuideHotelPlaces, bangkokMapPlaces, isPointInBangkok, mapCategories, type BangkokMapPlace, type MapCategory } from '../data/bangkok-map';
import { guideMetroLines } from '../data/guide-metro-routes';
import type { GuideCategory } from '../data/guide';
import { fetchDashboardMapPlaces, getCachedDashboardMapPlaces } from '../lib/overpass-hotels';
import {
  searchBangkokHotelLocations,
  searchBangkokRestaurantLocations,
  searchWorldwideLocations,
  reverseGeocodeMapLocation,
  type GeocodedBangkokLocation,
} from '../lib/bangkok-geocoder';
import { parseNearbySearchIntent, searchNearbyPlaces, type NearbySearchIntent } from '../lib/nearby-places';
import { consumeFoodMapFocus, FOOD_MAP_FOCUS_EVENT, type PendingFoodMapFocus } from '../lib/food-map-handoff';
import { consumeHotelDestination, type PendingHotelDestination } from '../lib/hotel-map-handoff';
import {
  consumeGuidePlaceMapFocus,
  GUIDE_PLACE_MAP_FOCUS_EVENT,
  type PendingGuidePlaceMapFocus,
} from '../lib/guide-place-map-handoff';
import { consumeSavedPlaceMapFocus, SAVED_PLACE_MAP_FOCUS_EVENT, type PendingSavedPlaceMapFocus } from '../lib/saved-place-map-handoff';
import { boundsForPoints, extendMapBounds, padMapBounds, type DashboardMapController, type MapBounds } from '../lib/dashboard-map-controller';
import { useLanguage } from '../i18n/LanguageProvider';
import { getSafeErrorMessage } from '../lib/connectionStatus';
import {
  getListMapSavedLocationsQueryKey,
  getListReviewSummariesQueryKey,
  useListMapSavedLocations,
  useListReviewSummaries,
  useSaveMapSavedLocation,
} from '@workspace/api-client-react';
import { formatRouteDistance, formatRouteDuration, type RouteMode } from '../lib/bangkok-routing';
import { calculateOpenMapRoute, routeAlternativeCoordinates } from '../lib/open-source-map-api';
import type { MapRouteAlternative, MapTransitLeg } from '@workspace/api-client-react';
import RouteComparisonPanel from './RouteComparisonPanel';
import { getMapStyleUrl, getRasterFallbackStyleUrl, type MapTheme } from '../lib/mapbox-styles';
import type { MapFeatureClickDetails, PinnedMapLocationMarker } from './OpenStreetMapCanvas';

type Props = {
  onOpenGuideCategory(category: GuideCategory): void;
  enableAddressSearch?: boolean;
  readOnly?: boolean;
  mapProvider?: 'auto' | 'mapbox';
};
type TravelMode = RouteMode | 'transit';
type LocationStatus = { kind: 'success' | 'error'; message: string } | null;
type ManualMode = 'map' | null;
type LocationRequestCallbacks = {
  onSuccess?(point: [number, number]): void;
  onError?(message: string): void;
};
type RouteView = {
  mode: TravelMode;
  status: 'idle' | 'loading' | 'ready' | 'error' | 'unavailable';
  distanceMeters?: number;
  durationSeconds?: number;
  coordinates?: [number, number][];
  steps?: string[];
  alternatives?: MapRouteAlternative[];
  selectedAlternativeIndex?: number;
  transfers?: number;
  departureTime?: string;
  arrivalTime?: string;
  walkingDurationSeconds?: number;
  waitingDurationSeconds?: number;
  legs?: MapTransitLeg[];
  dataNotice?: string | null;
  errorMessage?: string;
};
type ClickedMapLocation = {
  id: string;
  position: [number, number];
  name: string;
  category?: string;
  address?: string;
  imageUrl?: string;
  imageCredit?: string;
  loading: boolean;
};
const ignoreMapViewportChange = () => {};

function normalizePlaceName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const categoryColors: Record<MapCategory, string> = {
  Attractions: '#7045dc',
  Hotels: '#d950a7',
  Shopping: '#c78116',
  Restaurants: '#ef6a45',
  Parks: '#22866b',
  Temples: '#5630bd',
  'Metro stations': '#168fb0',
  Hospitals: '#d84053',
  Pharmacies: '#3c7eb8',
};

const guideMapCategoryColors: Record<MapCategory, string> = {
  Attractions: '#4285f4',
  Hotels: '#ea4335',
  Shopping: '#f9ab00',
  Restaurants: '#e8710a',
  Parks: '#34a853',
  Temples: '#7e57c2',
  'Metro stations': '#1a73e8',
  Hospitals: '#d93025',
  Pharmacies: '#188038',
};

const routeColors: Record<Exclude<TravelMode, 'transit'>, string> = {
  driving: '#d950a7',
  walking: '#7045dc',
};

const WORLD_MAP_BOUNDS: [[number, number], [number, number]] = [
  [-85.0511, -180],
  [85.0511, 180],
];

const MAP_MIN_ZOOM = 0;

const MAP_THEME_STORAGE_KEY = 'bangkok-guide-map-theme';
const PINNED_MAP_LOCATIONS_SESSION_KEY = 'bangkok-guide-map-pins';
function bangkokDateTimeInputValue(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function bangkokDateTimeToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return new Date().toISOString();
  const [, year, month, day, hour, minute] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 7, Number(minute))).toISOString();
}

const MAP_THEME_OPTIONS: { theme: MapTheme; label: string }[] = [
  { theme: 'streets', label: 'Streets' },
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' },
  { theme: 'satellite', label: 'Satellite' },
  { theme: 'custom', label: 'Terrain' },
];

function readStoredMapTheme(): MapTheme {
  if (typeof window === 'undefined') return 'streets';
  const saved = window.localStorage.getItem(MAP_THEME_STORAGE_KEY);
  return saved === 'streets' || saved === 'light' || saved === 'dark' || saved === 'satellite' || saved === 'custom'
    ? saved
    : 'streets';
}

function readPinnedMapLocations(): PinnedMapLocationMarker[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(PINNED_MAP_LOCATIONS_SESSION_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is PinnedMapLocationMarker => {
      if (!item || typeof item !== 'object') return false;
      const pin = item as Partial<PinnedMapLocationMarker>;
      return typeof pin.locationId === 'string'
        && typeof pin.name === 'string'
        && typeof pin.address === 'string'
        && typeof pin.category === 'string'
        && typeof pin.latitude === 'number'
        && Number.isFinite(pin.latitude)
        && typeof pin.longitude === 'number'
        && Number.isFinite(pin.longitude);
    });
  } catch {
    return [];
  }
}

const categorySymbols: Record<MapCategory, string> = {
  Attractions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>',
  Hotels: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v14M21 12v7M3 12h18M5 12V9a2 2 0 0 1 2-2h3a3 3 0 0 1 3 3v2M13 12V9a2 2 0 0 1 2-2h3a3 3 0 0 1 3 3v2"/></svg>',
  Shopping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 3h2l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5"/></svg>',
  Restaurants: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v7m-3-7v4a3 3 0 0 0 6 0V3M7 10v11M17 3v18m0-18c3 2 3 7 0 9"/></svg>',
  Parks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 5 6h-3l5 6h-5v6h-4v-6H5l5-6H7l5-6Z"/></svg>',
  Temples: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5H3l9-5ZM4 10h16M6 11v6m4-6v6m4-6v6m4-6v6M3 19h18M2 21h20"/></svg>',
  'Metro stations': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="17" rx="4"/><path d="M8 7h8v5H8zM8 20l-2 2m10-2 2 2M8 15h.01M16 15h.01"/></svg>',
  Hospitals: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
  Pharmacies: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.2 3.7a5 5 0 0 1 7.1 0l5 5a5 5 0 0 1-7.1 7.1l-5-5a5 5 0 0 1 0-7.1ZM6.1 12.9l5-5"/></svg>',
};

const guideMapCategorySymbols: Record<MapCategory, string> = {
  Attractions: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="m12 2.7 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9L12 2.7Z"/></svg>',
  Hotels: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19V6m18 13v-6H3m2 0V9a2 2 0 0 1 2-2h3a3 3 0 0 1 3 3v3m0 0V9a2 2 0 0 1 2-2h3a3 3 0 0 1 3 3v3M3 16h18"/></svg>',
  Shopping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>',
  Restaurants: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v7m-3-7v4a3 3 0 0 0 6 0V3M6 10v11M17 3v18m0-18c3 2 3 7 0 9"/></svg>',
  Parks: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="m12 2 7 8h-4l5 6h-5v6H9v-6H4l5-6H5l7-8Z"/></svg>',
  Temples: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5H3l9-5Zm-8 7h16M6 11v6m4-6v6m4-6v6m4-6v6M3 19h18M2 21h20"/></svg>',
  'Metro stations': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="17" rx="4"/><path d="M8 7h8v5H8zM8 20l-2 2m10-2 2 2M8 15h.01M16 15h.01"/></svg>',
  Hospitals: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7V2Z"/></svg>',
  Pharmacies: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 3.7a5 5 0 0 1 7.1 0l4.7 4.7a5 5 0 0 1-7.1 7.1L8.5 10.8a5 5 0 0 1 0-7.1Z"/><path d="m7.1 16.9 9.8-9.8"/></svg>',
};
const userLocationSymbol = 'https://cdn-icons-png.flaticon.com/512/12536/12536059.png';
const routeOriginSymbol = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V10l7-7 7 7v11M9 21v-7h6v7M9 10h.01M15 10h.01"/></svg>';

function CategorySymbol({
  category,
  className = '',
  symbols = categorySymbols,
  colors = categoryColors,
}: {
  category: MapCategory;
  className?: string;
  symbols?: Record<MapCategory, string>;
  colors?: Record<MapCategory, string>;
}) {
  return <span
    className={`bangkok-map__symbol ${className}`}
    style={{ '--category-color': colors[category] } as CSSProperties}
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: symbols[category] }}
  />;
}

function UserLocationSymbol({ className = '' }: { className?: string }) {
  return <span className={`bangkok-map__symbol bangkok-map__symbol--user ${className}`} aria-hidden="true"><img src={userLocationSymbol} alt="" /></span>;
}

function RouteOriginSymbol({ className = '' }: { className?: string }) {
  return <span className={`bangkok-map__symbol bangkok-map__symbol--origin ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: routeOriginSymbol }} />;
}

function MapLocationSaveButton({ saved, saving, onSave }: { saved: boolean; saving: boolean; onSave(): void }) {
  const label = saved ? 'Saved to your places' : saving ? 'Saving location' : 'Save to your places';
  return (
    <div className="bangkok-map__side-image-actions">
      <button type="button" onClick={onSave} disabled={saved || saving} aria-label={label} title={label} aria-pressed={saved} data-testid="button-map-location-save">
        {saved ? <Check size={16} /> : <Bookmark size={16} />}
      </button>
    </div>
  );
}

function flyToPlace(map: DashboardMapController | null, place: BangkokMapPlace) {
  map?.flyTo(place.position, Math.max(map.getZoom(), 15));
}

function directionsLink(origin: [number, number], destination: [number, number], mode: Exclude<TravelMode, 'transit'>) {
  const params = new URLSearchParams({
    api: '1',
    origin: `${origin[0]},${origin[1]}`,
    destination: `${destination[0]},${destination[1]}`,
    travelmode: mode,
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

function bearingDegrees([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]) {
  const radians = Math.PI / 180;
  const phi1 = lat1 * radians;
  const phi2 = lat2 * radians;
  const deltaLongitude = (lng2 - lng1) * radians;
  const y = Math.sin(deltaLongitude) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2)
    - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLongitude);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export default function BangkokInteractiveMap({
  onOpenGuideCategory,
  enableAddressSearch = false,
  readOnly = false,
  mapProvider = 'auto',
}: Props) {
  const { locale } = useLanguage();
  const queryClient = useQueryClient();
  const isBangkokGuideMap = mapProvider === 'mapbox' && enableAddressSearch;
  const activeCategoryColors = isBangkokGuideMap ? guideMapCategoryColors : categoryColors;
  const activeCategorySymbols = isBangkokGuideMap ? guideMapCategorySymbols : categorySymbols;
  const activeMapBounds = mapProvider === 'mapbox' ? BANGKOK_CITY_BOUNDS : WORLD_MAP_BOUNDS;
  const activeMapMinZoom = mapProvider === 'mapbox' ? 9 : MAP_MIN_ZOOM;
  const [mapPlacesCache] = useState(() => getCachedDashboardMapPlaces());
  const [hotels, setHotels] = useState<BangkokMapPlace[]>(() => mapPlacesCache?.places.filter((place) => place.category === 'Hotels') ?? []);
  const [osmGuidePlaces, setOsmGuidePlaces] = useState<BangkokMapPlace[]>(() => mapPlacesCache?.places.filter((place) => place.category !== 'Hotels') ?? []);
  const [hotelState, setHotelState] = useState<'loading' | 'ready' | 'stale' | 'error'>('loading');
  const [hotelError, setHotelError] = useState('');
  const [hotelAttempt, setHotelAttempt] = useState(0);
  const knownMapPlacesRef = useRef<BangkokMapPlace[]>(mapPlacesCache?.places ?? []);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<MapCategory | 'All'>('All');
  const [routePlannerOpen, setRoutePlannerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [geocodedResults, setGeocodedResults] = useState<GeocodedBangkokLocation[]>([]);
  const [geocodeStatus, setGeocodeStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [selectedGeocodedLocation, setSelectedGeocodedLocation] = useState<GeocodedBangkokLocation | null>(null);
  const [nearbyPanelOpen, setNearbyPanelOpen] = useState(false);
  const [nearbySearchIntent, setNearbySearchIntent] = useState<NearbySearchIntent | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<BangkokMapPlace[]>([]);
  const [nearbySearchCenter, setNearbySearchCenter] = useState<[number, number] | null>(null);
  const [nearbySearchStatus, setNearbySearchStatus] = useState<'idle' | 'locating' | 'loading' | 'ready' | 'empty' | 'error'>('idle');
  const [nearbySearchError, setNearbySearchError] = useState('');
  const nearbySearchGenerationRef = useRef(0);
  const [manualDestination, setManualDestination] = useState<GeocodedBangkokLocation | null>(null);
  const [searchRequestVersion, setSearchRequestVersion] = useState(0);
  const submitSearchImmediately = useRef(false);
  const [location, setLocation] = useState<[number, number] | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [livePosition, setLivePosition] = useState<[number, number] | null>(null);
  const [liveHeading, setLiveHeading] = useState<number | null>(null);
  const [originLabel, setOriginLabel] = useState('');
  const [originPlaceId, setOriginPlaceId] = useState('');
  const [manualMode, setManualMode] = useState<ManualMode>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const [trackingStartPoint, setTrackingStartPoint] = useState<[number, number] | null>(null);
  const [trackingStartLabel, setTrackingStartLabel] = useState('');
  const [trackingTrailCoordinates, setTrackingTrailCoordinates] = useState<[number, number][]>([]);
  const trackingWatchIdRef = useRef<number | null>(null);
  const trackingStartPointRef = useRef<[number, number] | null>(null);
  const previousLivePositionRef = useRef<[number, number] | null>(null);
  const deviceHeadingHandlerRef = useRef<EventListener | null>(null);
  const hasTrackedFixRef = useRef(false);
  const hotelDestinationPositionRef = useRef<[number, number] | null>(null);
  const hotelLookupAttemptRef = useRef(0);
  const stopDeviceHeadingListener = useCallback(() => {
    const handler = deviceHeadingHandlerRef.current;
    if (!handler) return;
    window.removeEventListener('deviceorientation', handler);
    window.removeEventListener('deviceorientationabsolute', handler);
    deviceHeadingHandlerRef.current = null;
  }, []);
  const startDeviceHeadingListener = useCallback(() => {
    stopDeviceHeadingListener();
    if (typeof DeviceOrientationEvent === 'undefined') return;
    const handler: EventListener = (rawEvent) => {
      const event = rawEvent as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const heading = typeof event.webkitCompassHeading === 'number' && Number.isFinite(event.webkitCompassHeading)
        ? event.webkitCompassHeading
        : event.absolute && typeof event.alpha === 'number'
          ? (360 - event.alpha + 360) % 360
          : null;
      if (heading !== null) setLiveHeading(heading);
    };
    deviceHeadingHandlerRef.current = handler;
    const enableSensor = () => {
      if (deviceHeadingHandlerRef.current !== handler) return;
      window.addEventListener('deviceorientation', handler);
      window.addEventListener('deviceorientationabsolute', handler);
    };
    const OrientationEvent = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    };
    if (typeof OrientationEvent.requestPermission === 'function') {
      void OrientationEvent.requestPermission()
        .then((permission) => { if (permission === 'granted') enableSensor(); })
        .catch(() => {});
    } else {
      enableSensor();
    }
  }, [stopDeviceHeadingListener]);
  const [routeResults, setRouteResults] = useState<RouteView[]>([
    { mode: 'walking', status: 'idle' },
    { mode: 'driving', status: 'idle' },
    { mode: 'transit', status: 'unavailable' },
  ]);
  const [routeModeManuallySelected, setRouteModeManuallySelected] = useState(false);
  const [selectedMapPlace, setSelectedMapPlace] = useState<BangkokMapPlace | null>(null);
  const [clickedMapLocation, setClickedMapLocation] = useState<ClickedMapLocation | null>(null);
  const [mobileDetailPanelCollapsed, setMobileDetailPanelCollapsed] = useState(false);
  const mobileDetailPanelPointerStart = useRef<number | null>(null);
  const suppressMobileDetailPanelClick = useRef(false);
  const [pinnedMapLocations, setPinnedMapLocations] = useState<PinnedMapLocationMarker[]>(readPinnedMapLocations);
  const visiblePinnedMapLocations = useMemo(() => {
    if (!selectedGeocodedLocation?.id.startsWith('osm-saved-place:')) return pinnedMapLocations;
    return pinnedMapLocations.filter((pin) =>
      Math.abs(pin.latitude - selectedGeocodedLocation.position[0]) > 0.00001
      || Math.abs(pin.longitude - selectedGeocodedLocation.position[1]) > 0.00001,
    );
  }, [pinnedMapLocations, selectedGeocodedLocation]);
  const reverseLookupRef = useRef<AbortController | null>(null);
  const nearbySearchControllerRef = useRef<AbortController | null>(null);
  const lastReverseLookupAtRef = useRef(0);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const reviewSummaries = useListReviewSummaries({
    query: { queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const savedMapLocationsQuery = useListMapSavedLocations({
    query: { queryKey: getListMapSavedLocationsQueryKey(), enabled: !readOnly },
    request: { credentials: 'include' },
  });
  const savedMapLocations = savedMapLocationsQuery.data?.locations ?? [];
  const saveMapLocation = useSaveMapSavedLocation({ request: { credentials: 'include' } });
  const [mapTheme, setMapTheme] = useState<MapTheme>(readStoredMapTheme);
  const [map3dEnabled, setMap3dEnabled] = useState(false);
  const [mapLayerMenuOpen, setMapLayerMenuOpen] = useState(false);
  const mapLayerMenuRef = useRef<HTMLElement | null>(null);
  const mapLayerToggleRef = useRef<HTMLButtonElement | null>(null);
  const [mapEngineStatus, setMapEngineStatus] = useState<GoogleMapsEngineStatus>('loading');
  const [mapFeatureNotice, setMapFeatureNotice] = useState('');
  const [mapLibreFailed, setMapLibreFailed] = useState(false);
  useEffect(() => {
    try {
      if (pinnedMapLocations.length) {
        window.sessionStorage.setItem(PINNED_MAP_LOCATIONS_SESSION_KEY, JSON.stringify(pinnedMapLocations));
      } else {
        window.sessionStorage.removeItem(PINNED_MAP_LOCATIONS_SESSION_KEY);
      }
    } catch {
      // Pins still work for the current page if browser storage is unavailable.
    }
  }, [pinnedMapLocations]);
  const updateMapEngineStatus = useCallback((status: GoogleMapsEngineStatus) => setMapEngineStatus(status), []);
  const updateMapboxEngineStatus = useCallback((status: 'loading' | 'ready' | 'raster' | 'error') => {
    updateMapEngineStatus(status === 'raster' ? 'ready' : status);
  }, [updateMapEngineStatus]);
  const updateMapLibreEngineStatus = useCallback((status: GoogleMapsEngineStatus) => {
    setMapEngineStatus(status);
    if (status === 'error') {
      setMapLibreFailed(true);
      setMapFeatureNotice('OpenFreeMap could not load; the existing Google Maps fallback is being used.');
    }
  }, []);
  const updateMapFeatureNotice = useCallback((message: string) => setMapFeatureNotice(message), []);
  const chooseMapTheme = useCallback((theme: MapTheme) => {
    setMapTheme(theme);
    if (mapProvider === 'mapbox') {
      setMapLibreFailed(false);
      setMapFeatureNotice('');
    } else if (theme === 'streets' || theme === 'light' || theme === 'dark') {
      setMapLibreFailed(false);
      setMapFeatureNotice('');
    } else {
      setMapFeatureNotice('Satellite and terrain styles use the existing Google Maps fallback; street, light, and dark use MapLibre.');
    }
    window.localStorage.setItem(MAP_THEME_STORAGE_KEY, theme);
  }, [mapProvider]);

  useEffect(() => {
    if (!mapLayerMenuOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (mapLayerMenuRef.current?.contains(target) || mapLayerToggleRef.current?.contains(target)) return;
      setMapLayerMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMapLayerMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mapLayerMenuOpen]);

  const [destinationId, setDestinationId] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('walking');
  const [transitTimeMode, setTransitTimeMode] = useState<'depart' | 'arrive'>('depart');
  const [transitTimeValue, setTransitTimeValue] = useState(() => bangkokDateTimeInputValue());
  const [fullscreen, setFullscreen] = useState(false);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<DashboardMapController | null>(null);
  const pendingLocationFocusRef = useRef<{ point: [number, number]; bounds?: MapBounds } | null>(null);
  const pendingHotelDestinationRef = useRef<PendingHotelDestination | null>(null);
  const destinationOnlyFocusRef = useRef(false);
  const focusMapAtLocation = useCallback((point: [number, number], bounds?: MapBounds) => {
    const map = mapRef.current;
    if (!map) {
      pendingLocationFocusRef.current = { point, bounds };
      return;
    }
    pendingLocationFocusRef.current = null;
    map.setMaxBounds(activeMapBounds);
    map.setMinZoom(activeMapMinZoom);
    if (bounds) map.fitBounds(padMapBounds(bounds, 0.04), { maxZoom: 16 });
    else map.flyTo(point, 16);
  }, [activeMapBounds, activeMapMinZoom]);
  const handledHotelHandoffRef = useRef(false);
  const pendingFoodMapFocusRef = useRef<PendingFoodMapFocus | null>(null);
  const foodMapFocusControllerRef = useRef<AbortController | null>(null);
  const pendingGuidePlaceMapFocusRef = useRef<PendingGuidePlaceMapFocus | null>(null);
  const savedPlaceGeocodeControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!pendingLocationFocusRef.current) return undefined;
    let attempts = 0;
    const timer = window.setInterval(() => {
      const pendingFocus = pendingLocationFocusRef.current;
      if (pendingFocus && mapRef.current) {
        window.clearInterval(timer);
        focusMapAtLocation(pendingFocus.point, pendingFocus.bounds);
      } else if (++attempts >= 80) {
        window.clearInterval(timer);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [focusMapAtLocation, location, mapEngineStatus]);

  useEffect(() => () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    stopDeviceHeadingListener();
    reverseLookupRef.current?.abort();
    nearbySearchControllerRef.current?.abort();
    savedPlaceGeocodeControllerRef.current?.abort();
    window.speechSynthesis?.cancel();
  }, [stopDeviceHeadingListener]);

  useEffect(() => {
    if (isBangkokGuideMap) {
      setHotelState('ready');
      setHotelError('');
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setHotelState('loading');
    setHotelError('');
    fetchDashboardMapPlaces({ force: hotelAttempt > 0, signal: controller.signal })
      .then(({ places, notice }) => {
        if (!active) return;
        knownMapPlacesRef.current = places;
        setHotels(places.filter((place) => place.category === 'Hotels'));
        setOsmGuidePlaces(places.filter((place) => place.category !== 'Hotels'));
        const visibleNotice = isBangkokGuideMap
          && notice?.startsWith('The OpenStreetMap places service is temporarily unavailable.')
          ? undefined
          : notice;
        setHotelState(visibleNotice ? 'stale' : 'ready');
        setHotelError(visibleNotice ?? '');
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        const cached = knownMapPlacesRef.current;
        if (cached.length > 0) {
          setHotels(cached.filter((place) => place.category === 'Hotels'));
          setOsmGuidePlaces(cached.filter((place) => place.category !== 'Hotels'));
          setHotelState('stale');
          setHotelError('OpenStreetMap could not refresh all place pins. Showing saved Bangkok listings instead.');
          return;
        }
        setHotelState('error');
        setHotelError(getSafeErrorMessage(
          error,
          'Bangkok listings could not be loaded. The base map is still available.',
        ));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [hotelAttempt, isBangkokGuideMap]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      mapRef.current?.invalidateSize();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    setMobileDetailPanelCollapsed(false);
    const frame = window.requestAnimationFrame(() => mapRef.current?.invalidateSize());
    return () => window.cancelAnimationFrame(frame);
  }, [selectedMapPlace?.id, selectedGeocodedLocation?.id, clickedMapLocation?.id]);

  const allPlaces = useMemo(() => {
    const fallbackGuideHotels = isBangkokGuideMap && hotels.length === 0 ? bangkokGuideHotelPlaces : [];
    const places = [...bangkokMapPlaces, ...fallbackGuideHotels, ...hotels, ...osmGuidePlaces, ...nearbyPlaces];
    return mapProvider === 'mapbox'
      ? places.filter((place) => isPointInBangkok(place.position))
      : places;
  }, [hotels, isBangkokGuideMap, mapProvider, nearbyPlaces, osmGuidePlaces]);
  const scopedNearbyPlaces = useMemo(
    () => mapProvider === 'mapbox'
      ? nearbyPlaces.filter((place) => isPointInBangkok(place.position))
      : nearbyPlaces,
    [mapProvider, nearbyPlaces],
  );
  const railStationPlaces = useMemo(
    () => osmGuidePlaces.filter((place) => place.category === 'Metro stations'),
    [osmGuidePlaces],
  );
  const routePlaces = useMemo(() => [
    ...bangkokMapPlaces,
    ...allPlaces.filter((place) => place.category === 'Hotels' || place.category === 'Metro stations'),
  ], [allPlaces]);
  const nearbySearchResults = useMemo(() => nearbySearchCenter
    ? scopedNearbyPlaces
      .map((place) => ({ place, distance: straightLineDistance(nearbySearchCenter, place.position) }))
      .sort((a, b) => a.distance - b.distance)
    : [], [nearbySearchCenter, scopedNearbyPlaces]);
  const availableCategories = useMemo(
    () => mapCategories.filter((category) => category === 'Hotels' || allPlaces.some((place) => place.category === category)),
    [allPlaces],
  );
  const selectMapCategory = useCallback((category: MapCategory | 'All') => {
    setActiveCategory(category);
    if (!isBangkokGuideMap || category === 'All') return;

    const sourcePlaces = nearbyPanelOpen ? scopedNearbyPlaces : allPlaces;
    const categoryPoints = sourcePlaces
      .filter((place) => place.category === category)
      .map((place) => place.position);
    if (categoryPoints.length === 0) return;

    window.requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      if (categoryPoints.length === 1) {
        map.flyTo(categoryPoints[0]!, 15);
        return;
      }
      map.fitBounds(padMapBounds(boundsForPoints(...categoryPoints), 0.08), {
        padding: 48,
        maxZoom: 13,
      });
    });
  }, [allPlaces, isBangkokGuideMap, nearbyPanelOpen, scopedNearbyPlaces]);
  const visibleMapPlaces = useMemo(() => {
    if (isBangkokGuideMap) return [];
    const places = nearbyPanelOpen ? scopedNearbyPlaces : allPlaces;
    return activeCategory === 'All'
      ? places
      : places.filter((place) => place.category === activeCategory);
  }, [activeCategory, allPlaces, isBangkokGuideMap, nearbyPanelOpen, scopedNearbyPlaces]);
  const visibleMapStations = useMemo(
    () => railStationPlaces.filter((place) => activeCategory === 'All' || place.category === activeCategory),
    [activeCategory, railStationPlaces],
  );
  const matchingPlaces = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (term.length < 2) return [];
    return allPlaces.filter((place) => place.name.toLocaleLowerCase().includes(term)).slice(0, 7);
  }, [allPlaces, search]);
  const typedNearbyIntent = parseNearbySearchIntent(search);
  useEffect(() => {
    const query = search.trim();
    if (!enableAddressSearch || query.length < 3 || parseNearbySearchIntent(query)) {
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
           const scopedResults = mapProvider === 'mapbox'
             ? results.filter((result) => isPointInBangkok(result.position))
             : results;
           setGeocodedResults(scopedResults);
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
  }, [enableAddressSearch, locale, mapProvider, search, searchRequestVersion]);

  const selectedDestination = destinationId === 'searched-destination'
    ? manualDestination
    : allPlaces.find((place) => place.id === destinationId);
  const reviewSummariesByPlace = useMemo(
    () => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])),
    [reviewSummaries.data?.summaries],
  );
  const selectedRoute = routeResults.find((route) => route.mode === travelMode);
  const activeMapTheme = mapProvider === 'mapbox' && mapTheme === 'custom' ? 'streets' : mapTheme;
  const availableMapThemeOptions = mapProvider === 'mapbox'
    ? MAP_THEME_OPTIONS.filter((option) => option.theme !== 'custom')
    : MAP_THEME_OPTIONS;
  const useGoogleMapFallback = mapProvider !== 'mapbox'
    && (mapLibreFailed || mapTheme === 'satellite' || mapTheme === 'custom');

  useEffect(() => {
    if (!location || !selectedDestination) {
      setRouteResults([
        { mode: 'walking', status: 'idle' },
        { mode: 'driving', status: 'idle' },
        { mode: 'transit', status: 'unavailable' },
      ]);
      return;
    }

    const controller = new AbortController();
    const origin = [...location] as [number, number];
    const destination = [...selectedDestination.position] as [number, number];
    const modes: RouteMode[] = ['walking', 'driving'];
    setRouteResults([
      ...modes.map((mode) => ({ mode, status: 'loading' as const })),
      { mode: 'transit', status: 'unavailable' },
    ]);
    const routeTimeout = window.setTimeout(() => {
      controller.abort();
      setRouteResults((current) => current.map((route) => route.mode !== 'transit' && route.status === 'loading'
        ? { ...route, status: 'error', errorMessage: 'Routing took too long to respond. The map is still available.' }
        : route));
    }, 15_000);

    Promise.all(modes.map(async (mode): Promise<RouteView> => {
      try {
        const response = await calculateOpenMapRoute(origin, destination, mode, controller.signal);
        const alternative = response.alternatives[0];
        if (!alternative) throw new Error('No route was found between these locations.');
        return {
          mode,
          status: 'ready',
          distanceMeters: alternative.distanceMeters,
          durationSeconds: alternative.durationSeconds,
          coordinates: routeAlternativeCoordinates(alternative),
          steps: alternative.steps,
          alternatives: response.alternatives,
          selectedAlternativeIndex: 0,
          transfers: alternative.transfers,
          departureTime: alternative.departureTime,
          arrivalTime: alternative.arrivalTime,
          legs: alternative.legs,
          dataNotice: response.dataNotice,
        };
      } catch (error) {
        return {
          mode,
          status: 'error',
          errorMessage: getSafeErrorMessage(error, 'Route could not be calculated. Check your connection and try again.'),
        };
      }
    })).then((results) => {
      window.clearTimeout(routeTimeout);
      if (!controller.signal.aborted) {
        setRouteResults((current) => [
          ...results,
          current.find((route) => route.mode === 'transit') ?? { mode: 'transit', status: 'unavailable' },
        ]);
      }
    });

    return () => {
      window.clearTimeout(routeTimeout);
      controller.abort();
    };
  }, [location?.[0], location?.[1], trackingEnabled, selectedDestination?.id, selectedDestination?.position[0], selectedDestination?.position[1]]);

  useEffect(() => {
    if (travelMode !== 'transit') return;
    if (!location || !selectedDestination) {
      setRouteResults((current) => [
        ...current.filter((route) => route.mode !== 'transit'),
        { mode: 'transit', status: 'error', errorMessage: 'Choose a destination and set your starting location first.' },
      ]);
      return;
    }

    const controller = new AbortController();
    let currentRequest = true;
    const origin = trackingEnabled && livePosition ? [...livePosition] as [number, number] : [...location] as [number, number];
    const destination = [...selectedDestination.position] as [number, number];
    const setTransitRoute = (route: RouteView) => {
      setRouteResults((current) => [
        ...current.filter((item) => item.mode !== 'transit'),
        route,
      ]);
    };
    setTransitRoute({ mode: 'transit', status: 'loading' });
    const routeTimeout = window.setTimeout(() => {
      currentRequest = false;
      setTransitRoute({
        mode: 'transit',
        status: 'error',
        errorMessage: 'Transit route planning needs a configured private MOTIS service. Try again after it is connected.',
      });
    }, 20_000);

    void calculateOpenMapRoute(origin, destination, 'transit', controller.signal, {
      time: bangkokDateTimeToIso(transitTimeValue),
      arriveBy: transitTimeMode === 'arrive',
    }).then((response) => {
      if (!currentRequest) return;
      window.clearTimeout(routeTimeout);
      const alternative = response.alternatives[0];
      if (!alternative) {
        setTransitRoute({
          mode: 'transit',
          status: 'unavailable',
          errorMessage: 'MOTIS returned no scheduled transit journey for these locations.',
        });
        return;
      }
      setTransitRoute({
        mode: 'transit',
        status: 'ready',
        distanceMeters: alternative.distanceMeters,
        durationSeconds: alternative.durationSeconds,
        coordinates: routeAlternativeCoordinates(alternative),
        steps: alternative.steps,
        alternatives: response.alternatives,
        selectedAlternativeIndex: 0,
        transfers: alternative.transfers,
        departureTime: alternative.departureTime,
        arrivalTime: alternative.arrivalTime,
        walkingDurationSeconds: alternative.walkingDurationSeconds,
        waitingDurationSeconds: alternative.waitingDurationSeconds,
        legs: alternative.legs,
        dataNotice: response.dataNotice,
      });
    }).catch((error: unknown) => {
      if (!currentRequest) return;
      window.clearTimeout(routeTimeout);
      setTransitRoute({
        mode: 'transit',
        status: 'error',
        errorMessage: getSafeErrorMessage(error, 'Transit directions could not be calculated. Check your connection and try again.'),
      });
    });

    return () => {
      currentRequest = false;
      window.clearTimeout(routeTimeout);
      controller.abort();
    };
  }, [travelMode, location?.[0], location?.[1], trackingEnabled, selectedDestination?.id, selectedDestination?.position[0], selectedDestination?.position[1], transitTimeMode, transitTimeValue]);

  useEffect(() => {
    if (!location || !selectedDestination || routeModeManuallySelected) return;
    const roadRoutes = routeResults.filter((route) => route.mode !== 'transit');
    if (roadRoutes.some((route) => route.status === 'loading')) return;

    const preferredAvailableMode = (['walking', 'driving'] as const)
      .find((mode) => routeResults.find((route) => route.mode === mode)?.status === 'ready');
    if (preferredAvailableMode && routeResults.find((route) => route.mode === travelMode)?.status !== 'ready') {
      setTravelMode(preferredAvailableMode);
    }
  }, [location?.[0], location?.[1], selectedDestination?.id, routeResults, routeModeManuallySelected, travelMode]);

  useEffect(() => {
    if (selectedRoute?.status !== 'ready' || !selectedRoute.coordinates?.length) return;
    const points = selectedRoute.coordinates;
    const map = mapRef.current;
    if (!map) return;
    map.setMaxBounds(activeMapBounds);
    map.setMinZoom(activeMapMinZoom);
    map.fitBounds(
      padMapBounds(boundsForPoints(...points), 0.08),
      { maxZoom: 15 },
    );
  }, [activeMapBounds, activeMapMinZoom, selectedRoute, selectedDestination, location?.[0], location?.[1], mapEngineStatus]);

  const exploreMapPoint = useCallback((point: [number, number], feature?: MapFeatureClickDetails) => {
    reverseLookupRef.current?.abort();
    setSelectedMapPlace(null);
    setSearchOpen(false);
    const id = `map-${point[0].toFixed(5)}-${point[1].toFixed(5)}`;
    setClickedMapLocation({
      id,
      position: point,
      name: feature?.name || 'Looking up this map location…',
      category: feature?.category,
      loading: true,
    });
    if (Date.now() - lastReverseLookupAtRef.current < 1_000) {
      setClickedMapLocation({ id, position: point, name: feature?.name || 'Map location', category: feature?.category, address: 'Wait a moment before looking up another place.', loading: false });
      return;
    }
    lastReverseLookupAtRef.current = Date.now();
    const controller = new AbortController();
    reverseLookupRef.current = controller;
    let lookupTimedOut = false;
    const lookupTimeout = window.setTimeout(() => {
      lookupTimedOut = true;
      controller.abort();
    }, 8_000);
    reverseGeocodeMapLocation(point[0], point[1], controller.signal, locale)
      .then((result) => {
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: feature?.name || result.name || current.name,
          category: feature?.category || result.category || current.category,
          address: result.address || current.address,
          loading: false,
        } : current);
      })
      .catch(() => {
        if (controller.signal.aborted && !lookupTimedOut) return;
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: current.name || 'Map location',
          address: 'Place name unavailable; showing the selected coordinates.',
          loading: false,
        } : current);
      })
      .finally(() => {
        window.clearTimeout(lookupTimeout);
        if (reverseLookupRef.current === controller) reverseLookupRef.current = null;
      });
  }, [locale]);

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
    trackingStartPointRef.current = null;
    setTrackingEnabled(false);
    setTrackingStartPoint(null);
    setTrackingStartLabel('');
    setTrackingTrailCoordinates([]);
    setLocation(point);
    setLocationAccuracy(null);
    setOriginLabel(label);
    setOriginPlaceId(placeId);
    setManualMode(null);
    setLocationStatus({ kind: 'success', message });
    focusMapAtLocation(point);
  }, [focusMapAtLocation]);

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
  };

  const requestLocation = (forDirections = false, callbacks?: LocationRequestCallbacks) => {
    destinationOnlyFocusRef.current = false;
    const previousOriginId = originPlaceId;
    hotelDestinationPositionRef.current = null;
    if (forDirections) {
      setLocation(null);
      setLivePosition(null);
      setLocationAccuracy(null);
      setOriginLabel('');
      setOriginPlaceId('');
    }
    if (!navigator.geolocation) {
      const message = 'Location sharing is not available in this browser. You can still browse the map.';
      setLocationStatus({ kind: 'error', message });
      callbacks?.onError?.(message);
      return;
    }
    if (!window.isSecureContext) {
      const message = 'Current location needs a secure HTTPS page. Open this guide over HTTPS and allow location access.';
      setLocationStatus({ kind: 'error', message });
      callbacks?.onError?.(message);
      return;
    }
    if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    setTrackingEnabled(false);
    setLivePosition(null);
    setOriginPlaceId('current');
    setLocationLoading(true);
    setLocationStatus(null);
    const showDevicePosition = (position: GeolocationPosition) => {
      if (destinationOnlyFocusRef.current) return;
      const point: [number, number] = [position.coords.latitude, position.coords.longitude];
      const outsideBangkok = !isPointInBangkok(point);
      const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null;
      setLocationLoading(false);
      setManualMode(null);
      setLocation(point);
      setLocationAccuracy(accuracy);
      setOriginLabel('Current location');
      setOriginPlaceId('current');
      focusMapAtLocation(point);
      mapRef.current?.invalidateSize();
      const accuracyLabel = accuracy === null
        ? ''
        : ` Device accuracy: about ±${accuracy >= 1_000 ? `${(accuracy / 1_000).toFixed(1)} km` : `${Math.round(accuracy)} m`}.`;
      const coordinates = `${point[0].toFixed(5)}, ${point[1].toFixed(5)}`;
      const approximateNotice = accuracy !== null && accuracy > 2_000
        ? ' The device only provided an approximate fix; enable precise location in browser/device settings and retry.'
        : '';
      const outsideBangkokNotice = outsideBangkok
        ? callbacks?.onSuccess
          ? ' Nearby search can include places around you outside Bangkok.'
          : ' Bangkok guide listings remain Bangkok-only.'
        : '';
      setLocationStatus({
        kind: 'success',
        message: `Map centered on the location reported by your device (${coordinates}).${accuracyLabel}${approximateNotice}${outsideBangkokNotice}`,
      });
      callbacks?.onSuccess?.(point);
    };
    let triedNetworkLocation = false;
    const handleLocationError = (error: GeolocationPositionError) => {
      if (destinationOnlyFocusRef.current) return;
      if (!triedNetworkLocation && error.code !== error.PERMISSION_DENIED) {
        triedNetworkLocation = true;
        setLocationStatus({ kind: 'success', message: 'GPS did not respond quickly. Trying another location method from your device…' });
        navigator.geolocation.getCurrentPosition(showDevicePosition, handleLocationError, {
          enableHighAccuracy: false,
          maximumAge: 30_000,
          timeout: 15_000,
        });
        return;
      }
      const message = error.code === error.PERMISSION_DENIED
        ? 'Location access is blocked. Allow Location for this website in your browser/site settings, then try again.'
        : error.code === error.TIMEOUT
          ? 'Your device location timed out. Check GPS and location services, then try again.'
          : 'Your device could not provide a location. Check browser permissions and device location services.';
      if (forDirections) {
        setLocation(null);
        setLocationAccuracy(null);
        setOriginLabel('');
        setOriginPlaceId('');
      } else {
        setOriginPlaceId(previousOriginId);
      }
      setLocationLoading(false);
      setLocationStatus({ kind: 'error', message });
      callbacks?.onError?.(message);
    };
    navigator.geolocation.getCurrentPosition(showDevicePosition, handleLocationError, {
      enableHighAccuracy: true,
      maximumAge: 10_000,
      timeout: 15_000,
    });
  };

  const startDirections = (destination: GeocodedBangkokLocation) => {
    setRoutePlannerOpen(true);
    hotelDestinationPositionRef.current = null;
    setManualDestination(destination);
    setDestinationId('searched-destination');
    setSelectedGeocodedLocation(destination);
    setSelectedMapPlace(null);
    setClickedMapLocation(null);
    setSearch(destination.name);
    setSearchOpen(false);
    setTravelMode('walking');
    setRouteModeManuallySelected(false);
    mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setLocation(null);
    setLivePosition(null);
    setLocationAccuracy(null);
    setOriginLabel('');
    setOriginPlaceId('');
    startLiveTracking();
  };

  const startDirectionsToPoint = (
    point: [number, number],
    name: string,
    category: string,
    address?: string,
  ) => startDirections({
    id: `map-directions:${point[0].toFixed(5)}:${point[1].toFixed(5)}`,
    name,
    address: address ?? '',
    category,
    position: point,
  });

  const startLiveTracking = useCallback((options?: { preserveStartPoint?: boolean }) => {
    destinationOnlyFocusRef.current = false;
    if (!navigator.geolocation) {
      setLocationStatus({ kind: 'error', message: 'Live location is not supported in this browser.' });
      return;
    }
    if (!options?.preserveStartPoint) {
      trackingStartPointRef.current = null;
      setTrackingStartPoint(null);
      setTrackingStartLabel('');
      setTrackingTrailCoordinates([]);
    }
    if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
    hasTrackedFixRef.current = false;
    previousLivePositionRef.current = null;
    setLiveHeading(null);
    startDeviceHeadingListener();
    setTrackingEnabled(true);
    setLocationAccuracy(null);
    setLivePosition(null);
    setOriginPlaceId('current');
    setOriginLabel('Live location');
    setLocationStatus({ kind: 'success', message: 'Waiting for a location fix. Your live location stays in this browser session.' });
    trackingWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        if (destinationOnlyFocusRef.current) return;
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        const outsideBangkok = !isPointInBangkok(point);
        const isFirstFix = !hasTrackedFixRef.current;
        if (isFirstFix) hasTrackedFixRef.current = true;
        const previousLivePosition = previousLivePositionRef.current;
        if (typeof position.coords.heading === 'number' && Number.isFinite(position.coords.heading)) {
          setLiveHeading(position.coords.heading);
        } else if (previousLivePosition && straightLineDistance(previousLivePosition, point) >= 3) {
          setLiveHeading(bearingDegrees(previousLivePosition, point));
        }
        previousLivePositionRef.current = point;
        const trackingStart = trackingStartPointRef.current;
        if (trackingStart) {
          setTrackingTrailCoordinates((current) => {
            const trail = current.length ? current : [trackingStart];
            if (straightLineDistance(trail[trail.length - 1], point) < 12) return trail;
            const extendedTrail = [...trail, point];
            return extendedTrail.length > 1500
              ? [extendedTrail[0], ...extendedTrail.slice(-1499)]
              : extendedTrail;
          });
        }
        setLivePosition(point);
        setLocationAccuracy(Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null);
        setLocation((current) => {
          if (!current || isFirstFix) return point;
          const radians = Math.PI / 180;
          const dLat = (point[0] - current[0]) * radians;
          const dLng = (point[1] - current[1]) * radians;
          const a = Math.sin(dLat / 2) ** 2
            + Math.cos(current[0] * radians) * Math.cos(point[0] * radians) * Math.sin(dLng / 2) ** 2;
          return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) < 300 ? current : point;
        });
        setLocationStatus({ kind: 'success', message: 'Live location is on. Location is used only for this visit and is not saved.' });
        const map = mapRef.current;
        if (isFirstFix) {
          const hotelDestination = hotelDestinationPositionRef.current;
          if (map && trackingStart) {
            map.setMaxBounds(activeMapBounds);
            map.setMinZoom(activeMapMinZoom);
            map.fitBounds(
              padMapBounds(boundsForPoints(trackingStart, point), 0.12),
              { maxZoom: 14 },
            );
          } else if (map && hotelDestination) {
            map.setMaxBounds(activeMapBounds);
            map.setMinZoom(activeMapMinZoom);
            map.fitBounds(
              padMapBounds(boundsForPoints(point, hotelDestination), 0.12),
              { maxZoom: 14 },
            );
          } else {
            focusMapAtLocation(point);
          }
        } else if (map && !hotelDestinationPositionRef.current) {
          const trackedStart = trackingStartPointRef.current;
          map.setMaxBounds(activeMapBounds);
          map.setMinZoom(activeMapMinZoom);
          if (trackedStart) {
            map.fitBounds(
              padMapBounds(boundsForPoints(trackedStart, point), 0.12),
              { maxZoom: 14 },
            );
          } else {
            map.panTo(point);
          }
        }
      },
      (error) => {
        if (destinationOnlyFocusRef.current) return;
        if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
        trackingWatchIdRef.current = null;
        stopDeviceHeadingListener();
        previousLivePositionRef.current = null;
        setLiveHeading(null);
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
  }, [activeMapBounds, activeMapMinZoom, focusMapAtLocation, startDeviceHeadingListener, stopDeviceHeadingListener]);

  const stopLiveTracking = () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    stopDeviceHeadingListener();
    previousLivePositionRef.current = null;
    setLiveHeading(null);
    setTrackingEnabled(false);
    if (livePosition) setLocation(livePosition);
    setOriginLabel((current) => current === 'Live location' ? 'Current location' : current);
    setLocationStatus({ kind: 'success', message: 'Live tracking stopped.' });
  };

  const togglePinnedMapLocation = useCallback((place: GeocodedBangkokLocation) => {
    const alreadyPinned = pinnedMapLocations.some((pin) => pin.locationId === place.id);
    setPinnedMapLocations((current) => alreadyPinned
      ? current.filter((pin) => pin.locationId !== place.id)
      : [...current, {
        locationId: place.id,
        name: place.name,
        address: place.address || place.description || '',
        category: place.category || 'Location',
        latitude: place.position[0],
        longitude: place.position[1],
      }]);
    setLocationStatus({
      kind: 'success',
      message: alreadyPinned ? `${place.name} unpinned from the map.` : `${place.name} pinned on the map.`,
    });
  }, [pinnedMapLocations]);

  const saveMapLocationToSavedPlaces = useCallback((location: PinnedMapLocationMarker) => {
    const locationId = location.locationId.slice(0, 240);
    if (savedMapLocations.some((saved) => saved.locationId === locationId)) {
      setLocationStatus({ kind: 'success', message: `${location.name} is already in your saved places.` });
      return;
    }
    saveMapLocation.mutate({
      locationId,
      data: {
        name: location.name.trim().slice(0, 240) || 'Saved location',
        address: location.address.slice(0, 1200),
        category: location.category.trim().slice(0, 80) || 'Location',
        latitude: location.latitude,
        longitude: location.longitude,
      },
    }, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: getListMapSavedLocationsQueryKey() });
        setLocationStatus({ kind: 'success', message: `${location.name} added to your saved places.` });
      },
      onError: () => {
        setLocationStatus({ kind: 'error', message: `${location.name} could not be saved. Please try again.` });
      },
    });
  }, [queryClient, saveMapLocation, savedMapLocations]);

  const setPlaceAsStartingPoint = useCallback((place: GeocodedBangkokLocation) => {
    setRoutePlannerOpen(true);
    setSelectedMapPlace(null);
    setClickedMapLocation(null);
    setStartingPoint(
      place.position,
      place.name,
      `Route start set to ${place.name}.`,
      place.id,
    );
  }, [setStartingPoint]);

  const selectPinnedMapLocation = useCallback((pinned: PinnedMapLocationMarker) => {
    const position: [number, number] = [pinned.latitude, pinned.longitude];
    setSelectedMapPlace(null);
    setClickedMapLocation(null);
    setSelectedGeocodedLocation({
      id: pinned.locationId,
      name: pinned.name,
      address: pinned.address,
      category: pinned.category,
      position,
    });
    focusMapAtLocation(position);
  }, [focusMapAtLocation]);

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

  const chooseSearchResult = (place: BangkokMapPlace) => {
    hotelDestinationPositionRef.current = null;
    setRoutePlannerOpen(false);
    const searchResult: GeocodedBangkokLocation = {
      id: `osm-guide-${place.id}`,
      name: place.name,
      address: place.address || place.name,
      category: place.category,
      position: place.position,
      ...(place.description ? { description: place.description } : {}),
      ...(place.imageUrl ? { imageUrl: place.imageUrl } : {}),
      ...(place.imageCredit ? { imageCredit: place.imageCredit } : {}),
      ...(place.imageSource ? { imageSource: place.imageSource } : {}),
      ...(place.imageLicense ? { imageLicense: place.imageLicense } : {}),
      ...(place.imageLicenseUrl ? { imageLicenseUrl: place.imageLicenseUrl } : {}),
    };
    setSelectedGeocodedLocation(searchResult);
    setManualDestination(null);
    setClickedMapLocation(null);
    selectMapPlace(place);
    setDestinationId('');
    setClickedMapLocation({
      id: searchResult.id,
      position: place.position,
      name: place.name,
      address: searchResult.address,
      loading: false,
    });
    setSearch(place.name);
    setSearchOpen(false);
    flyToPlace(mapRef.current, place);
  };

  const showHotelDestination = useCallback((
    destination: PendingHotelDestination,
    position: [number, number],
    lookup?: GeocodedBangkokLocation,
  ) => {
    const result: GeocodedBangkokLocation = {
      id: `guide-destination:${destination.id}`,
      name: destination.name,
      address: lookup?.address || destination.address,
      category: destination.mapCategory ?? 'Hotels',
      position,
      ...(lookup?.bounds ? { bounds: lookup.bounds } : {}),
      ...(destination.imageUrl ? { imageUrl: destination.imageUrl } : {}),
      ...(destination.imageCredit ? { imageCredit: destination.imageCredit } : {}),
      ...(destination.imageSource ? { imageSource: destination.imageSource } : {}),
      ...(destination.imageLicense ? { imageLicense: destination.imageLicense } : {}),
      ...(destination.imageLicenseUrl ? { imageLicenseUrl: destination.imageLicenseUrl } : {}),
      ...(destination.description ? { description: destination.description } : {}),
    };
    setSelectedGeocodedLocation(result);
    setManualDestination(result);
    setDestinationId('searched-destination');
    setSelectedMapPlace(null);
    setClickedMapLocation({ id: result.id, position, name: result.name, address: result.address, loading: false });
    setSearch(destination.name);
    setSearchOpen(false);
    destinationOnlyFocusRef.current = true;
    hotelDestinationPositionRef.current = null;
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    stopDeviceHeadingListener();
    previousLivePositionRef.current = null;
    trackingStartPointRef.current = null;
    setTrackingEnabled(false);
    setLocation(null);
    setLivePosition(null);
    setLiveHeading(null);
    setLocationAccuracy(null);
    setOriginLabel('');
    setOriginPlaceId('');
    setTrackingStartPoint(null);
    setTrackingStartLabel('');
    setTrackingTrailCoordinates([]);
    setRouteResults([]);
    setLocationLoading(false);
    setLocationStatus(null);
    focusMapAtLocation(position, lookup?.bounds);
  }, [focusMapAtLocation, stopDeviceHeadingListener]);

  const showFoodDestination = useCallback((
    focus: PendingFoodMapFocus,
    match: GeocodedBangkokLocation,
  ) => {
    if (!isPointInBangkok(match.position)) {
      setLocationStatus({ kind: 'error', message: 'Choose a restaurant location inside Bangkok.' });
      return;
    }
    pendingFoodMapFocusRef.current = null;
    pendingGuidePlaceMapFocusRef.current = null;
    hotelDestinationPositionRef.current = null;
    const result: GeocodedBangkokLocation = {
      ...match,
      id: `food-map:${focus.id}`,
      name: focus.name,
      address: match.address || focus.address,
      category: 'Restaurants',
      ...(focus.description ? { description: focus.description } : {}),
      ...(focus.imageUrl ? { imageUrl: focus.imageUrl } : {}),
      ...(focus.imageAlt ? { imageAlt: focus.imageAlt } : {}),
    };
    setSelectedGeocodedLocation(result);
    setManualDestination(result);
    setDestinationId('searched-destination');
    setSelectedMapPlace(null);
    setClickedMapLocation({
      id: result.id,
      position: result.position,
      name: result.name,
      address: result.address,
      loading: false,
    });
    setSearch(result.name);
    setSearchOpen(false);
    destinationOnlyFocusRef.current = true;
    focusMapAtLocation(result.position, result.bounds);
    hotelDestinationPositionRef.current = null;
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    stopDeviceHeadingListener();
    previousLivePositionRef.current = null;
    trackingStartPointRef.current = null;
    setTrackingEnabled(false);
    setLocation(null);
    setLivePosition(null);
    setLiveHeading(null);
    setLocationAccuracy(null);
    setOriginLabel('');
    setOriginPlaceId('');
    setTrackingStartPoint(null);
    setTrackingStartLabel('');
    setTrackingTrailCoordinates([]);
    setRouteResults([]);
    setLocationLoading(false);
    setLocationStatus({ kind: 'success', message: `${result.name} is shown at the selected restaurant location.` });
  }, [focusMapAtLocation, stopDeviceHeadingListener]);

  const showGuidePlaceDestination = useCallback((
    focus: PendingGuidePlaceMapFocus,
    match?: GeocodedBangkokLocation,
  ) => {
    const position = match?.position ?? focus.position;
    if (!position || !isPointInBangkok(position)) {
      setLocationStatus({ kind: 'error', message: `Could not confirm ${focus.name} inside Bangkok.` });
      setSearchOpen(true);
      return;
    }

    pendingGuidePlaceMapFocusRef.current = null;
    pendingFoodMapFocusRef.current = null;
    foodMapFocusControllerRef.current?.abort();
    pendingHotelDestinationRef.current = null;
    showHotelDestination({
      id: focus.id,
      name: focus.name,
      address: match?.address || focus.address,
      ...(focus.imageUrl ? { imageUrl: focus.imageUrl } : {}),
      ...(focus.description ? { description: focus.description } : {}),
      mapCategory: 'Attractions',
    }, position, match);
    setLocationStatus({ kind: 'success', message: `${focus.name} is shown on the map.` });
  }, [showHotelDestination]);

  const chooseGeocodedResult = useCallback((result: GeocodedBangkokLocation) => {
    if (mapProvider === 'mapbox' && !isPointInBangkok(result.position)) {
      setLocationStatus({ kind: 'error', message: 'This map only shows locations in Bangkok.' });
      return;
    }
    const pendingHotel = pendingHotelDestinationRef.current;
    if (pendingHotel) {
      if (!isPointInBangkok(result.position)) {
        setLocationStatus({ kind: 'error', message: 'Choose a Bangkok hotel result to show it on the map.' });
        return;
      }
      pendingHotelDestinationRef.current = null;
      showHotelDestination(pendingHotel, result.position, result);
      return;
    }
    const pendingFood = pendingFoodMapFocusRef.current;
    if (pendingFood) {
      showFoodDestination(pendingFood, result);
      return;
    }
    const pendingGuidePlace = pendingGuidePlaceMapFocusRef.current;
    if (pendingGuidePlace) {
      if (!isPointInBangkok(result.position)) {
        setLocationStatus({ kind: 'error', message: 'Choose a Bangkok place result to show it on the map.' });
        return;
      }
      showGuidePlaceDestination(pendingGuidePlace, result);
      return;
    }
    hotelDestinationPositionRef.current = null;
    setSelectedGeocodedLocation(result);
    setManualDestination(null);
    setDestinationId('');
    setSelectedMapPlace(null);
    setClickedMapLocation({ id: result.id, position: result.position, name: result.name, address: result.address, loading: false });
    setSearchOpen(false);
    focusMapAtLocation(result.position, result.bounds);
  }, [focusMapAtLocation, mapProvider, showFoodDestination, showGuidePlaceDestination, showHotelDestination]);

  const showSavedPlaceOnMap = useCallback((focus: PendingSavedPlaceMapFocus) => {
    mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pendingHotelDestinationRef.current = null;
    pendingFoodMapFocusRef.current = null;
    hotelDestinationPositionRef.current = null;
    setSelectedMapPlace(null);
    setClickedMapLocation(null);
    setManualDestination(null);
    setDestinationId('');

    const id = `osm-saved-place:${focus.id}`;
    if (focus.position) {
      if (mapProvider === 'mapbox' && !isPointInBangkok(focus.position)) {
        setLocationStatus({ kind: 'error', message: 'This map only shows locations in Bangkok.' });
        return;
      }
      savedPlaceGeocodeControllerRef.current?.abort();
      setGeocodedResults([]);
      setGeocodeStatus('ready');
      setSearch(focus.name);
      setSearchOpen(false);
      chooseGeocodedResult({
        id,
        name: focus.name,
        address: focus.address,
        category: focus.category,
        position: focus.position,
      });
      setLocationStatus({ kind: 'success', message: `${focus.name} is shown on the map.` });
      return;
    }

    savedPlaceGeocodeControllerRef.current?.abort();
    const controller = new AbortController();
    savedPlaceGeocodeControllerRef.current = controller;
    setSelectedGeocodedLocation(null);
    setSearch(focus.searchQuery);
    setSearchOpen(true);
    setGeocodeStatus('loading');
    searchWorldwideLocations(focus.searchQuery, controller.signal, locale)
      .then((results) => {
        if (controller.signal.aborted) return;
        const scopedResults = mapProvider === 'mapbox'
          ? results.filter((result) => isPointInBangkok(result.position))
          : results;
        setGeocodedResults(scopedResults);
        setGeocodeStatus('ready');
        const match = scopedResults[0];
        if (!match) {
          setLocationStatus({ kind: 'error', message: `Could not find ${focus.name} on the map.` });
          return;
        }
        chooseGeocodedResult({
          ...match,
          id,
          name: focus.name,
          address: match.address || focus.address,
          category: focus.category,
        });
        setSearch(focus.name);
        setLocationStatus({ kind: 'success', message: `${focus.name} is shown on the map.` });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setGeocodeStatus('error');
        setLocationStatus({ kind: 'error', message: `Could not find ${focus.name} on the map.` });
      });
  }, [chooseGeocodedResult, locale, mapProvider]);

  useEffect(() => {
    const showPendingSavedPlace = () => {
      const focus = consumeSavedPlaceMapFocus();
      if (focus) showSavedPlaceOnMap(focus);
    };
    showPendingSavedPlace();
    window.addEventListener(SAVED_PLACE_MAP_FOCUS_EVENT, showPendingSavedPlace);
    return () => window.removeEventListener(SAVED_PLACE_MAP_FOCUS_EVENT, showPendingSavedPlace);
  }, [showSavedPlaceOnMap]);

  useEffect(() => {
    const showPendingFoodFocus = () => {
      const focus = consumeFoodMapFocus();
      if (!focus) return;
      foodMapFocusControllerRef.current?.abort();
      pendingGuidePlaceMapFocusRef.current = null;
      mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      if (focus.position) {
        pendingFoodMapFocusRef.current = null;
        showFoodDestination(focus, {
          id: focus.id,
          name: focus.name,
          address: focus.address,
          category: 'Restaurants',
          position: focus.position,
        });
        return;
      }

      pendingFoodMapFocusRef.current = focus;
      const controller = new AbortController();
      foodMapFocusControllerRef.current = controller;
      setGeocodedResults([]);
      setGeocodeStatus('idle');
      setLocationStatus({ kind: 'success', message: `Looking up ${focus.name} on the map.` });

      const normalizeName = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      const targetName = normalizeName(focus.name);
      const queries = [...new Set([focus.searchQuery, focus.fallbackQuery].filter((query): query is string => Boolean(query)))];
      const searchRestaurant = async () => {
        for (const query of queries) {
          const results = await searchBangkokRestaurantLocations(query, controller.signal, locale);
          if (controller.signal.aborted) return;
          const match = results.find((candidate) => {
            const candidateName = normalizeName(candidate.name);
            return targetName.length > 0
              && (candidateName === targetName || candidateName.includes(targetName));
          });
          if (match) {
            showFoodDestination(focus, match);
            return;
          }
        }

        if (controller.signal.aborted) return;
        submitSearchImmediately.current = true;
        setGeocodedResults([]);
        setGeocodeStatus('idle');
        setSearch(focus.searchQuery);
        setSearchOpen(false);
        setSearchRequestVersion((version) => version + 1);
      };

      void searchRestaurant().catch(() => {
        if (controller.signal.aborted) return;
        submitSearchImmediately.current = true;
        setGeocodedResults([]);
        setGeocodeStatus('idle');
        setSearch(focus.searchQuery);
        setSearchOpen(false);
        setSearchRequestVersion((version) => version + 1);
      });
    };

    showPendingFoodFocus();
    window.addEventListener(FOOD_MAP_FOCUS_EVENT, showPendingFoodFocus);
    return () => {
      window.removeEventListener(FOOD_MAP_FOCUS_EVENT, showPendingFoodFocus);
      foodMapFocusControllerRef.current?.abort();
    };
  }, [locale, showFoodDestination]);

  useEffect(() => {
    const showPendingGuidePlace = () => {
      const focus = consumeGuidePlaceMapFocus();
      if (!focus) return;
      pendingFoodMapFocusRef.current = null;
      foodMapFocusControllerRef.current?.abort();
      mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      if (focus.position && isPointInBangkok(focus.position)) {
        showGuidePlaceDestination(focus);
        return;
      }

      pendingGuidePlaceMapFocusRef.current = focus;
      const address = focus.address.trim();
      const locationHint = address && address.toLocaleLowerCase() !== 'location unavailable' ? address : '';
      const query = [focus.name, locationHint, 'Bangkok, Thailand'].filter(Boolean).join(', ');
      submitSearchImmediately.current = true;
      setGeocodedResults([]);
      setGeocodeStatus('idle');
      setSearch(query);
      setSearchOpen(false);
      setLocationStatus({ kind: 'success', message: `Looking up ${focus.name} on the map.` });
      setSearchRequestVersion((version) => version + 1);
    };

    showPendingGuidePlace();
    window.addEventListener(GUIDE_PLACE_MAP_FOCUS_EVENT, showPendingGuidePlace);
    return () => {
      window.removeEventListener(GUIDE_PLACE_MAP_FOCUS_EVENT, showPendingGuidePlace);
    };
  }, [showGuidePlaceDestination]);

  useEffect(() => {
    const focus = pendingFoodMapFocusRef.current;
    if (!focus || (geocodeStatus !== 'ready' && geocodeStatus !== 'error')) return;

    if (geocodeStatus === 'ready') {
      const normalizeName = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      const targetName = normalizeName(focus.name);
      const result = geocodedResults.find((candidate) => (
        isPointInBangkok(candidate.position)
        && targetName.length > 0
        && normalizeName(candidate.name) === targetName
      ));
      if (result) {
        showFoodDestination(focus, result);
        mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    if (focus.fallbackQuery && focus.searchQuery !== focus.fallbackQuery) {
      pendingFoodMapFocusRef.current = { ...focus, searchQuery: focus.fallbackQuery };
      submitSearchImmediately.current = true;
      setSearch(focus.fallbackQuery);
      setSearchOpen(true);
      setSearchRequestVersion((version) => version + 1);
      return;
    }

    setLocationStatus({
      kind: 'error',
      message: `Exact map location for ${focus.name} could not be confirmed. Select the matching restaurant from the map search results.`,
    });
    setSearchOpen(true);
  }, [geocodeStatus, geocodedResults, showFoodDestination]);

  useEffect(() => {
    const focus = pendingGuidePlaceMapFocusRef.current;
    if (!focus || (geocodeStatus !== 'ready' && geocodeStatus !== 'error')) return;

    if (geocodeStatus === 'ready') {
      const normalizeName = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      const targetName = normalizeName(focus.name);
      const result = geocodedResults.find((candidate) => {
        if (!isPointInBangkok(candidate.position) || !targetName) return false;
        const candidateName = normalizeName(candidate.name);
        const candidateAddress = normalizeName(candidate.address);
        return candidateName === targetName
          || candidateName.includes(targetName)
          || candidateAddress.includes(targetName);
      });
      if (result) {
        showGuidePlaceDestination(focus, result);
        return;
      }
    }

    setLocationStatus({
      kind: 'error',
      message: `Exact map location for ${focus.name} could not be confirmed. Select the matching Bangkok result.`,
    });
    setSearchOpen(true);
  }, [geocodeStatus, geocodedResults, showGuidePlaceDestination]);

  useEffect(() => {
    if (handledHotelHandoffRef.current) return;
    handledHotelHandoffRef.current = true;
    const destination = consumeHotelDestination();
    if (!destination) return;
    hotelLookupAttemptRef.current = 0;
    mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (destination.position) {
      pendingHotelDestinationRef.current = null;
      showHotelDestination(destination, destination.position);
      return;
    }

    pendingHotelDestinationRef.current = destination;
    const address = destination.address.trim();
    const locationHint = address && address.toLocaleLowerCase() !== 'location unavailable' ? address : '';
    const query = [destination.name, locationHint, 'Bangkok, Thailand'].filter(Boolean).join(', ');
    hotelLookupAttemptRef.current = 1;
    setGeocodedResults([]);
    setGeocodeStatus('idle');
    setSearchOpen(false);
    setLocationStatus({ kind: 'success', message: `Looking up ${destination.name} on the map.` });
    const controller = new AbortController();
    let lookupIsCurrent = true;
    let fallbackStarted = false;
    const startSearchFallback = () => {
      if (!lookupIsCurrent || fallbackStarted || pendingHotelDestinationRef.current?.id !== destination.id) return;
      fallbackStarted = true;
      hotelLookupAttemptRef.current = 2;
      submitSearchImmediately.current = true;
      setGeocodedResults([]);
      setGeocodeStatus('idle');
      setSearch(query);
      setSearchOpen(false);
      setSearchRequestVersion((version) => version + 1);
    };
    const timeout = window.setTimeout(() => {
      controller.abort();
      startSearchFallback();
    }, 8_000);
    const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const targetName = normalize(destination.name);
    searchBangkokHotelLocations(query, controller.signal, locale)
      .then((results) => {
        if (!lookupIsCurrent || controller.signal.aborted || pendingHotelDestinationRef.current?.id !== destination.id) return;
        const match = results.find((candidate) => {
          if (!isPointInBangkok(candidate.position)) return false;
          const resultName = normalize(candidate.name);
          const resultAddress = normalize(candidate.address);
          return resultName === targetName
            || resultName.includes(targetName)
            || resultAddress.includes(targetName);
        });
        if (match) {
          pendingHotelDestinationRef.current = null;
          hotelLookupAttemptRef.current = 0;
          showHotelDestination(destination, match.position, match);
          return;
        }
        startSearchFallback();
      })
      .catch(() => startSearchFallback())
      .finally(() => window.clearTimeout(timeout));
    return () => {
      lookupIsCurrent = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [locale, showHotelDestination]);

  useEffect(() => {
    const destination = pendingHotelDestinationRef.current;
    if (!destination || geocodeStatus === 'idle' || geocodeStatus === 'loading') return undefined;
    if (geocodeStatus === 'error' && hotelLookupAttemptRef.current > 0) {
      setLocationStatus({ kind: 'error', message: `Could not find ${destination.name} automatically. Choose a matching map result or search again.` });
      setSearchOpen(true);
      return undefined;
    }

    const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const targetName = normalize(destination.name);
    const match = geocodedResults.find((candidate) => {
      if (!isPointInBangkok(candidate.position)) return false;
      const resultName = normalize(candidate.name);
      const resultAddress = normalize(candidate.address);
      return resultName === targetName
        || resultName.includes(targetName)
        || resultAddress.includes(targetName);
    });
    if (match) {
      pendingHotelDestinationRef.current = null;
      hotelLookupAttemptRef.current = 0;
      showHotelDestination(destination, match.position, match);
      return undefined;
    }
    if (hotelLookupAttemptRef.current === 0) {
      hotelLookupAttemptRef.current = 1;
      const controller = new AbortController();
      let lookupIsCurrent = true;
      let fallbackStarted = false;
      const lookupQuery = [destination.name, destination.address, 'Bangkok, Thailand']
        .filter((part) => part && part.toLocaleLowerCase() !== 'location unavailable')
        .join(', ');
      const retryBangkokSearch = () => {
        if (!lookupIsCurrent || fallbackStarted || pendingHotelDestinationRef.current?.id !== destination.id) return;
        fallbackStarted = true;
        hotelLookupAttemptRef.current = 2;
        const fallbackQuery = [destination.name, 'Bangkok, Thailand'].join(', ');
        submitSearchImmediately.current = true;
        setGeocodedResults([]);
        setGeocodeStatus('idle');
        setSearch(fallbackQuery);
        setSearchOpen(true);
        setLocationStatus({ kind: 'success', message: `Checking another Bangkok map search for ${destination.name}.` });
        setSearchRequestVersion((version) => version + 1);
      };
      const timeout = window.setTimeout(() => {
        controller.abort();
        retryBangkokSearch();
      }, 8_000);
      searchBangkokHotelLocations(lookupQuery, controller.signal, locale)
        .then((results) => {
          if (controller.signal.aborted || pendingHotelDestinationRef.current?.id !== destination.id) return;
          const mapboxMatch = results.find((candidate) => {
            const resultName = normalize(candidate.name);
            const resultAddress = normalize(candidate.address);
            return resultName === targetName
              || resultName.includes(targetName)
              || resultAddress.includes(targetName);
          });
          if (mapboxMatch) {
            pendingHotelDestinationRef.current = null;
            hotelLookupAttemptRef.current = 0;
            showHotelDestination(destination, mapboxMatch.position, mapboxMatch);
            return;
          }
          if (results.length) {
            setGeocodedResults(results);
            setGeocodeStatus('ready');
            return;
          }
          retryBangkokSearch();
        })
        .catch(() => retryBangkokSearch())
        .finally(() => window.clearTimeout(timeout));
      return () => {
        lookupIsCurrent = false;
        window.clearTimeout(timeout);
        controller.abort();
      };
    }
    setLocationStatus({ kind: 'error', message: `Choose the matching ${destination.name} result from the map search.` });
    setSearchOpen(true);
    return undefined;
  }, [geocodeStatus, geocodedResults, locale, showHotelDestination]);

  const clearNearbyPanel = () => {
    nearbySearchGenerationRef.current += 1;
    nearbySearchControllerRef.current?.abort();
    nearbySearchControllerRef.current = null;
    setNearbyPanelOpen(false);
    setNearbySearchIntent(null);
    setNearbyPlaces([]);
    setNearbySearchCenter(null);
    setNearbySearchStatus('idle');
    setNearbySearchError('');
  };

  const loadNearbyPlaces = async (intent: NearbySearchIntent, center: [number, number]) => {
    nearbySearchControllerRef.current?.abort();
    const controller = new AbortController();
    nearbySearchControllerRef.current = controller;
    setNearbyPanelOpen(true);
    setNearbySearchIntent(intent);
    setNearbySearchCenter(center);
    setNearbySearchStatus('loading');
    setNearbySearchError('');
    setNearbyPlaces([]);
    try {
      const places = await searchNearbyPlaces(center, intent.category, controller.signal);
      if (controller.signal.aborted) return;
      setNearbyPlaces(places);
      setNearbySearchStatus(places.length ? 'ready' : 'empty');
      focusMapAtLocation(center);
    } catch (error) {
      if (controller.signal.aborted) return;
      setNearbySearchStatus('error');
      setNearbySearchError(getSafeErrorMessage(error, 'Nearby places could not be loaded. Check your connection and try again.'));
    }
  };

  const startNearbySearch = (intent: NearbySearchIntent) => {
    clearNearbyPanel();
    const generation = nearbySearchGenerationRef.current;
    setNearbyPanelOpen(true);
    setNearbySearchIntent(intent);
    setNearbySearchStatus('locating');
    setSearchOpen(false);
    setSelectedMapPlace(null);
    setSelectedGeocodedLocation(null);
    setClickedMapLocation(null);
    setManualDestination(null);
    setDestinationId('');
    setRouteModeManuallySelected(false);
    if (trackingEnabled && livePosition) {
      void loadNearbyPlaces(intent, livePosition);
      return;
    }
    requestLocation(false, {
      onSuccess: (point) => {
        if (generation === nearbySearchGenerationRef.current) void loadNearbyPlaces(intent, point);
      },
      onError: (message) => {
        if (generation !== nearbySearchGenerationRef.current) return;
        setNearbySearchStatus('error');
        setNearbySearchError(message);
      },
    });
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchOpen(true);
    if (enableAddressSearch && typedNearbyIntent) {
      startNearbySearch(typedNearbyIntent);
      return;
    }
    clearNearbyPanel();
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

  const activeRouteOrigin = trackingEnabled && livePosition ? livePosition : location;
  const locationButtonLabel = trackingEnabled ? 'Stop live tracking' : locationLoading ? 'Finding location…' : 'Use my location';
  const toggleLiveLocation = () => {
    if (trackingEnabled) {
      stopLiveTracking();
    } else {
      hotelDestinationPositionRef.current = null;
      startLiveTracking();
    }
  };
  const routeHref = activeRouteOrigin && selectedDestination && travelMode !== 'transit'
    ? directionsLink(activeRouteOrigin, selectedDestination.position, travelMode)
    : undefined;
  const selectTravelMode = (mode: TravelMode) => {
    setRouteModeManuallySelected(true);
    setTravelMode(mode);
    if (mode === 'transit' && (!location || !selectedDestination)) {
      setLocationStatus({ kind: 'error', message: 'Choose a destination and set your starting location before requesting bus or train directions.' });
    }
  };
  const selectRouteAlternative = (mode: TravelMode, index: number) => {
    setRouteResults((current) => current.map((route) => {
      if (route.mode !== mode || !route.alternatives?.[index]) return route;
      const alternative = route.alternatives[index];
      return {
        ...route,
        selectedAlternativeIndex: index,
        distanceMeters: alternative.distanceMeters,
        durationSeconds: alternative.durationSeconds,
        coordinates: routeAlternativeCoordinates(alternative),
        steps: alternative.steps,
        transfers: alternative.transfers,
        departureTime: alternative.departureTime,
        arrivalTime: alternative.arrivalTime,
        walkingDurationSeconds: alternative.walkingDurationSeconds,
        waitingDurationSeconds: alternative.waitingDurationSeconds,
        legs: alternative.legs,
      };
    }));
  };

  return (
    <section
      className={[
        'bangkok-map',
        enableAddressSearch ? 'bangkok-map--address-search' : '',
        routePlannerOpen ? 'is-routing' : '',
        selectedMapPlace || selectedGeocodedLocation || clickedMapLocation ? 'has-selection' : '',
      ].filter(Boolean).join(' ')}
      aria-label="Bangkok City Map"
    >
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
              aria-expanded={searchOpen && (matchingPlaces.length > 0 || geocodedResults.length > 0 || geocodeStatus !== 'idle' || Boolean(enableAddressSearch && typedNearbyIntent))}
              aria-controls="bangkok-map-search-results"
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
              onChange={(event) => { pendingHotelDestinationRef.current = null; clearNearbyPanel(); setSearch(event.target.value); setGeocodedResults([]); setGeocodeStatus('idle'); setSelectedGeocodedLocation(null); setSearchOpen(true); }}
              data-testid="input-map-search"
            />
            {enableAddressSearch && <button type="submit" className="bangkok-map__search-submit" aria-label="Search Bangkok map" title="Search Bangkok map" onMouseDown={(event) => event.preventDefault()}><Search size={15} /></button>}
          </form>
          {searchOpen && (matchingPlaces.length > 0 || geocodedResults.length > 0 || (enableAddressSearch && (geocodeStatus !== 'idle' || typedNearbyIntent))) && (
            <div className="bangkok-map__suggestions" id="bangkok-map-search-results" role="listbox" aria-label="Bangkok map search results">
              {enableAddressSearch && typedNearbyIntent && <button type="button" role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => startNearbySearch(typedNearbyIntent)} data-testid="option-map-search-nearby">
                <CategorySymbol category={typedNearbyIntent.category === 'all' ? 'Attractions' : typedNearbyIntent.category} className="bangkok-map__suggestion-symbol" symbols={activeCategorySymbols} colors={activeCategoryColors} />
                <span><strong>Search {typedNearbyIntent.label.toLocaleLowerCase()} near me</strong><small>Use your device location</small></span>
              </button>}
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
          {enableAddressSearch && <button
            className="bangkok-map__button bangkok-map__directions-toggle"
            type="button"
            onClick={() => setRoutePlannerOpen((open) => !open)}
            aria-expanded={routePlannerOpen}
            aria-controls="bangkok-map-route-planner"
            data-testid="button-map-open-directions"
          >
            <Navigation size={15} aria-hidden="true" />
            <span>Directions</span>
          </button>}
          <button className="bangkok-map__button bangkok-map__location-desktop" type="button" onClick={toggleLiveLocation} disabled={locationLoading} data-testid="button-map-location" aria-pressed={trackingEnabled}>
            <LocateFixed size={14} />{locationButtonLabel}
          </button>
        </div>
      </div>

      {selectedGeocodedLocation && <div className="bangkok-map__search-selected" role="status" data-testid="status-map-search-selected">
        <span><Check size={14} /> Showing <strong>{selectedGeocodedLocation.name}</strong> · {selectedGeocodedLocation.position[0].toFixed(5)}, {selectedGeocodedLocation.position[1].toFixed(5)}</span>
        <button type="button" onClick={() => setSelectedGeocodedLocation(null)}>Clear pin</button>
      </div>}

      {isBangkokGuideMap
        ? <section className="bangkok-map__rail-legend" aria-label="Bangkok transit lines" data-testid="guide-metro-lines">
          <div className="bangkok-map__rail-legend-heading">Bangkok transit lines</div>
          <div className="bangkok-map__rail-legend-items">
            {guideMetroLines.map((line) => <span className="bangkok-map__rail-legend-item" key={line.key}>
              <i aria-hidden="true" style={{ backgroundColor: line.color }} />
              {line.name}
            </span>)}
          </div>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            Route data © OpenStreetMap contributors · ODbL
          </a>
        </section>
        : <section className="bangkok-map__filter-panel" aria-label="Filter map places">
          <div className="bangkok-map__filter-heading">
            <span>Explore by category</span>
            <span>{activeCategory === 'All' ? 'All places' : activeCategory}</span>
          </div>
          <div className="bangkok-map__filters" role="group" aria-label="Map place categories">
            <button
              type="button"
              className="bangkok-map__filter"
              aria-pressed={activeCategory === 'All'}
              onClick={() => selectMapCategory('All')}
              data-testid="button-map-category-all"
            >All</button>
            {availableCategories.map((category) => (
              <button
                type="button"
                className="bangkok-map__filter"
                key={category}
                aria-pressed={activeCategory === category}
                onClick={() => selectMapCategory(category)}
                data-testid={`button-map-category-${category.toLowerCase().replaceAll(' ', '-')}`}
              >
                <CategorySymbol category={category} className="bangkok-map__filter-mark" symbols={activeCategorySymbols} colors={activeCategoryColors} />
                {category}
              </button>
            ))}
          </div>
        </section>}

      <div className={`bangkok-map__workspace${selectedMapPlace || selectedGeocodedLocation || clickedMapLocation ? ' has-selection' : ''}`} ref={mapWrapRef}>
        {(selectedMapPlace || selectedGeocodedLocation || clickedMapLocation) && <aside
          className={`bangkok-map__side-panel${mobileDetailPanelCollapsed ? ' is-collapsed' : ''}`}
          aria-label="Selected place details"
          data-testid={selectedMapPlace ? `card-map-place-${selectedMapPlace.id}` : selectedGeocodedLocation ? 'status-map-search-selected-details' : 'status-map-clicked-location'}
        >
          <button
            type="button"
            className="bangkok-map__sheet-handle"
            aria-label={mobileDetailPanelCollapsed ? 'Expand place details' : 'Collapse place details'}
            aria-expanded={!mobileDetailPanelCollapsed}
            onPointerDown={(event: ReactPointerEvent<HTMLButtonElement>) => {
              mobileDetailPanelPointerStart.current = event.clientY;
              suppressMobileDetailPanelClick.current = false;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerUp={(event: ReactPointerEvent<HTMLButtonElement>) => {
              const startY = mobileDetailPanelPointerStart.current;
              if (startY === null) return;
              const distance = event.clientY - startY;
              if (Math.abs(distance) >= 28) {
                setMobileDetailPanelCollapsed(distance > 0);
                suppressMobileDetailPanelClick.current = true;
              }
              mobileDetailPanelPointerStart.current = null;
            }}
            onPointerCancel={() => { mobileDetailPanelPointerStart.current = null; }}
            onClick={() => {
              if (suppressMobileDetailPanelClick.current) {
                suppressMobileDetailPanelClick.current = false;
                return;
              }
              setMobileDetailPanelCollapsed((collapsed) => !collapsed);
            }}
            data-testid="button-map-detail-sheet-toggle"
          >
            <span aria-hidden="true" />
          </button>
          <button type="button" className="bangkok-map__side-close" aria-label="Close place details" onClick={() => { setSelectedMapPlace(null); setSelectedGeocodedLocation(null); setClickedMapLocation(null); }}>
            <X size={16} />
          </button>
          {selectedMapPlace ? <>
            {selectedMapPlace.imageUrl
              ? <img className="bangkok-map__side-image" src={selectedMapPlace.imageUrl} alt={selectedMapPlace.imageAlt || selectedMapPlace.name} loading="lazy" />
              : <div className="bangkok-map__side-image-placeholder">Photo not available</div>}
            {!readOnly && <MapLocationSaveButton
              saved={savedMapLocations.some((saved) => saved.locationId === selectedMapPlace.id)}
              saving={saveMapLocation.isPending}
              onSave={() => saveMapLocationToSavedPlaces({
                locationId: selectedMapPlace.id,
                name: selectedMapPlace.name,
                address: selectedMapPlace.address || selectedMapPlace.description || '',
                category: selectedMapPlace.category || 'Location',
                latitude: selectedMapPlace.position[0],
                longitude: selectedMapPlace.position[1],
              })}
            />}
            <div className="bangkok-map__side-copy">
              <span className="bangkok-map__popup-category">{selectedMapPlace.category}</span>
              <h2>{selectedMapPlace.name}</h2>
              {selectedMapPlace.description && <p>{selectedMapPlace.description}</p>}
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
                  : null;
              })()}
              {selectedGeocodedLocation?.id === `osm-guide-${selectedMapPlace.id}`
                ? <div className="bangkok-map__popup-actions">
                  <button type="button" onClick={() => selectedGeocodedLocation && startDirections(selectedGeocodedLocation)} data-testid="button-geocoded-place-directions"><Navigation size={15} />Directions</button>
                  <button
                    type="button"
                    onClick={() => selectedGeocodedLocation && togglePinnedMapLocation(selectedGeocodedLocation)}
                    disabled={!selectedGeocodedLocation}
                    aria-pressed={pinnedMapLocations.some((pin) => pin.locationId === selectedGeocodedLocation?.id)}
                    data-testid="button-geocoded-place-pin"
                  >
                    {pinnedMapLocations.some((pin) => pin.locationId === selectedGeocodedLocation?.id) ? <><Check size={15} />Pinned</> : <><MapPin size={15} />Pin</>}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectedGeocodedLocation && setPlaceAsStartingPoint(selectedGeocodedLocation)}
                    aria-pressed={originPlaceId === selectedGeocodedLocation?.id}
                    data-testid="button-geocoded-place-start"
                  ><LocateFixed size={15} />Use as starting point</button>
                </div>
                : <div className="bangkok-map__popup-actions">
          <button type="button" onClick={() => { setDestination(selectedMapPlace); setRoutePlannerOpen(true); setLocationStatus({ kind: 'success', message: `${selectedMapPlace.name} is set as your destination.` }); }} data-testid="button-map-place-destination">Set as destination</button>
                  <button type="button" onClick={() => startDirectionsToPoint(selectedMapPlace.position, selectedMapPlace.name, selectedMapPlace.category, selectedMapPlace.address)} data-testid="button-map-place-directions">Directions</button>
                  <button type="button" onClick={() => voicePlaying ? stopVoice() : speakGuide(`${selectedMapPlace.name}. ${selectedMapPlace.description || ''} ${selectedMapPlace.address || ''} ${selectedMapPlace.openingHours ? `Opening hours: ${selectedMapPlace.openingHours}.` : ''}`)} aria-pressed={voicePlaying} data-testid="button-map-place-voice">
                    {voicePlaying ? <><VolumeX size={14} />Stop voice guide</> : <><Volume2 size={14} />Listen to place guide</>}
                  </button>
                  {selectedMapPlace.guideCategory && <button type="button" onClick={() => onOpenGuideCategory(selectedMapPlace.guideCategory!)}>Open full guide</button>}
                </div>}
            </div>
          </> : selectedGeocodedLocation ? <>
            {selectedGeocodedLocation.imageUrl
              ? <img className="bangkok-map__side-image" src={selectedGeocodedLocation.imageUrl} alt={selectedGeocodedLocation.name} loading="lazy" />
              : !selectedGeocodedLocation.id.startsWith('osm-') && <div className="bangkok-map__side-image-placeholder">Photo not available</div>}
            {!readOnly && <MapLocationSaveButton
              saved={savedMapLocations.some((saved) => saved.locationId === selectedGeocodedLocation.id)}
              saving={saveMapLocation.isPending}
              onSave={() => saveMapLocationToSavedPlaces({
                locationId: selectedGeocodedLocation.id,
                name: selectedGeocodedLocation.name,
                address: selectedGeocodedLocation.address || selectedGeocodedLocation.description || '',
                category: selectedGeocodedLocation.category || 'Location',
                latitude: selectedGeocodedLocation.position[0],
                longitude: selectedGeocodedLocation.position[1],
              })}
            />}
            <div className="bangkok-map__side-copy">
              <span className="bangkok-map__popup-category">{selectedGeocodedLocation.category}</span>
              <h2>{selectedGeocodedLocation.name}</h2>
              {(selectedGeocodedLocation.description || selectedGeocodedLocation.address) && <p>{selectedGeocodedLocation.description || selectedGeocodedLocation.address}</p>}
              <div className="bangkok-map__popup-facts">
                <span>{selectedGeocodedLocation.position[0].toFixed(5)}, {selectedGeocodedLocation.position[1].toFixed(5)}</span>
              </div>
              <div className="bangkok-map__popup-actions">
                <button type="button" onClick={() => startDirections(selectedGeocodedLocation)} data-testid="button-geocoded-place-directions"><Navigation size={15} />Directions</button>
                <button
                  type="button"
                  onClick={() => togglePinnedMapLocation(selectedGeocodedLocation)}
                  aria-pressed={pinnedMapLocations.some((pin) => pin.locationId === selectedGeocodedLocation.id)}
                  data-testid="button-geocoded-place-pin"
                >
                  {pinnedMapLocations.some((pin) => pin.locationId === selectedGeocodedLocation.id) ? <><Check size={15} />Pinned</> : <><MapPin size={15} />Pin</>}
                </button>
                <button
                  type="button"
                  onClick={() => setPlaceAsStartingPoint(selectedGeocodedLocation)}
                  aria-pressed={originPlaceId === selectedGeocodedLocation.id}
                  data-testid="button-geocoded-place-start"
                ><LocateFixed size={15} />Use as starting point</button>
              </div>
            </div>
          </> : clickedMapLocation && <>
            {clickedMapLocation.imageUrl
              ? <img className="bangkok-map__side-image" src={clickedMapLocation.imageUrl} alt={`Photo of ${clickedMapLocation.name}`} loading="lazy" />
              : <div className="bangkok-map__side-image-placeholder">{clickedMapLocation.loading ? 'Finding place details…' : 'Place details'}</div>}
            {!readOnly && <MapLocationSaveButton
              saved={savedMapLocations.some((saved) => saved.locationId === clickedMapLocation.id)}
              saving={saveMapLocation.isPending}
              onSave={() => saveMapLocationToSavedPlaces({
                locationId: clickedMapLocation.id,
                name: clickedMapLocation.name,
                address: clickedMapLocation.address || '',
                category: 'Attractions',
                latitude: clickedMapLocation.position[0],
                longitude: clickedMapLocation.position[1],
              })}
            />}
            <div className="bangkok-map__side-copy">
              <span className="bangkok-map__popup-category">{clickedMapLocation.category || 'Map location'}</span>
              <h2>{clickedMapLocation.name}</h2>
              {clickedMapLocation.address && <p>{clickedMapLocation.address}</p>}
              <div className="bangkok-map__popup-facts"><span>{clickedMapLocation.position[0].toFixed(5)}, {clickedMapLocation.position[1].toFixed(5)}</span></div>
              <div className="bangkok-map__popup-actions">
                <button type="button" onClick={() => startDirectionsToPoint(clickedMapLocation.position, clickedMapLocation.name, 'Attractions', clickedMapLocation.address)} data-testid="button-clicked-place-directions">Directions</button>
              </div>
            </div>
          </>}
        </aside>}
        <div className="bangkok-map__canvas">
        {mapEngineStatus === 'loading' && <div className="bangkok-map__map-loading" role="status">Loading the interactive map…</div>}
        <button
          className="bangkok-map__view-toggle"
          ref={mapLayerToggleRef}
          type="button"
          aria-label={mapProvider === 'mapbox' ? 'Open Mapbox styles and layers' : 'Open Google Maps styles and layers'}
          title="Map styles and layers"
          aria-expanded={mapLayerMenuOpen}
          aria-controls="bangkok-map-layer-menu"
          onClick={() => setMapLayerMenuOpen((current) => !current)}
          data-testid="button-map-view-toggle"
        >
          <Layers size={15} aria-hidden="true" />
          <span>Layers</span>
        </button>
        <button
          className="bangkok-map__button bangkok-map__location-mobile"
          type="button"
          onClick={toggleLiveLocation}
          disabled={locationLoading}
          aria-label={locationButtonLabel}
          title={locationButtonLabel}
          aria-pressed={trackingEnabled}
          data-testid="button-map-location-mobile"
        >
          <LocateFixed size={16} aria-hidden="true" />
        </button>
        {mapLayerMenuOpen && <section ref={mapLayerMenuRef} className="bangkok-map__layers-menu" id="bangkok-map-layer-menu" aria-label="Map styles and layers">
          <header>
            <strong>Map appearance</strong>
            <button type="button" onClick={() => setMapLayerMenuOpen(false)} aria-label="Close map layers">×</button>
          </header>
          <span className="bangkok-map__layers-label">Map style</span>
          <div className="bangkok-map__style-options" role="group" aria-label="Map style">
            {availableMapThemeOptions.map(({ theme, label }) => <button
              type="button"
              key={theme}
              className={`bangkok-map__style-choice${activeMapTheme === theme ? ' is-active' : ''}`}
              aria-pressed={activeMapTheme === theme}
              onClick={() => chooseMapTheme(theme)}
            >{label}</button>)}
          </div>
          {mapProvider === 'mapbox' && <label className="bangkok-map__layer-switch">
            <span>
              <strong>3D buildings and terrain</strong>
              <small>Enable Mapbox 3D view</small>
            </span>
            <input
              type="checkbox"
              checked={map3dEnabled}
              onChange={(event) => setMap3dEnabled(event.target.checked)}
              aria-label="Enable 3D buildings and terrain"
              data-testid="toggle-map-3d"
            />
          </label>}
          <p className="bangkok-map__layers-note">
            {isBangkokGuideMap
              ? 'Bangkok BTS, MRT, airport rail, SRT, and BRT routes are shown on the map.'
              : 'Places automatically group into clusters while zoomed out. Click a cluster to zoom into its places.'}
          </p>
        </section>}
        {mapProvider === 'mapbox'
          ? <MapboxDashboardCanvas
            mapRef={mapRef}
            locale={locale}
            mapView={activeMapTheme === 'satellite' ? 'satellite' : 'street'}
            styleUrl={getMapStyleUrl(activeMapTheme)}
            rasterStyleUrl={getRasterFallbackStyleUrl(activeMapTheme)}
            theme={activeMapTheme}
            show3DBuildings={map3dEnabled}
            show3DTerrain={map3dEnabled}
            rasterOnly={!map3dEnabled}
            fallbackToStreetsOnError={isBangkokGuideMap}
            maxBounds={activeMapBounds}
            minZoom={activeMapMinZoom}
            visiblePlaces={visibleMapPlaces}
            pinnedMapLocations={visiblePinnedMapLocations}
            routeCoordinates={selectedRoute?.status === 'ready' ? selectedRoute.coordinates : undefined}
            trackingTrailCoordinates={trackingTrailCoordinates}
            trackingStartPoint={trackingStartPoint}
            trackingStartLabel={trackingStartLabel}
            routeColor={travelMode === 'transit' ? '#0891b2' : routeColors[travelMode]}
            travelMode={travelMode}
            location={location}
            livePosition={livePosition}
            liveHeading={liveHeading}
            trackingEnabled={trackingEnabled}
            locationAccuracy={locationAccuracy}
            originPlaceId={originPlaceId}
            originLabel={originLabel}
            clickedMapLocation={clickedMapLocation}
            selectedGeocodedLocation={selectedGeocodedLocation}
            destinationMarker={selectedDestination ? {
              id: selectedDestination.id,
              name: selectedDestination.name,
              position: selectedDestination.position,
              category: selectedDestination.category as MapCategory,
            } : null}
            manualPick={manualMode === 'map'}
            categoryColors={activeCategoryColors}
            categorySymbols={activeCategorySymbols}
            zoomSensitivity={isBangkokGuideMap ? 'reduced' : 'normal'}
            userLocationSymbol={userLocationSymbol}
            routeOriginSymbol={routeOriginSymbol}
            onViewportChange={ignoreMapViewportChange}
            onSelectPlace={selectMapPlace}
            onSelectPinnedLocation={selectPinnedMapLocation}
            onMapClick={(point, feature) => {
              if (manualMode === 'map') {
                pickMapOrigin(point);
                return;
              }
              const featureName = feature?.name ? normalizePlaceName(feature.name) : '';
              const matchingPlace = featureName
                ? allPlaces.find((place) => normalizePlaceName(place.name) === featureName)
                  ?? allPlaces.find((place) => {
                    const name = normalizePlaceName(place.name);
                    return name.length >= 5 && featureName.length >= 5 && (name.includes(featureName) || featureName.includes(name));
                  })
                : undefined;
              if (matchingPlace) selectMapPlace(matchingPlace);
              else exploreMapPoint(point, feature);
            }}
            onSetStartingPoint={(point, label) => setStartingPoint(point, label, 'Route start set from the selected map location.', 'map-selected')}
            onRequestDirections={startDirectionsToPoint}
            onEngineStatus={updateMapboxEngineStatus}
            onFeatureNotice={updateMapFeatureNotice}
          />
          : useGoogleMapFallback
          ? <GoogleMapsDashboardCanvas
            mapRef={mapRef}
            locale={locale}
            mapView={mapTheme === 'satellite' ? 'satellite' : 'street'}
            theme={mapTheme}
            maxBounds={activeMapBounds}
            minZoom={activeMapMinZoom}
            visiblePlaces={visibleMapPlaces}
            pinnedMapLocations={visiblePinnedMapLocations}
            routeCoordinates={selectedRoute?.status === 'ready' ? selectedRoute.coordinates : undefined}
            trackingTrailCoordinates={trackingTrailCoordinates}
            trackingStartPoint={trackingStartPoint}
            trackingStartLabel={trackingStartLabel}
            routeColor={travelMode === 'transit' ? '#0891b2' : routeColors[travelMode]}
            travelMode={travelMode}
            location={location}
            livePosition={livePosition}
            liveHeading={liveHeading}
            trackingEnabled={trackingEnabled}
            locationAccuracy={locationAccuracy}
            originPlaceId={originPlaceId}
            originLabel={originLabel}
            clickedMapLocation={clickedMapLocation}
            selectedGeocodedLocation={selectedGeocodedLocation}
            destinationMarker={selectedDestination ? {
              id: selectedDestination.id,
              name: selectedDestination.name,
              position: selectedDestination.position,
              category: selectedDestination.category as MapCategory,
            } : null}
            manualPick={manualMode === 'map'}
            categoryColors={activeCategoryColors}
            categorySymbols={activeCategorySymbols}
            userLocationSymbol={userLocationSymbol}
            routeOriginSymbol={routeOriginSymbol}
            onViewportChange={ignoreMapViewportChange}
            onSelectPlace={selectMapPlace}
            onSelectPinnedLocation={selectPinnedMapLocation}
            onMapClick={(point, feature) => {
              if (manualMode === 'map') {
                pickMapOrigin(point);
                return;
              }
              const featureName = feature?.name ? normalizePlaceName(feature.name) : '';
              const matchingPlace = featureName
                ? allPlaces.find((place) => normalizePlaceName(place.name) === featureName)
                  ?? allPlaces.find((place) => {
                    const name = normalizePlaceName(place.name);
                    return name.length >= 5 && featureName.length >= 5 && (name.includes(featureName) || featureName.includes(name));
                  })
                : undefined;
              if (matchingPlace) selectMapPlace(matchingPlace);
              else exploreMapPoint(point, feature);
            }}
            onSetStartingPoint={(point, label) => setStartingPoint(point, label, 'Route start set from the selected map location.', 'map-selected')}
            onRequestDirections={startDirectionsToPoint}
            onEngineStatus={updateMapEngineStatus}
            onFeatureNotice={updateMapFeatureNotice}
          />
          : <MapLibreDashboardCanvas
            mapRef={mapRef}
            locale={locale}
            mapView="street"
            theme={mapTheme}
            stationPlaces={visibleMapStations}
            maxBounds={activeMapBounds}
            minZoom={activeMapMinZoom}
            visiblePlaces={visibleMapPlaces.filter((place) => place.category !== 'Metro stations')}
            pinnedMapLocations={visiblePinnedMapLocations}
            routeCoordinates={selectedRoute?.status === 'ready' ? selectedRoute.coordinates : undefined}
            trackingTrailCoordinates={trackingTrailCoordinates}
            trackingStartPoint={trackingStartPoint}
            trackingStartLabel={trackingStartLabel}
            routeColor={travelMode === 'transit' ? '#0891b2' : routeColors[travelMode]}
            travelMode={travelMode}
            location={location}
            livePosition={livePosition}
            liveHeading={liveHeading}
            trackingEnabled={trackingEnabled}
            locationAccuracy={locationAccuracy}
            originPlaceId={originPlaceId}
            originLabel={originLabel}
            clickedMapLocation={clickedMapLocation}
            selectedGeocodedLocation={selectedGeocodedLocation}
            destinationMarker={selectedDestination ? {
              id: selectedDestination.id,
              name: selectedDestination.name,
              position: selectedDestination.position,
              category: selectedDestination.category as MapCategory,
            } : null}
            manualPick={manualMode === 'map'}
            categoryColors={activeCategoryColors}
            categorySymbols={activeCategorySymbols}
            userLocationSymbol={userLocationSymbol}
            routeOriginSymbol={routeOriginSymbol}
            onViewportChange={ignoreMapViewportChange}
            onSelectPlace={selectMapPlace}
            onSelectPinnedLocation={selectPinnedMapLocation}
            onMapClick={(point, feature) => {
              if (manualMode === 'map') {
                pickMapOrigin(point);
                return;
              }
              const featureName = feature?.name ? normalizePlaceName(feature.name) : '';
              const matchingPlace = featureName
                ? allPlaces.find((place) => normalizePlaceName(place.name) === featureName)
                  ?? allPlaces.find((place) => {
                    const name = normalizePlaceName(place.name);
                    return name.length >= 5 && featureName.length >= 5 && (name.includes(featureName) || featureName.includes(name));
                  })
                : undefined;
              if (matchingPlace) selectMapPlace(matchingPlace);
              else exploreMapPoint(point, feature);
            }}
            onSetStartingPoint={(point, label) => setStartingPoint(point, label, 'Route start set from the selected map location.', 'map-selected')}
            onRequestDirections={startDirectionsToPoint}
            onEngineStatus={updateMapLibreEngineStatus}
            onFeatureNotice={updateMapFeatureNotice}
          />}
        {manualMode === 'map' && <div className="bangkok-map__pick-banner" role="status">
          <span>Click a point inside Bangkok to set your route start.</span>
          <button type="button" onClick={() => setManualMode(null)}>Cancel</button>
        </div>}
        <button type="button" className="bangkok-map__fullscreen" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit fullscreen map' : 'View map fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'View fullscreen'} data-testid="button-map-fullscreen">
          {fullscreen ? <X size={17} /> : <Expand size={17} />}
        </button>
        </div>
      </div>

      {nearbyPanelOpen && nearbySearchIntent && <section className="bangkok-map__nearby" aria-labelledby="map-nearby-title" data-testid="section-map-nearby">
        <header>
          <div>
            <span className="bangkok-map__popup-category">Around your location</span>
            <h2 id="map-nearby-title">Nearby {nearbySearchIntent.label}</h2>
            <p>Places within 5 km, sorted by straight-line distance.</p>
          </div>
          <button type="button" className="bangkok-map__nearby-close" aria-label="Close nearby results" title="Close nearby results" onClick={clearNearbyPanel}><X size={18} /></button>
        </header>
        {(nearbySearchStatus === 'locating' || nearbySearchStatus === 'loading') && <p className="bangkok-map__nearby-state" role="status">
          {nearbySearchStatus === 'locating' ? 'Getting your device location…' : 'Searching nearby places…'}
        </p>}
        {nearbySearchStatus === 'error' && <p className="bangkok-map__nearby-state is-error" role="alert">{nearbySearchError}</p>}
        {nearbySearchStatus === 'empty' && <p className="bangkok-map__nearby-state" role="status">No mapped {nearbySearchIntent.label.toLocaleLowerCase()} found within 5 km.</p>}
        {nearbySearchStatus === 'ready' && <div className="bangkok-map__nearby-results">
          {nearbySearchResults.map(({ place, distance }) => <button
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
            <CategorySymbol category={place.category} className="bangkok-map__nearby-icon" symbols={activeCategorySymbols} colors={activeCategoryColors} />
            <span className="bangkok-map__nearby-copy">
              <strong>{place.name}</strong>
              <small>{place.address || place.propertyType || place.description || place.category}</small>
            </span>
            <span className="bangkok-map__nearby-distance">{distance < 1_000 ? `${Math.round(distance)} m` : `${(distance / 1_000).toFixed(1)} km`}</span>
          </button>)}
        </div>}
      </section>}

      {hotelState === 'loading' && <div className="bangkok-map__status" role="status">
        <span className="bangkok-map__status-text">Hotel, restaurant and metro pins are loading separately; the base map is ready.</span>
      </div>}
      {(hotelState === 'error' || hotelState === 'stale') && hotelError && <div className={`bangkok-map__status${hotelState === 'error' ? ' bangkok-map__status--error' : ''}`} role={hotelState === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text"><AlertCircle size={15} />{hotelError}</span>
      </div>}
      {!isBangkokGuideMap && hotelState === 'ready' && hotels.length === 0 && <div className="bangkok-map__status" role="status">OpenStreetMap returned no English-named hotel pins inside Bangkok. Existing map and guide places are still available.</div>}
      {mapFeatureNotice && <div className="bangkok-map__status bangkok-map__status--feature" role="status"><span className="bangkok-map__status-text">{mapFeatureNotice}</span></div>}
      {locationStatus && <div className={`bangkok-map__status bangkok-map__status--${locationStatus.kind}`} role={locationStatus.kind === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text">{locationStatus.kind === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}{locationStatus.message}</span>
        {locationStatus.kind === 'error' && <button type="button" className="bangkok-map__status-dismiss" aria-label="Dismiss message" onClick={() => setLocationStatus(null)}><X size={14} /></button>}
      </div>}

      <div className="bangkok-map__route" id="bangkok-map-route-planner">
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
        {location && <div className="bangkok-map__origin-summary" title={originLabel}>
          <span>Starting point</span><strong>{originLabel}</strong>
        </div>}
        <RouteComparisonPanel
          routes={routeResults}
          selectedMode={travelMode}
          onSelectMode={selectTravelMode}
          onSelectAlternative={selectRouteAlternative}
          scheduleMode={transitTimeMode}
          scheduleTime={transitTimeValue}
          onScheduleModeChange={setTransitTimeMode}
          onScheduleTimeChange={setTransitTimeValue}
        />
        {travelMode !== 'transit' && routeHref && <a className="bangkok-map__button bangkok-map__button--primary" href={routeHref} target="_blank" rel="noopener noreferrer" data-testid="link-open-directions">Open directions in Google Maps</a>}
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
      </div>
    </section>
  );
}
