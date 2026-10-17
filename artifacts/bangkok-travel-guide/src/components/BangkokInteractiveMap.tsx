import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { divIcon, latLng, type LeafletMouseEvent, type Map as LeafletMap } from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { AlertCircle, Check, Expand, LocateFixed, Navigation, Search, Volume2, VolumeX, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './BangkokInteractiveMap.css';
import { LocalizedBasemapLayer } from './EnglishBasemapLayer';
import { BANGKOK_CITY_BOUNDS, bangkokMapPlaces, isPointInBangkok, mapCategories, type BangkokMapPlace, type MapCategory } from '../data/bangkok-map';
import { guideEntries, type GuideCategory } from '../data/guide';
import { fetchBangkokHotels, getCachedBangkokHotels, OverpassHotelsError } from '../lib/overpass-hotels';
import { searchBangkokLocations, type GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { useLanguage } from '../i18n/LanguageProvider';
import { useListReviewSummaries, getListReviewSummariesQueryKey } from '@workspace/api-client-react';
import { fetchBangkokRoute, formatRouteDistance, formatRouteDuration, type BangkokRoute, type RouteMode } from '../lib/bangkok-routing';
import RouteComparisonPanel from './RouteComparisonPanel';

type Props = { onOpenGuideCategory(category: GuideCategory): void; enableAddressSearch?: boolean };
type TravelMode = RouteMode | 'transit';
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
  loading: boolean;
};

const categoryColors: Record<MapCategory, string> = {
  Attractions: '#b96d4d',
  Hotels: '#617b70',
  Shopping: '#b08a44',
  Restaurants: '#c86e52',
  Parks: '#64826c',
  Temples: '#8c7258',
};

function pinFor(category: MapCategory, user = false) {
  return divIcon({
    className: `bangkok-map__pin${user ? ' bangkok-map__pin--user' : ''}`,
    html: `<span style="--pin-color:${categoryColors[category]}"></span>`,
    iconSize: [19, 19],
    iconAnchor: [9, 9],
    popupAnchor: [0, -8],
  });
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

export default function BangkokInteractiveMap({ onOpenGuideCategory, enableAddressSearch = false }: Props) {
  const { locale } = useLanguage();
  const [hotelCache] = useState(() => getCachedBangkokHotels());
  const [hotels, setHotels] = useState<BangkokMapPlace[]>(() => hotelCache?.places ?? []);
  const [hotelState, setHotelState] = useState<'loading' | 'ready' | 'stale' | 'error'>('loading');
  const [hotelError, setHotelError] = useState('');
  const [hotelAttempt, setHotelAttempt] = useState(0);
  const knownHotelsRef = useRef<BangkokMapPlace[]>(hotelCache?.places ?? []);
  const [enabledCategories, setEnabledCategories] = useState<MapCategory[]>(() => mapCategories.filter(
    (category) => category !== 'Hotels' || (hotelCache?.places.length ?? 0) > 0,
  ));
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [geocodedResults, setGeocodedResults] = useState<GeocodedBangkokLocation[]>([]);
  const [geocodeStatus, setGeocodeStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [selectedGeocodedLocation, setSelectedGeocodedLocation] = useState<GeocodedBangkokLocation | null>(null);
  const [searchRequestVersion, setSearchRequestVersion] = useState(0);
  const submitSearchImmediately = useRef(false);
  const [location, setLocation] = useState<[number, number] | null>(null);
  const [originLabel, setOriginLabel] = useState('');
  const [originPlaceId, setOriginPlaceId] = useState('');
  const [manualMode, setManualMode] = useState<ManualMode>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const trackingWatchIdRef = useRef<number | null>(null);
  const [routeResults, setRouteResults] = useState<RouteView[]>([
    { mode: 'walking', status: 'idle' },
    { mode: 'driving', status: 'idle' },
    { mode: 'cycling', status: 'idle' },
    { mode: 'transit', status: 'unavailable' },
  ]);
  const [selectedMapPlace, setSelectedMapPlace] = useState<BangkokMapPlace | null>(null);
  const [clickedMapLocation, setClickedMapLocation] = useState<ClickedMapLocation | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const reviewSummaries = useListReviewSummaries({
    query: { queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const [englishBasemapReady, setEnglishBasemapReady] = useState(false);
  const handleBasemapReady = useCallback(() => setEnglishBasemapReady(true), []);
  useEffect(() => setEnglishBasemapReady(false), [locale]);
  const [destinationId, setDestinationId] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('walking');
  const [fullscreen, setFullscreen] = useState(false);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setHotelState('loading');
    setHotelError('');
    fetchBangkokHotels({ force: hotelAttempt > 0, signal: controller.signal })
      .then((places) => {
        if (!active) return;
        knownHotelsRef.current = places;
        setHotels(places);
        setHotelState('ready');
        setHotelError('');
        setEnabledCategories((current) => current.includes('Hotels') || places.length === 0 ? current : [...current, 'Hotels']);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        const cached = knownHotelsRef.current;
        if (cached.length > 0) {
          setHotels(cached);
          setHotelState('stale');
          setHotelError('OpenStreetMap could not refresh hotel pins. Showing saved hotel locations instead.');
          setEnabledCategories((current) => current.includes('Hotels') ? current : [...current, 'Hotels']);
          return;
        }
        setHotelState('error');
        const message = error instanceof OverpassHotelsError
          ? error.message
          : 'Hotel locations could not be loaded from OpenStreetMap. The map is still available; please retry.';
        setHotelError(message.startsWith('Hotel locations from OpenStreetMap took too long') ? '' : message);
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

  const allPlaces = useMemo(() => [...bangkokMapPlaces, ...hotels], [hotels]);
  const availableCategories = useMemo(
    () => mapCategories.filter((category) => category === 'Hotels' || allPlaces.some((place) => place.category === category)),
    [allPlaces],
  );
  const visiblePlaces = useMemo(
    () => allPlaces.filter((place) => enabledCategories.includes(place.category)),
    [allPlaces, enabledCategories],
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
      searchBangkokLocations(query, controller.signal, locale)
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
  const selectedDestination = allPlaces.find((place) => place.id === destinationId);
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
      if (!controller.signal.aborted) setRouteResults([...results, { mode: 'transit', status: 'unavailable' }]);
    });

    return () => controller.abort();
  }, [location?.[0], location?.[1], selectedDestination?.id, selectedDestination?.position[0], selectedDestination?.position[1]]);

  const exploreMapPoint = useCallback((point: [number, number]) => {
    if (!isPointInBangkok(point)) return;
    setSelectedMapPlace(null);
    setSearchOpen(false);
    const id = `map-${point[0].toFixed(5)}-${point[1].toFixed(5)}`;
    setClickedMapLocation({ id, position: point, name: 'Looking up this Bangkok location…', loading: true });
    const query = new URLSearchParams({
      format: 'jsonv2',
      lat: String(point[0]),
      lon: String(point[1]),
      zoom: '18',
      addressdetails: '1',
      'accept-language': 'en',
    });
    fetch(`https://nominatim.openstreetmap.org/reverse?${query}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('Location lookup failed.');
        return response.json() as Promise<{ name?: string; display_name?: string; address?: Record<string, string> }>;
      })
      .then((result) => {
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: result.name || result.display_name?.split(',')[0] || 'Bangkok map location',
          address: result.display_name,
          loading: false,
        } : current);
      })
      .catch(() => {
        setClickedMapLocation((current) => current?.id === id ? {
          ...current,
          name: 'Bangkok map location',
          address: 'Place name unavailable; showing the selected coordinates.',
          loading: false,
        } : current);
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
    setLocation(point);
    setOriginLabel(label);
    setOriginPlaceId(placeId);
    setManualMode(null);
    setLocationStatus({ kind: 'success', message });
    if (isPointInBangkok(point)) mapRef.current?.flyTo(point, 14, { duration: 0.7 });
  }, []);

  const pickMapOrigin = useCallback((point: [number, number]) => {
    if (!isPointInBangkok(point)) {
      setLocationStatus({ kind: 'error', message: 'Choose a starting point inside Bangkok.' });
      return;
    }
    setStartingPoint(point, 'Map-selected starting point', 'Your route start was set from the map.', 'map-selected');
  }, [setStartingPoint]);

  const setDestination = (place: BangkokMapPlace) => {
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
        setLocationLoading(false);
        setManualMode(null);
        setLocation(point);
        setOriginLabel('Current location');
        setOriginPlaceId('current');
        if (isPointInBangkok(point)) {
          setLocationStatus({ kind: 'success', message: 'Your location is ready. Choose any Bangkok place as your destination.' });
          mapRef.current?.flyTo(point, 14, { duration: 0.7 });
        } else {
          setLocationStatus({ kind: 'success', message: 'Your location is outside Bangkok. It can still be used as a route start; the map stays focused on Bangkok.' });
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
      { enableHighAccuracy: false, maximumAge: 120_000, timeout: 12_000 },
    );
  };

  const startLiveTracking = () => {
    if (!navigator.geolocation) {
      setLocationStatus({ kind: 'error', message: 'Live location is not supported in this browser.' });
      return;
    }
    if (trackingWatchIdRef.current !== null) navigator.geolocation.clearWatch(trackingWatchIdRef.current);
    setTrackingEnabled(true);
    setOriginPlaceId('current');
    setOriginLabel('Live location');
    setLocationStatus({ kind: 'success', message: 'Waiting for a location fix. Your live location stays in this browser session.' });
    trackingWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        setLocation((current) => {
          if (!current) return point;
          const radians = Math.PI / 180;
          const dLat = (point[0] - current[0]) * radians;
          const dLng = (point[1] - current[1]) * radians;
          const a = Math.sin(dLat / 2) ** 2
            + Math.cos(current[0] * radians) * Math.cos(point[0] * radians) * Math.sin(dLng / 2) ** 2;
          return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) < 60 ? current : point;
        });
        setLocationStatus({ kind: 'success', message: 'Live location is on. Location is used only for this visit and is not saved.' });
        if (isPointInBangkok(point)) mapRef.current?.panTo(point, { animate: true, duration: 0.35 });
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
      { enableHighAccuracy: false, maximumAge: 5_000, timeout: 20_000 },
    );
  };

  const stopLiveTracking = () => {
    if (trackingWatchIdRef.current !== null) navigator.geolocation?.clearWatch(trackingWatchIdRef.current);
    trackingWatchIdRef.current = null;
    setTrackingEnabled(false);
    setOriginLabel((current) => current === 'Live location' ? 'Current location' : current);
    setLocationStatus({ kind: 'success', message: 'Live tracking stopped.' });
  };

  const chooseOrigin = (value: string) => {
    if (value === 'current') {
      requestLocation();
      return;
    }
    if (value === 'map-selected') return;
    if (!value) {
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
    setSearch(place.name);
    setSearchOpen(false);
    setEnabledCategories((current) => current.includes(place.category) ? current : [...current, place.category]);
    flyToPlace(mapRef.current, place);
  };

  const chooseGeocodedResult = (result: GeocodedBangkokLocation) => {
    setSelectedGeocodedLocation(result);
    setSearchOpen(false);
    const map = mapRef.current;
    map?.flyTo(latLng(result.position), Math.min(18, Math.max(map.getZoom(), 17)), { duration: 0.75 });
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
              aria-label={enableAddressSearch ? 'Search Bangkok locations and addresses' : 'Search Bangkok places'}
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
              {enableAddressSearch && geocodeStatus === 'loading' && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-loading">Searching Bangkok locations…</div>}
              {enableAddressSearch && geocodeStatus === 'error' && geocodedResults.length === 0 && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-error">Location search is unavailable. Try again shortly.</div>}
              {enableAddressSearch && geocodeStatus === 'ready' && geocodedResults.length === 0 && matchingPlaces.length === 0 && <div className="bangkok-map__search-message" role="option" aria-disabled="true" aria-selected="false" data-testid="status-map-search-empty">No matching Bangkok location found. Try a street, landmark or address.</div>}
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
              <span className="bangkok-map__filter-mark" aria-hidden="true" />{category}
            </button>;
          })}
        </div>}
      </section>}

      <div className="bangkok-map__canvas" ref={mapWrapRef}>
        <MapContainer
          center={[13.7563, 100.5018]}
          zoom={11}
          minZoom={11}
          maxBounds={BANGKOK_CITY_BOUNDS}
          maxBoundsViscosity={1}
          scrollWheelZoom
          zoomControl
        >
          <MapReference mapRef={mapRef} />
          <MapResizeObserver />
          <MapClickHandler active={manualMode === 'map'} onPick={pickMapOrigin} onExplore={exploreMapPoint} />
          <LocalizedBasemapLayer locale={locale} onReady={handleBasemapReady} />
          {!englishBasemapReady && <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />}
          {visiblePlaces.map((place) => <Marker key={place.id} position={place.position} icon={icons[place.category]}>
            <Tooltip direction="top" offset={[0, -8]}>{place.name}</Tooltip>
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
                  {place.stars && <span>OSM hotel rating: {place.stars}</span>}
                  {place.openingHours && <span>Opening hours: {place.openingHours}</span>}
                  {place.cuisine && <span>Cuisine: {place.cuisine}</span>}
                  {place.operator && <span>Operator: {place.operator}</span>}
                  {place.phone && <span>Phone: {place.phone}</span>}
                  {place.website && <span>Website: {safeWebsiteUrl(place.website)
                    ? <a href={safeWebsiteUrl(place.website)} target="_blank" rel="noopener noreferrer">{place.website}</a>
                    : place.website}</span>}
                </div>
                {(() => {
                  const guideId = place.id.startsWith('guide-') ? place.id.slice('guide-'.length) : place.id;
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
            <span />
          </Marker>)}
          {selectedRoute?.status === 'ready' && selectedRoute.coordinates && travelMode !== 'transit' && <Polyline
            positions={selectedRoute.coordinates}
            pathOptions={{ color: travelMode === 'driving' ? '#3c7890' : travelMode === 'cycling' ? '#63845e' : '#c96e4b', weight: 5, opacity: 0.85, lineCap: 'round' }}
          />}
          {clickedMapLocation && <Marker key={clickedMapLocation.id} position={clickedMapLocation.position} icon={searchResultIcon}>
            <Tooltip direction="top" offset={[0, -10]} permanent>{clickedMapLocation.name}</Tooltip>
            <Popup>
              <div className="bangkok-map__popup">
                <span className="bangkok-map__popup-category">OpenStreetMap location</span>
                <strong>{clickedMapLocation.name}</strong>
                {clickedMapLocation.loading ? <p>Looking up place details…</p> : <p>{clickedMapLocation.address || 'Place details are unavailable.'}</p>}
                <span>{clickedMapLocation.position[0].toFixed(5)}, {clickedMapLocation.position[1].toFixed(5)}</span>
                <div className="bangkok-map__popup-actions">
                  <button type="button" onClick={() => { setStartingPoint(clickedMapLocation.position, clickedMapLocation.name, 'Route start set from the selected map location.', 'map-selected'); }}>Use as starting point</button>
                </div>
              </div>
            </Popup>
          </Marker>}
          {location && trackingEnabled && <CircleMarker center={location} radius={18} pathOptions={{ color: '#397cb2', weight: 2, fillColor: '#397cb2', fillOpacity: 0.15 }} />}
          {location && <Marker position={location} icon={userIcon}><Tooltip direction="top" offset={[0, -8]}>{originLabel}</Tooltip><Popup><div className="bangkok-map__popup"><span className="bangkok-map__popup-category">{trackingEnabled ? 'Live location' : originLabel === 'Current location' ? 'Your location' : 'Route start'}</span><strong>{originLabel}</strong>{(originLabel === 'Current location' || trackingEnabled) && <p>Shared from this browser for this visit.</p>}<span>{location[0].toFixed(5)}, {location[1].toFixed(5)}</span></div></Popup></Marker>}
          {selectedGeocodedLocation && <Marker key={selectedGeocodedLocation.id} position={selectedGeocodedLocation.position} icon={searchResultIcon}>
            <Tooltip direction="top" offset={[0, -10]} permanent>{selectedGeocodedLocation.name}</Tooltip>
            <Popup>
              <div className="bangkok-map__popup">
                <span className="bangkok-map__popup-category">OpenStreetMap location</span>
                <strong>{selectedGeocodedLocation.name}</strong>
                <p>{selectedGeocodedLocation.address}</p>
                <div className="bangkok-map__popup-facts">
                  <span>OSM coordinates: {selectedGeocodedLocation.position[0].toFixed(6)}, {selectedGeocodedLocation.position[1].toFixed(6)}</span>
                  <span>Place type: {selectedGeocodedLocation.category}</span>
                </div>
              </div>
            </Popup>
          </Marker>}
          {location && <Marker position={location} icon={userIcon}><Tooltip direction="top" offset={[0, -8]}>{originLabel}</Tooltip><Popup><div className="bangkok-map__popup"><span className="bangkok-map__popup-category">{originLabel === 'Current location' ? 'Your location' : 'Route start'}</span><strong>{originLabel}</strong>{originLabel === 'Current location' && <p>Shared from this browser for this visit.</p>}<span>{location[0].toFixed(5)}, {location[1].toFixed(5)}</span></div></Popup></Marker>}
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
        {availableCategories.map((category) => <span key={category} className="bangkok-map__legend-item" style={{ '--category-color': categoryColors[category] } as CSSProperties}><span className="bangkok-map__legend-dot" aria-hidden="true" />{category}</span>)}
        {location && <span className="bangkok-map__legend-item"><span className="bangkok-map__legend-dot" style={{ '--category-color': '#397cb2' } as CSSProperties} aria-hidden="true" />{originLabel === 'Current location' ? 'Your location' : 'Route start'}</span>}
      </div>

      {hotelState === 'loading' && <div className="bangkok-map__status" role="status">
        <span className="bangkok-map__status-text">Hotel pins are loading separately; you can use the map now.</span>
      </div>}
      {(hotelState === 'error' || hotelState === 'stale') && hotelError && <div className={`bangkok-map__status${hotelState === 'error' ? ' bangkok-map__status--error' : ''}`} role={hotelState === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text"><AlertCircle size={15} />{hotelError}</span>
      </div>}
      {hotelState === 'ready' && hotels.length === 0 && <div className="bangkok-map__status" role="status">No English-named hotel locations were returned by OpenStreetMap inside Bangkok. Hotel pins are not estimated or translated.</div>}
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
              {allPlaces.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
            </select>
          </label>
          <label>Destination
            <select value={destinationId} onChange={(event) => setDestinationId(event.target.value)} data-testid="select-map-destination">
              <option value="">Choose any map place</option>
              {allPlaces.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
            </select>
          </label>
          <label>Travel by
            <select value={travelMode} onChange={(event) => setTravelMode(event.target.value as TravelMode)} data-testid="select-map-travel-mode">
              <option value="walking">Walking</option>
              <option value="driving">Driving</option>
              <option value="cycling">Cycling</option>
              <option value="transit">Public transit</option>
            </select>
          </label>
        </div>
        <div className="bangkok-map__origin-tools" role="group" aria-label="Choose a route starting point">
          <button className="bangkok-map__button" type="button" aria-pressed={manualMode === 'map'} onClick={openMapPicker} disabled={locationLoading}>Choose on map</button>
        </div>
        {location && <div className="bangkok-map__origin-summary" title={originLabel}>
          <span>Starting point</span><strong>{originLabel}</strong>
        </div>}
        {!location ? (
          <span className="bangkok-map__route-help">Choose your current location, a Bangkok place, or a point on the map.</span>
        ) : routeHref ? (
          <a className="bangkok-map__button bangkok-map__button--primary" href={routeHref} target="_blank" rel="noopener noreferrer" data-testid="link-open-directions">Open directions in OpenStreetMap</a>
        ) : <span className="bangkok-map__button" aria-disabled="true">{travelMode === 'transit' ? 'Transit route unavailable' : 'Choose a destination'}</span>}
        <p className="bangkok-map__note">
          {travelMode === 'transit'
            ? 'OpenStreetMap directions here support walking, driving and cycling, not public transit routing. Choose another mode for an available route.'
            : 'Directions open in OpenStreetMap using its selected routing engine. Your browser location is requested only when you choose to share it.'}
        </p>
      </div>
    </section>
  );
}
