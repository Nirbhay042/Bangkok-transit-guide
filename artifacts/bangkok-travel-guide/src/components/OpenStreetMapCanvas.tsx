import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import L from 'leaflet';
import { Circle, CircleMarker, GeoJSON, MapContainer, Marker, Pane, Polyline, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { AppLocale } from '../i18n/LanguageProvider';
import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';
import { guideMetroRouteBounds, guideMetroRouteGeoJson, guideMetroStationGeoJson } from '../data/guide-metro-routes';
import type { GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { createDashboardMapController, type DashboardMapController, type MapBounds, type MapPoint } from '../lib/dashboard-map-controller';
import {
  HOTEL_DESTINATION_MARKER_SVG,
  PINNED_MAP_LOCATION_MARKER_SVG,
  SEARCH_RESULT_MARKER_SVG,
  TRACKING_START_MARKER_SVG,
} from '../lib/map-marker-icons';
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

export type MapFeatureClickDetails = { name: string; category?: string };

export type MapCanvasProps = {
  mapRef: MutableRefObject<DashboardMapController | null>;
  locale: AppLocale;
  mapView: MapView;
  styleUrl?: string;
  rasterStyleUrl?: string;
  rasterOnly?: boolean;
  fallbackToStreetsOnError?: boolean;
  zoomSensitivity?: 'normal' | 'reduced';
  maxBounds: MapBounds;
  minZoom: number;
  visiblePlaces: BangkokMapPlace[];
  pinnedMapLocations: PinnedMapLocationMarker[];
  routeCoordinates?: MapPoint[];
  trackingTrailCoordinates: MapPoint[];
  trackingStartPoint: MapPoint | null;
  trackingStartLabel: string;
  routeColor: string;
  travelMode: 'walking' | 'driving' | 'transit';
  location: MapPoint | null;
  livePosition: MapPoint | null;
  liveHeading: number | null;
  trackingEnabled: boolean;
  locationAccuracy: number | null;
  originPlaceId: string;
  originLabel: string;
  clickedMapLocation: ClickedLocation | null;
  selectedGeocodedLocation: GeocodedBangkokLocation | null;
  destinationMarker: { id: string; name: string; position: MapPoint; category: MapCategory } | null;
  manualPick: boolean;
  categoryColors: Record<MapCategory, string>;
  categorySymbols: Record<MapCategory, string>;
  userLocationSymbol: string;
  routeOriginSymbol: string;
  onViewportChange(bounds: { south: number; north: number; west: number; east: number }): void;
  onSelectPlace(place: BangkokMapPlace): void;
  onMapClick(point: MapPoint, feature?: MapFeatureClickDetails): void;
  onSelectPinnedLocation(location: PinnedMapLocationMarker): void;
  onSetStartingPoint(point: MapPoint, label: string): void;
  onRequestDirections(point: MapPoint, name: string, category: string, address?: string): void;
};

export type PinnedMapLocationMarker = {
  locationId: string;
  name: string;
  address: string;
  category: string;
  latitude: number;
  longitude: number;
};

type NearbyPlaceGroup = {
  places: BangkokMapPlace[];
  pixel: L.Point;
  projectedPoints: L.Point[];
};

function makePlaceGroupIcon(
  places: BangkokMapPlace[],
  categoryColors: Record<MapCategory, string>,
  categorySymbols: Record<MapCategory, string>,
): L.DivIcon {
  const category = places.every((place) => place.category === places[0]?.category)
    ? places[0]?.category
    : undefined;
  const color = category ? categoryColors[category] : '#526278';
  const innerSvg = categorySymbols[category as MapCategory]
    ?.replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '')
    .replaceAll('currentColor', '#fff');
  const symbol = innerSvg
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${innerSvg}</svg>`
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="#fff"/></svg>';
  const accessibleLabel = `${places.length} places grouped here${category ? ` · ${category}` : ''}`;
  return L.divIcon({
    className: 'bangkok-map__place-cluster',
    html: `<span style="--cluster-color:${color}" role="img" aria-label="${accessibleLabel}">${symbol}<b>${places.length}</b></span>`,
    iconSize: [46, 46],
    iconAnchor: [23, 23],
  });
}

function GuidePlaceMarkers(props: {
  places: BangkokMapPlace[];
  categoryColors: Record<MapCategory, string>;
  categorySymbols: Record<MapCategory, string>;
  placeIcons: Map<MapCategory, L.DivIcon>;
  searchIcon: L.DivIcon;
  onSelectPlace(place: BangkokMapPlace): void;
}) {
  const map = useMap();
  const [groups, setGroups] = useState<NearbyPlaceGroup[]>([]);

  useEffect(() => {
    const refreshGroups = () => {
      const zoom = map.getZoom();
      const nextGroups: NearbyPlaceGroup[] = [];
      for (const place of props.places) {
        const point = map.project(L.latLng(place.position[0], place.position[1]), zoom);
        const group = nextGroups.find((candidate) => candidate.pixel.distanceTo(point) < 58);
        if (group) {
          group.places.push(place);
          group.projectedPoints.push(point);
          group.pixel = group.projectedPoints.reduce((sum, item) => sum.add(item), L.point(0, 0)).divideBy(group.projectedPoints.length);
        } else {
          nextGroups.push({ places: [place], pixel: point, projectedPoints: [point] });
        }
      }
      setGroups(nextGroups);
    };

    refreshGroups();
    map.on('moveend zoomend resize', refreshGroups);
    return () => {
      map.off('moveend zoomend resize', refreshGroups);
    };
  }, [map, props.places]);

  return <>
    {groups.map((group) => {
      if (group.places.length === 1) {
        const place = group.places[0]!;
        return <Marker
          key={place.id}
          position={place.position}
          icon={props.placeIcons.get(place.category) ?? props.searchIcon}
          title={place.name}
          eventHandlers={{ click: () => props.onSelectPlace(place) }}
        >
          <Popup><PlacePopup place={place} /></Popup>
        </Marker>;
      }

      const center = map.unproject(group.pixel, map.getZoom());
      const icon = makePlaceGroupIcon(group.places, props.categoryColors, props.categorySymbols);
      return <Marker
        key={`place-group-${group.places.map((place) => place.id).sort().join('|')}`}
        position={[center.lat, center.lng]}
        icon={icon}
        title={`${group.places.length} places grouped here; click to zoom in`}
        eventHandlers={{
          click: () => {
            const bounds = L.latLngBounds(group.places.map((place) => L.latLng(place.position[0], place.position[1])));
            if (map.getZoom() < 19 && !bounds.getSouthWest().equals(bounds.getNorthEast())) {
              map.fitBounds(bounds, { padding: [48, 48], maxZoom: 19, animate: true });
              return;
            }
            props.onSelectPlace(group.places[0]!);
          },
        }}
      />;
    })}
  </>;
}

function GuideMetroRoutesOverlay() {
  const map = useMap();
  const fittedRoutesRef = useRef(false);

  useEffect(() => {
    if (fittedRoutesRef.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      map.fitBounds(guideMetroRouteBounds.leaflet, {
        padding: [38, 38],
        maxZoom: 11.8,
        animate: false,
      });
      fittedRoutesRef.current = true;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [map]);

  return <Pane name="guide-metro-routes">
    <GeoJSON
      data={guideMetroRouteGeoJson}
      style={{ color: '#fff', opacity: 0.9, weight: 4.5, lineCap: 'round', lineJoin: 'round', interactive: false }}
    />
    <GeoJSON
      data={guideMetroRouteGeoJson}
      style={(feature: unknown) => {
        const properties = feature && typeof feature === 'object' && 'properties' in feature
          ? feature.properties
          : null;
        const color = properties && typeof properties === 'object' && 'color' in properties
          && typeof properties.color === 'string' ? properties.color : '#334155';
        return {
        color,
        opacity: 1,
        weight: 2.8,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
        };
      }}
    />
    {guideMetroStationGeoJson.features.map((feature) => {
      const [longitude, latitude] = feature.geometry.coordinates;
      return <CircleMarker
        key={`${feature.properties.name}:${latitude.toFixed(6)}:${longitude.toFixed(6)}`}
        center={[latitude, longitude]}
        radius={feature.properties.interchange ? 2.7 : 1.8}
        pathOptions={{
          color: '#fff',
          weight: 1,
          fillColor: feature.properties.color,
          fillOpacity: 1,
          bubblingMouseEvents: false,
        }}
      >
        <Tooltip direction="top" opacity={1}>{feature.properties.name}</Tooltip>
      </CircleMarker>;
    })}
  </Pane>;
}

function safeImageUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function makePinIcon(color: string, symbol?: string, variant?: 'user' | 'search' | 'selected' | 'origin' | 'guide'): L.DivIcon {
  if (variant === 'user' && symbol) {
    const imageUrl = safeImageUrl(symbol);
    return L.divIcon({
      className: 'bangkok-map__pin bangkok-map__pin--user',
      html: `<span class="bangkok-map__user-location-icon"><img src="${imageUrl || ''}" alt="" /></span>`,
      iconSize: [54, 54],
      iconAnchor: [27, 52],
    });
  }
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
    iconSize: variant === 'selected' ? [46, 46] : variant === 'origin' ? [44, 48] : variant === 'guide' ? [48, 48] : [32, 32],
    iconAnchor: variant === 'selected' ? [23, 23] : variant === 'origin' ? [22, 46] : variant === 'guide' ? [24, 24] : [16, 16],
  });
}

function makeLiveUserIcon(symbol: string, heading: number | null): L.DivIcon {
  const imageUrl = safeImageUrl(symbol)?.replaceAll('&', '&amp;').replaceAll('"', '&quot;') ?? '';
  const headingMarkup = heading === null ? '' : `<span class="bangkok-map__user-location-heading" style="--heading-angle:${heading}deg" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 21 22l-9-5-9 5 9-20Z"/></svg></span>`;
  return L.divIcon({
    className: 'bangkok-map__live-user-marker',
    html: `<span class="bangkok-map__user-location-mapbox is-live" role="img" aria-label="Your live location"><img src="${imageUrl}" alt="" />${headingMarkup}</span>`,
    iconSize: [58, 64],
    iconAnchor: [29, 62],
  });
}

function makeDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bangkok-map__destination-marker',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="64" viewBox="0 0 72 96" aria-hidden="true">
      <defs><linearGradient id="destination-red" x1="12" y1="4" x2="60" y2="65" gradientUnits="userSpaceOnUse"><stop stop-color="#ff2638"/><stop offset="1" stop-color="#b90019"/></linearGradient><filter id="destination-shadow" x="-20%" y="-10%" width="140%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="1.5" flood-color="#4b1018" flood-opacity=".3"/></filter></defs>
      <ellipse cx="36" cy="88" rx="16" ry="4" fill="#f3bd24" opacity=".92"/>
      <ellipse cx="36" cy="88" rx="7" ry="2" fill="#72000e"/>
      <path d="M33 59h6v28h-6z" fill="#79000e"/>
      <path d="M36 66S8 37 8 25a28 28 0 1 1 56 0C64 37 36 66 36 66Z" fill="url(#destination-red)" stroke="#fff" stroke-width="2.2" filter="url(#destination-shadow)"/>
      <path d="M36 0a25 25 0 0 1 0 50V0Z" fill="#a90017" opacity=".52"/>
      <circle cx="36" cy="25" r="15.6" fill="#f5c32a"/>
      <circle cx="36" cy="25" r="12.2" fill="#fff4d9"/>
    </svg>`,
    iconSize: [48, 64],
    iconAnchor: [24, 58],
    tooltipAnchor: [0, -57],
  });
}

function makeInlineMapMarkerIcon(svg: string, className: string, anchor: [number, number]): L.DivIcon {
  return L.divIcon({
    className,
    html: svg,
    iconSize: [48, 56],
    iconAnchor: anchor,
  });
}

function makeHotelDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bangkok-map__hotel-destination-pin',
    html: HOTEL_DESTINATION_MARKER_SVG,
    iconSize: [48, 54],
    iconAnchor: [24, 51],
    tooltipAnchor: [0, -48],
  });
}

function makeSearchResultIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bangkok-map__search-result-pin',
    html: SEARCH_RESULT_MARKER_SVG,
    iconSize: [45, 50],
    iconAnchor: [22, 49],
    tooltipAnchor: [0, -46],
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
  onRequestDirections,
}: {
  category: string;
  name: string;
  address?: string;
  imageUrl?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  onRequestDirections?: () => void;
}) {
  const image = safeImageUrl(imageUrl);
  return <div className="bangkok-map__popup">
    {image && <img className="bangkok-map__popup-image" src={image} alt={name} loading="lazy" />}
    <span className="bangkok-map__popup-category">{category}</span>
    <strong>{name}</strong>
    {address && <p>{address}</p>}
    {onRequestDirections && <div className="bangkok-map__popup-actions">
      <button type="button" onClick={onRequestDirections}>Directions</button>
    </div>}
  </div>;
}

export default function OpenStreetMapCanvas(props: MapCanvasProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const [mapboxStatus, setMapboxStatus] = useState<'loading' | 'ready' | 'fallback' | 'style-fallback' | 'error'>('loading');

  const placeIcons = useMemo(() => new Map<MapCategory, L.DivIcon>(
    Object.entries(props.categoryColors).map(([category, color]) => [
      category as MapCategory,
      makePinIcon(color, props.categorySymbols[category as MapCategory], props.fallbackToStreetsOnError ? 'guide' : undefined),
    ]),
  ), [props.categoryColors, props.categorySymbols, props.fallbackToStreetsOnError]);
  const userIcon = useMemo(
    () => makePinIcon('#397cb2', props.userLocationSymbol, 'user'),
    [props.userLocationSymbol],
  );
  const liveUserIcon = useMemo(
    () => makeLiveUserIcon(props.userLocationSymbol, props.liveHeading),
    [props.liveHeading, props.userLocationSymbol],
  );
  const routeOriginIcon = useMemo(
    () => makePinIcon('#d97706', props.routeOriginSymbol, 'origin'),
    [props.routeOriginSymbol],
  );
  const pinnedMapLocationIcon = useMemo(
    () => makeInlineMapMarkerIcon(PINNED_MAP_LOCATION_MARKER_SVG, 'bangkok-map__saved-location-marker', [40, 52]),
    [],
  );
  const trackingStartIcon = useMemo(
    () => makeInlineMapMarkerIcon(TRACKING_START_MARKER_SVG, 'bangkok-map__tracking-start-marker', [8, 54]),
    [],
  );
  const searchIcon = useMemo(() => makePinIcon('#db2777', undefined, 'search'), []);
  const destinationIcon = useMemo(() => makeDestinationIcon(), []);
  const selectedIcon = useMemo(() => {
    const category = props.selectedGeocodedLocation?.category as MapCategory | undefined;
    const isHotelDestination = Boolean(
      props.selectedGeocodedLocation?.id.startsWith('guide-destination:')
      && props.selectedGeocodedLocation.category === 'Hotels',
    );
    const isRestaurantDestination = Boolean(
      props.selectedGeocodedLocation?.id.startsWith('food-map:')
      && props.selectedGeocodedLocation.category === 'Restaurants',
    );
    const isWorldwideSearchResult = Boolean(props.selectedGeocodedLocation?.id.startsWith('osm-'));
    if (isHotelDestination) return makeHotelDestinationIcon();
    if (isWorldwideSearchResult) return makeSearchResultIcon();
    return makePinIcon(
      isRestaurantDestination ? '#ffc333' : (category && props.categoryColors[category]) || '#db2777',
      category ? props.categorySymbols[category] : undefined,
      'selected',
    );
  }, [props.categoryColors, props.categorySymbols, props.selectedGeocodedLocation?.category, props.selectedGeocodedLocation?.id]);
  const hasSatelliteLabels = props.mapView === 'satellite' && !props.fallbackToStreetsOnError;
  const activeOrigin = props.trackingEnabled ? props.livePosition : props.location;
  const hasManualRouteOrigin = Boolean(activeOrigin && !props.trackingEnabled && props.originPlaceId !== 'current');
  const selectedGeocodeIsRouteOrigin = Boolean(
    hasManualRouteOrigin
    && props.selectedGeocodedLocation
    && props.selectedGeocodedLocation.position[0] === activeOrigin?.[0]
    && props.selectedGeocodedLocation.position[1] === activeOrigin?.[1],
  );
  const selectedGeocodeIsPinned = Boolean(
    props.selectedGeocodedLocation
    && props.pinnedMapLocations.some((pin) => pin.locationId === props.selectedGeocodedLocation?.id),
  );
  const selectedGeocodeIsTrackingStart = Boolean(
    props.selectedGeocodedLocation
    && props.trackingStartPoint
    && props.selectedGeocodedLocation.position[0] === props.trackingStartPoint[0]
    && props.selectedGeocodedLocation.position[1] === props.trackingStartPoint[1],
  );
  const selectedGeocodeHasSpecificDestinationPin = Boolean(
    props.selectedGeocodedLocation
    && (
      (props.selectedGeocodedLocation.id.startsWith('guide-destination:')
        && props.selectedGeocodedLocation.category === 'Hotels')
      || (props.selectedGeocodedLocation.id.startsWith('food-map:')
        && props.selectedGeocodedLocation.category === 'Restaurants')
    ),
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
    zoomSnap={props.zoomSensitivity === 'reduced' ? 0 : 1}
    zoomDelta={props.zoomSensitivity === 'reduced' ? 0.5 : 1}
    wheelPxPerZoomLevel={props.zoomSensitivity === 'reduced' ? 180 : 60}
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
      fallbackToStreetsOnError={props.fallbackToStreetsOnError}
      onStatusChange={setMapboxStatus}
    />
    {props.fallbackToStreetsOnError && <GuideMetroRoutesOverlay />}

    {props.fallbackToStreetsOnError
      ? <GuidePlaceMarkers
        places={props.visiblePlaces.filter((place) => (
          place.id !== props.destinationMarker?.id
          && props.selectedGeocodedLocation?.id !== `osm-guide-${place.id}`
        ))}
        categoryColors={props.categoryColors}
        categorySymbols={props.categorySymbols}
        placeIcons={placeIcons}
        searchIcon={searchIcon}
        onSelectPlace={(place) => propsRef.current.onSelectPlace(place)}
      />
      : props.visiblePlaces.filter((place) => (
      place.id !== props.destinationMarker?.id
      && props.selectedGeocodedLocation?.id !== `osm-guide-${place.id}`
    )).map((place) => <Marker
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
          onRequestDirections={() => props.onRequestDirections(
            props.clickedMapLocation!.position,
            props.clickedMapLocation!.name,
            'Attractions',
            props.clickedMapLocation!.address,
          )}
        />
      </Popup>
    </Marker>}

    {props.pinnedMapLocations.map((pin) => <Marker
      key={`pinned-map-location-${pin.locationId}`}
      position={[pin.latitude, pin.longitude]}
      icon={pinnedMapLocationIcon}
      title={`Pinned location: ${pin.name}`}
      eventHandlers={{ click: () => propsRef.current.onSelectPinnedLocation(pin) }}
      zIndexOffset={1200}
    >
      <Tooltip direction="top" offset={[0, -12]} permanent>{pin.name}</Tooltip>
      <Popup>
        <LocationPopup
          category={pin.category}
          name={pin.name}
          address={pin.address}
          onRequestDirections={() => propsRef.current.onRequestDirections(
            [pin.latitude, pin.longitude],
            pin.name,
            pin.category,
            pin.address,
          )}
        />
      </Popup>
    </Marker>)}

    {props.selectedGeocodedLocation && !selectedGeocodeIsRouteOrigin && !selectedGeocodeIsPinned && !selectedGeocodeIsTrackingStart && <Marker
      position={props.selectedGeocodedLocation.position}
      icon={props.destinationMarker?.id === props.selectedGeocodedLocation.id && !selectedGeocodeHasSpecificDestinationPin
        ? destinationIcon
        : selectedIcon}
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
          onRequestDirections={() => props.onRequestDirections(
            props.selectedGeocodedLocation!.position,
            props.selectedGeocodedLocation!.name,
            props.selectedGeocodedLocation!.category,
            props.selectedGeocodedLocation!.address,
          )}
        />
      </Popup>
    </Marker>}

    {props.destinationMarker
      && props.destinationMarker.id !== props.selectedGeocodedLocation?.id
      && <Marker
        position={props.destinationMarker.position}
        icon={destinationIcon}
        title={props.destinationMarker.name}
        zIndexOffset={1500}
      >
        <Tooltip
          direction="top"
          offset={[0, -12]}
          className={hasSatelliteLabels ? 'bangkok-map__satellite-tooltip' : ''}
          permanent={hasSatelliteLabels}
        >{props.destinationMarker.name}</Tooltip>
      </Marker>}

    {activeOrigin && <>
      <Marker position={activeOrigin} icon={hasManualRouteOrigin ? routeOriginIcon : props.trackingEnabled ? liveUserIcon : userIcon} title={props.originLabel} zIndexOffset={3000}>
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

    {props.trackingStartPoint && <Marker
      position={props.trackingStartPoint}
      icon={trackingStartIcon}
      title={`Tracking start: ${props.trackingStartLabel}`}
      zIndexOffset={2400}
    >
      <Tooltip direction="top" offset={[0, -12]} className="bangkok-map__route-start-tooltip" permanent>
        START · {props.trackingStartLabel || 'Selected point'}
      </Tooltip>
      <Popup>
        <LocationPopup
          category="Tracking start"
          name={props.trackingStartLabel || 'Selected point'}
          address={`${props.trackingStartPoint[0].toFixed(5)}, ${props.trackingStartPoint[1].toFixed(5)}`}
        />
      </Popup>
    </Marker>}

    {props.trackingTrailCoordinates.length > 1 && <>
      <Polyline positions={props.trackingTrailCoordinates} pathOptions={{ color: '#10243b', opacity: 0.65, weight: 9, interactive: false }} />
      <Polyline positions={props.trackingTrailCoordinates} pathOptions={{ color: '#08a8d5', opacity: 0.95, weight: 5, interactive: false }} />
    </>}

    {props.routeCoordinates?.length && <>
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: '#111827', opacity: 0.92, weight: 11, interactive: false }} />
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: '#fff', opacity: 1, weight: 7, interactive: false }} />
      <Polyline positions={props.routeCoordinates} pathOptions={{ color: props.routeColor, opacity: 1, weight: 4, interactive: false }} />
    </>}
    </MapContainer>
    {mapboxStatus === 'error' && <div className="bangkok-map__mapbox-error" role="alert" data-testid="status-mapbox-error">
      Mapbox could not load. Check the public token, allowed app domains, and Mapbox account status.
    </div>}
    {mapboxStatus === 'style-fallback' && <div className="bangkok-map__mapbox-error" role="status" data-testid="status-map-style-fallback">
      This Mapbox style could not load. A fallback Mapbox style is shown instead.
    </div>}
  </>;
}
