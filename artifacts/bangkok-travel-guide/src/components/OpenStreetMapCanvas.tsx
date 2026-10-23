import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { AppLocale } from '../i18n/LanguageProvider';
import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';
import type { GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { createDashboardMapController, type DashboardMapController, type MapBounds, type MapPoint } from '../lib/dashboard-map-controller';
import MapboxBasemapLayer from './MapboxBasemapLayer';
import 'leaflet/dist/leaflet.css';

type MapView = 'street' | 'satellite';
type ClickedLocation = {
  position: MapPoint;
  name: string;
  address?: string;
  imageUrl?: string;
  loading: boolean;
};

export type MapCanvasProps = {
  mapRef: MutableRefObject<DashboardMapController | null>;
  locale: AppLocale;
  mapView: MapView;
  styleUrl?: string;
  rasterStyleUrl?: string;
  rasterOnly?: boolean;
  maxBounds: MapBounds;
  minZoom: number;
  visiblePlaces: BangkokMapPlace[];
  routeCoordinates?: MapPoint[];
  routeColor: string;
  travelMode: 'walking' | 'driving' | 'cycling' | 'transit';
  location: MapPoint | null;
  livePosition: MapPoint | null;
  trackingEnabled: boolean;
  locationAccuracy: number | null;
  originPlaceId: string;
  originLabel: string;
  clickedMapLocation: ClickedLocation | null;
  selectedGeocodedLocation: GeocodedBangkokLocation | null;
  manualPick: boolean;
  categoryColors: Record<MapCategory, string>;
  categorySymbols: Record<MapCategory, string>;
  userLocationSymbol: string;
  routeOriginSymbol: string;
  onViewportChange(bounds: { south: number; north: number; west: number; east: number }): void;
  onSelectPlace(place: BangkokMapPlace): void;
  onMapClick(point: MapPoint): void;
  onSetStartingPoint(point: MapPoint, label: string): void;
};

function safeImageUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function makePinIcon(color: string, symbol?: string, variant?: 'user' | 'search' | 'selected' | 'origin'): L.DivIcon {
  const innerSvg = symbol
    ?.replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '')
    .replaceAll('currentColor', '#fff');
  const graphic = innerSvg
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${innerSvg}</svg>`
    : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#fff"/></svg>';
  return L.divIcon({
    className: `bangkok-map__pin${variant ? ` bangkok-map__pin--${variant}` : ''}`,
    html: `<span style="--pin-color:${color}">${graphic}</span>`,
    iconSize: variant === 'selected' ? [46, 46] : variant === 'origin' ? [44, 48] : [32, 32],
    iconAnchor: variant === 'selected' ? [23, 23] : variant === 'origin' ? [22, 46] : [16, 16],
  });
}

function MapControls({
  mapRef,
  propsRef,
  maxBounds,
  minZoom,
}: {
  mapRef: MapCanvasProps['mapRef'];
  propsRef: MutableRefObject<MapCanvasProps>;
  maxBounds: MapBounds;
  minZoom: number;
}) {
  const map = useMap();
  const eventHandlers = useMemo(() => ({
    click: (event: L.LeafletMouseEvent) => propsRef.current.onMapClick([event.latlng.lat, event.latlng.lng]),
    moveend: () => {
      const bounds = map.getBounds();
      propsRef.current.onViewportChange({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
    },
    zoomend: () => {
      const bounds = map.getBounds();
      propsRef.current.onViewportChange({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
    },
  }), [map, propsRef]);

  useMapEvents(eventHandlers);

  useEffect(() => {
    mapRef.current = createDashboardMapController(map);
    const bounds = map.getBounds();
    propsRef.current.onViewportChange({
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
    });
    return () => {
      mapRef.current = null;
    };
  }, [map, mapRef, propsRef]);

  useEffect(() => {
    const container = map.getContainer();
    let animationFrame = 0;
    const synchronizeSize = () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        if (!container.isConnected || container.clientWidth === 0 || container.clientHeight === 0) return;
        map.invalidateSize({ pan: false, debounceMoveend: true });
      });
    };

    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(synchronizeSize);
    resizeObserver?.observe(container);
    window.addEventListener('resize', synchronizeSize);
    synchronizeSize();

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', synchronizeSize);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, [map]);

  useEffect(() => {
    map.setMaxBounds(maxBounds);
    map.setMinZoom(minZoom);
  }, [map, maxBounds, minZoom]);

  return null;
}

function PlacePopup({ place }: { place: BangkokMapPlace }) {
  const image = safeImageUrl(place.imageUrl);
  return <div className="bangkok-map__popup">
    {image && <img className="bangkok-map__popup-image" src={image} alt={place.imageAlt || place.name} loading="lazy" />}
    <span className="bangkok-map__popup-category">{place.category}</span>
    <strong>{place.name}</strong>
    {place.description && <p>{place.description}</p>}
    <div className="bangkok-map__popup-facts">
      {place.address && <span>{place.address}</span>}
      {place.stars && <span className="bangkok-map__popup-rating">{place.stars} stars</span>}
      {place.openingHours && <span>{place.openingHours}</span>}
    </div>
    {place.imageCredit && <small className="bangkok-map__photo-credit">
      Photo: {place.imageCredit}
      {place.imageLicense && place.imageLicenseUrl && <> · <a href={place.imageLicenseUrl} target="_blank" rel="noopener noreferrer">{place.imageLicense}</a></>}
      {place.imageSource && <> · <a href={place.imageSource} target="_blank" rel="noopener noreferrer">Source</a></>}
    </small>}
  </div>;
}

function LocationPopup({
  category,
  name,
  address,
  imageUrl,
  imageCredit,
  imageSource,
  imageLicense,
  imageLicenseUrl,
  onSetStartingPoint,
}: {
  category: string;
  name: string;
  address?: string;
  imageUrl?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  onSetStartingPoint?: () => void;
}) {
  const image = safeImageUrl(imageUrl);
  return <div className="bangkok-map__popup">
    {image && <img className="bangkok-map__popup-image" src={image} alt={name} loading="lazy" />}
    <span className="bangkok-map__popup-category">{category}</span>
    <strong>{name}</strong>
    {address && <p>{address}</p>}
    {imageCredit && <small className="bangkok-map__photo-credit">
      Photo: {imageCredit}
      {imageLicense && imageLicenseUrl && <> · <a href={imageLicenseUrl} target="_blank" rel="noopener noreferrer">{imageLicense}</a></>}
      {imageSource && <> · <a href={imageSource} target="_blank" rel="noopener noreferrer">Source</a></>}
    </small>}
    {onSetStartingPoint && <div className="bangkok-map__popup-actions">
      <button type="button" onClick={onSetStartingPoint}>Use as starting point</button>
    </div>}
  </div>;
}

export default function OpenStreetMapCanvas(props: MapCanvasProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const [mapboxStatus, setMapboxStatus] = useState<'loading' | 'ready' | 'fallback' | 'error'>('loading');

  const placeIcons = useMemo(() => new Map<MapCategory, L.DivIcon>(
    Object.entries(props.categoryColors).map(([category, color]) => [
      category as MapCategory,
      makePinIcon(color, props.categorySymbols[category as MapCategory]),
    ]),
  ), [props.categoryColors, props.categorySymbols]);
  const userIcon = useMemo(
    () => makePinIcon('#397cb2', props.userLocationSymbol, 'user'),
    [props.userLocationSymbol],
  );
  const routeOriginIcon = useMemo(
    () => makePinIcon('#d97706', props.routeOriginSymbol, 'origin'),
    [props.routeOriginSymbol],
  );
  const searchIcon = useMemo(() => makePinIcon('#db2777', undefined, 'search'), []);
  const selectedIcon = useMemo(() => {
    const category = props.selectedGeocodedLocation?.category as MapCategory | undefined;
    return makePinIcon(
      (category && props.categoryColors[category]) || '#db2777',
      category ? props.categorySymbols[category] : undefined,
      'selected',
    );
  }, [props.categoryColors, props.categorySymbols, props.selectedGeocodedLocation?.category]);
  const hasSatelliteLabels = props.mapView === 'satellite';
  const activeOrigin = props.trackingEnabled && props.livePosition ? props.livePosition : props.location;
  const hasManualRouteOrigin = Boolean(activeOrigin && !props.trackingEnabled && props.originPlaceId !== 'current');
  const selectedGeocodeIsRouteOrigin = Boolean(
    hasManualRouteOrigin
    && props.selectedGeocodedLocation
    && props.selectedGeocodedLocation.position[0] === activeOrigin?.[0]
    && props.selectedGeocodedLocation.position[1] === activeOrigin?.[1],
  );
  const clickedLocationIsSelectedGeocode = Boolean(
    props.clickedMapLocation
    && props.selectedGeocodedLocation
    && props.clickedMapLocation.name === props.selectedGeocodedLocation.name
    && props.clickedMapLocation.position[0] === props.selectedGeocodedLocation.position[0]
    && props.clickedMapLocation.position[1] === props.selectedGeocodedLocation.position[1],
  );

  return <>
    <MapContainer
    className={`bangkok-map__leaflet${props.manualPick ? ' bangkok-map__pick-mode' : ''}`}
    center={[13.7563, 100.5018]}
    zoom={11}
    minZoom={props.minZoom}
    maxZoom={20}
    maxBounds={props.maxBounds}
    maxBoundsViscosity={1}
    scrollWheelZoom
    preferCanvas
    style={{ width: '100%', height: '100%' }}
    data-testid="openstreetmap-canvas"
  >
    <MapControls
      mapRef={props.mapRef}
      propsRef={propsRef}
      maxBounds={props.maxBounds}
      minZoom={props.minZoom}
    />
    <MapboxBasemapLayer
      locale={props.locale}
      mapView={props.mapView}
      styleUrl={props.styleUrl}
      rasterStyleUrl={props.rasterStyleUrl}
      rasterOnly={props.rasterOnly}
      onStatusChange={setMapboxStatus}
    />

    {props.visiblePlaces.map((place) => <Marker
      key={place.id}
      position={place.position}
      icon={placeIcons.get(place.category) ?? searchIcon}
      title={place.name}
      eventHandlers={{ click: () => propsRef.current.onSelectPlace(place) }}
    >
      <Tooltip
        direction="top"
        offset={[0, -12]}
        className={hasSatelliteLabels ? 'bangkok-map__satellite-tooltip' : ''}
        permanent={hasSatelliteLabels}
      >{place.name}</Tooltip>
      <Popup><PlacePopup place={place} /></Popup>
    </Marker>)}

    {props.clickedMapLocation && !clickedLocationIsSelectedGeocode && <Marker
      position={props.clickedMapLocation.position}
      icon={searchIcon}
      title={props.clickedMapLocation.name}
    >
      <Tooltip
        direction="top"
        offset={[0, -12]}
        className={hasSatelliteLabels ? 'bangkok-map__satellite-tooltip' : ''}
        permanent={hasSatelliteLabels}
      >{props.clickedMapLocation.name}</Tooltip>
      <Popup>
        <LocationPopup
          category="OpenStreetMap location"
          name={props.clickedMapLocation.name}
          address={props.clickedMapLocation.address || (props.clickedMapLocation.loading ? 'Looking up this location…' : undefined)}
          imageUrl={props.clickedMapLocation.imageUrl}
          onSetStartingPoint={() => props.onSetStartingPoint(props.clickedMapLocation!.position, props.clickedMapLocation!.name)}
        />
      </Popup>
    </Marker>}

    {props.selectedGeocodedLocation && !selectedGeocodeIsRouteOrigin && <Marker
      position={props.selectedGeocodedLocation.position}
      icon={selectedIcon}
      title={props.selectedGeocodedLocation.name}
    >
      <Tooltip
        direction="top"
        offset={[0, -12]}
        className={hasSatelliteLabels ? 'bangkok-map__satellite-tooltip' : ''}
        permanent={hasSatelliteLabels}
      >{props.selectedGeocodedLocation.name}</Tooltip>
      <Popup>
        <LocationPopup
          category={props.selectedGeocodedLocation.category}
          name={props.selectedGeocodedLocation.name}
          address={props.selectedGeocodedLocation.description || props.selectedGeocodedLocation.address}
          imageUrl={props.selectedGeocodedLocation.imageUrl}
          imageCredit={props.selectedGeocodedLocation.imageCredit}
          imageSource={props.selectedGeocodedLocation.imageSource}
          imageLicense={props.selectedGeocodedLocation.imageLicense}
          imageLicenseUrl={props.selectedGeocodedLocation.imageLicenseUrl}
        />
      </Popup>
    </Marker>}

    {activeOrigin && <>
      <Marker position={activeOrigin} icon={hasManualRouteOrigin ? routeOriginIcon : userIcon} title={props.originLabel}>
        <Tooltip
          direction="top"
          offset={[0, -14]}
          className={hasManualRouteOrigin ? 'bangkok-map__route-start-tooltip' : hasSatelliteLabels ? 'bangkok-map__satellite-tooltip' : ''}
          permanent={hasSatelliteLabels || hasManualRouteOrigin}
        >{hasManualRouteOrigin ? `START · ${props.originLabel || 'Selected point'}` : props.originLabel || 'Your location'}</Tooltip>
        <Popup>
          <LocationPopup
            category={props.trackingEnabled ? 'Live location' : 'Route start'}
            name={props.originLabel || 'Your location'}
            address={`${activeOrigin[0].toFixed(5)}, ${activeOrigin[1].toFixed(5)}${props.locationAccuracy !== null ? ` · ±${Math.round(props.locationAccuracy)} m` : ''}`}
          />
        </Popup>
      </Marker>
      {props.locationAccuracy !== null && <Circle
        center={activeOrigin}
        radius={Math.max(5, props.locationAccuracy)}
        pathOptions={{ color: '#397cb2', opacity: 0.72, weight: 1, fillColor: '#397cb2', fillOpacity: 0.12, interactive: false }}
      />}
      {props.trackingEnabled && <Circle
        center={activeOrigin}
        radius={22}
        pathOptions={{ color: '#397cb2', opacity: 0.8, weight: 2, fillColor: '#397cb2', fillOpacity: 0.18, interactive: false }}
      />}
    </>}

    {props.routeCoordinates?.length && props.travelMode !== 'transit' && <>
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: '#111827', opacity: 0.92, weight: 11, interactive: false }} />
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: '#fff', opacity: 1, weight: 7, interactive: false }} />
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: props.routeColor, opacity: 1, weight: 4, interactive: false }} />
    </>}
    </MapContainer>
    {mapboxStatus === 'error' && <div className="bangkok-map__mapbox-error" role="alert" data-testid="status-mapbox-error">
      Mapbox could not load. Check the public token, allowed app domains, and Mapbox account status.
    </div>}
  </>;
}
