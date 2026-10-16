import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { divIcon, latLng, type Map as LeafletMap } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { AlertCircle, Check, Expand, LocateFixed, MapPin, Navigation, Search, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './BangkokInteractiveMap.css';
import { bangkokMapPlaces, mapCategories, type BangkokMapPlace, type MapCategory } from '../data/bangkok-map';
import type { GuideCategory } from '../data/guide';
import { fetchBangkokHotels, OverpassHotelsError } from '../lib/overpass-hotels';

type Props = { onOpenGuideCategory(category: GuideCategory): void };
type TravelMode = 'driving' | 'walking' | 'cycling' | 'transit';
type LocationStatus = { kind: 'success' | 'error'; message: string } | null;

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

export default function BangkokInteractiveMap({ onOpenGuideCategory }: Props) {
  const [hotels, setHotels] = useState<BangkokMapPlace[]>([]);
  const [hotelState, setHotelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [hotelError, setHotelError] = useState('');
  const [hotelAttempt, setHotelAttempt] = useState(0);
  const [enabledCategories, setEnabledCategories] = useState<MapCategory[]>(mapCategories.filter((category) => category !== 'Hotels'));
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [location, setLocation] = useState<[number, number] | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>(null);
  const [destinationId, setDestinationId] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('walking');
  const [fullscreen, setFullscreen] = useState(false);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setHotelState('loading');
    setHotelError('');
    fetchBangkokHotels({ force: hotelAttempt > 0, signal: controller.signal })
      .then((places) => {
        if (!active) return;
        setHotels(places);
        setHotelState('ready');
        setEnabledCategories((current) => current.includes('Hotels') || places.length === 0 ? current : [...current, 'Hotels']);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        setHotelState('error');
        setHotelError(error instanceof OverpassHotelsError
          ? error.message
          : 'Hotel locations could not be loaded from OpenStreetMap. Please try again.');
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
    () => mapCategories.filter((category) => allPlaces.some((place) => place.category === category)),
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
  const selectedDestination = allPlaces.find((place) => place.id === destinationId);

  const setDestination = (place: BangkokMapPlace) => {
    setDestinationId(place.id);
    setEnabledCategories((current) => current.includes(place.category) ? current : [...current, place.category]);
  };

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus({ kind: 'error', message: 'Location sharing is not available in this browser. You can still browse the map.' });
      return;
    }
    setLocationLoading(true);
    setLocationStatus(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        setLocation(point);
        setLocationLoading(false);
        setLocationStatus({ kind: 'success', message: 'Your location is ready. Choose any map place as your destination.' });
        mapRef.current?.flyTo(point, 13, { duration: 0.7 });
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. You can allow it in browser settings or continue browsing without it.'
          : error.code === error.TIMEOUT
            ? 'Your location took too long to load. Please try again when you have a clearer signal.'
            : 'Your location could not be determined. Check browser permissions and try again.';
        setLocationLoading(false);
        setLocationStatus({ kind: 'error', message });
      },
      { enableHighAccuracy: false, maximumAge: 120_000, timeout: 12_000 },
    );
  };

  const toggleCategory = (category: MapCategory) => {
    setEnabledCategories((current) => current.includes(category)
      ? current.filter((item) => item !== category)
      : [...current, category]);
  };

  const chooseSearchResult = (place: BangkokMapPlace) => {
    setSearch(place.name);
    setSearchOpen(false);
    setEnabledCategories((current) => current.includes(place.category) ? current : [...current, place.category]);
    flyToPlace(mapRef.current, place);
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
    <section className="bangkok-map" aria-label="Bangkok interactive map">
      <div className="bangkok-map__toolbar">
        <div className="bangkok-map__toolbar-search-wrap">
          <label className="bangkok-map__search" htmlFor="bangkok-map-search">
            <Search size={15} aria-hidden="true" />
            <input
              id="bangkok-map-search"
              type="search"
              autoComplete="off"
              value={search}
              placeholder="Find a place on the map"
              aria-label="Search map places"
              aria-expanded={searchOpen && matchingPlaces.length > 0}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
              onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }}
              data-testid="input-map-search"
            />
            {search && <button type="button" className="bangkok-map__search-clear" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSearch(''); setSearchOpen(false); }}><X size={14} /></button>}
          </label>
          {searchOpen && matchingPlaces.length > 0 && (
            <div className="bangkok-map__suggestions" role="listbox" aria-label="Map search results">
              {matchingPlaces.map((place) => <button key={place.id} type="button" role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseSearchResult(place)}>
                <strong>{place.name}</strong><small>{place.category}</small>
              </button>)}
            </div>
          )}
        </div>
        <div className="bangkok-map__tools">
          <button className="bangkok-map__button" type="button" onClick={requestLocation} disabled={locationLoading} data-testid="button-map-location">
            <LocateFixed size={14} />{locationLoading ? 'Finding location…' : location ? 'Refresh location' : 'Use my location'}
          </button>
        </div>
      </div>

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
        {hotelState === 'loading' && <div className="bangkok-map__skeleton" aria-label="Loading Bangkok map hotel locations" />}
        <MapContainer
          center={[13.7563, 100.5018]}
          zoom={10}
          scrollWheelZoom
          zoomControl
        >
          <MapReference mapRef={mapRef} />
          <MapResizeObserver />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {visiblePlaces.map((place) => <Marker key={place.id} position={place.position} icon={icons[place.category]}>
            <Popup>
              <div className="bangkok-map__popup">
                <span className="bangkok-map__popup-category">{place.category}</span>
                <strong>{place.name}</strong>
                {place.description && <p>{place.description}</p>}
                <div className="bangkok-map__popup-facts">
                  <span>{place.coordinatesSource === 'osm' ? 'OSM coordinates' : 'Approximate guide coordinates'}: {place.position[0].toFixed(5)}, {place.position[1].toFixed(5)}</span>
                  {place.address && <span>Address: {place.address}</span>}
                  {place.stars && <span>OSM stars: {place.stars}</span>}
                  {place.website && <span>Website: {safeWebsiteUrl(place.website)
                    ? <a href={safeWebsiteUrl(place.website)} target="_blank" rel="noopener noreferrer">{place.website}</a>
                    : place.website}</span>}
                </div>
                <div className="bangkok-map__popup-actions">
                  <button type="button" onClick={() => setDestination(place)}>{destinationId === place.id ? 'Destination selected' : 'Set as destination'}</button>
                  {place.guideCategory && <button type="button" onClick={() => onOpenGuideCategory(place.guideCategory!)}>Open guide</button>}
                </div>
              </div>
            </Popup>
          </Marker>)}
          {location && <Marker position={location} icon={userIcon}><Popup><div className="bangkok-map__popup"><span className="bangkok-map__popup-category">Your location</span><strong>Current location</strong><p>Shared from this browser for this visit.</p><span>{location[0].toFixed(5)}, {location[1].toFixed(5)}</span></div></Popup></Marker>}
        </MapContainer>
        <button type="button" className="bangkok-map__fullscreen" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit fullscreen map' : 'View map fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'View fullscreen'} data-testid="button-map-fullscreen">
          {fullscreen ? <X size={17} /> : <Expand size={17} />}
        </button>
      </div>

      <div className="bangkok-map__legend" aria-label="Map marker legend">
        <span className="bangkok-map__legend-title">Map key</span>
        {availableCategories.map((category) => <span key={category} className="bangkok-map__legend-item" style={{ '--category-color': categoryColors[category] } as CSSProperties}><span className="bangkok-map__legend-dot" aria-hidden="true" />{category}</span>)}
        {location && <span className="bangkok-map__legend-item"><span className="bangkok-map__legend-dot" style={{ '--category-color': '#397cb2' } as CSSProperties} aria-hidden="true" />Your location</span>}
      </div>

      {hotelState === 'error' && <div className="bangkok-map__status bangkok-map__status--error" role="alert">
        <span className="bangkok-map__status-text"><AlertCircle size={15} />{hotelError}</span>
        <button className="bangkok-map__button" type="button" onClick={() => setHotelAttempt((attempt) => attempt + 1)} data-testid="button-retry-hotels">Retry hotel locations</button>
      </div>}
      {hotelState === 'ready' && hotels.length === 0 && <div className="bangkok-map__status" role="status">No named hotel locations were returned by OpenStreetMap for this area. Hotel pins are not estimated.</div>}
      {locationStatus && <div className={`bangkok-map__status bangkok-map__status--${locationStatus.kind}`} role={locationStatus.kind === 'error' ? 'alert' : 'status'}>
        <span className="bangkok-map__status-text">{locationStatus.kind === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}{locationStatus.message}</span>
        {locationStatus.kind === 'error' && <button type="button" className="bangkok-map__status-dismiss" aria-label="Dismiss message" onClick={() => setLocationStatus(null)}><X size={14} /></button>}
      </div>}

      <div className="bangkok-map__route">
        <div className="bangkok-map__route-title"><Navigation size={16} /><span>Plan a route</span></div>
        <div className="bangkok-map__route-fields">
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
        {!location ? (
          <button className="bangkok-map__button bangkok-map__button--primary" type="button" onClick={requestLocation} disabled={locationLoading} data-testid="button-route-location">
            <MapPin size={14} />{locationLoading ? 'Finding location…' : 'Share location to route'}
          </button>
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
