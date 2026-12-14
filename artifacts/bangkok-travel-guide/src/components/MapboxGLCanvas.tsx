import { useEffect, useRef } from 'react';
import type { Map as MapboxMap, Marker as MapboxMarker } from 'mapbox-gl';
import type { AppLocale } from '../i18n/LanguageProvider';
import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';
import type { GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { createMapboxDashboardMapController, type DashboardMapController, type MapBounds, type MapPoint } from '../lib/dashboard-map-controller';
import { guideMetroRouteBounds, guideMetroRouteGeoJson, guideMetroStationGeoJson } from '../data/guide-metro-routes';
import {
  HOTEL_DESTINATION_MARKER_SVG,
  PINNED_MAP_LOCATION_MARKER_SVG,
  SEARCH_RESULT_MARKER_SVG,
  TRACKING_START_MARKER_SVG,
} from '../lib/map-marker-icons';
import { getMapStyleConfig, type MapTheme } from '../lib/mapbox-styles';
import type { MapCanvasProps } from './OpenStreetMapCanvas';
import 'mapbox-gl/dist/mapbox-gl.css';

type RendererProps = MapCanvasProps & {
  theme: MapTheme;
  show3DBuildings: boolean;
  show3DTerrain: boolean;
  onEngineStatus(status: 'loading' | 'ready' | 'error'): void;
  onFeatureNotice(message: string): void;
};

type PlaceProperties = {
  id: string;
  name: string;
  category: MapCategory;
  color: string;
  icon: string;
};
type SpecialMarkerProperties = { kind: string; name: string; icon: string; locationId?: string };
type RouteProperties = { color: string };
type PointFeature<P> = {
  type: 'Feature';
  id?: string | number;
  properties: P;
  geometry: { type: 'Point'; coordinates: [number, number] };
};
type LineFeature<P> = {
  type: 'Feature';
  properties: P;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
};
type PolygonFeature<P> = {
  type: 'Feature';
  properties: P;
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
};
type FeatureCollectionOf<F> = { type: 'FeatureCollection'; features: F[] };

const PLACE_SOURCE = 'bangkok-guide-places';
const SPECIAL_SOURCE = 'bangkok-map-special-markers';
const ROUTE_SOURCE = 'bangkok-active-route';
const METRO_ROUTE_SOURCE = 'bangkok-guide-metro-routes';
const METRO_STATION_SOURCE = 'bangkok-guide-metro-stations';
const TRACKING_TRAIL_SOURCE = 'bangkok-live-tracking-trail';
const ACCURACY_SOURCE = 'bangkok-location-accuracy';
const BUILDING_LAYER = 'bangkok-map-3d-buildings';
const TERRAIN_SOURCE = 'bangkok-mapbox-dem';
const ROUTE_ORIGIN_HALO_LAYER = 'bangkok-route-origin-halo';
const ROUTE_ORIGIN_LABEL_LAYER = 'bangkok-route-origin-label';

const categoryIconId = (category: MapCategory) => `bangkok-marker-${category.toLowerCase().replaceAll(' ', '-')}`;
const placeIconLayerId = 'bangkok-place-symbols';
const clusterLayerId = 'bangkok-place-clusters';
const clusterCountLayerId = 'bangkok-place-cluster-count';
const userLocationMarkerLayerId = 'bangkok-user-location-pin';
const hotelDestinationMarkerLayerId = 'bangkok-hotel-destination-pin';
const restaurantDestinationMarkerLayerId = 'bangkok-restaurant-destination-pin';
const destinationMarkerLayerId = 'bangkok-route-destination-pin';
const specialMarkerLayerId = 'bangkok-special-markers';

function getMapLanguage(locale: AppLocale): string {
  const languages: Partial<Record<AppLocale, string>> = {
    'en-GB': 'en',
    'zh-CN': 'zh-Hans',
    hi: 'hi',
    ru: 'ru',
    vi: 'vi',
    ko: 'ko',
    'zh-TW': 'zh-Hant',
    id: 'id',
    ja: 'ja',
    de: 'de',
    th: 'th',
  };
  return languages[locale] ?? 'en';
}

function toMapboxBounds(bounds: MapBounds): [[number, number], [number, number]] {
  return [[bounds[0][1], bounds[0][0]], [bounds[1][1], bounds[1][0]]];
}

function mapPoint([latitude, longitude]: MapPoint): [number, number] {
  return [longitude, latitude];
}

function getClickedBaseMapPlace(map: MapboxMap, point: import('mapbox-gl').PointLike) {
  const candidates = map.queryRenderedFeatures(point)
    .map((feature) => {
      const properties = feature.properties ?? {};
      const name = String(properties.name_en ?? properties['name:en'] ?? properties.name ?? properties.name_int ?? '').trim();
      const layer = String(feature.layer?.id ?? '').toLowerCase();
      const type = String(properties.class ?? properties.type ?? properties.category ?? '').trim();
      const searchable = `${layer} ${type}`.toLowerCase();
      const priority = /poi|landmark|tourism|restaurant|cafe|hotel|museum|park|attraction|station|airport|market|shop/.test(searchable)
        ? 0
        : /road|street|highway|place-label|settlement/.test(searchable)
          ? 1
          : 2;
      return { name, type, priority };
    })
    .filter((feature) => feature.name && feature.name.length <= 160)
    .sort((a, b) => a.priority - b.priority);
  const selected = candidates[0];
  if (!selected) return undefined;
  const category = selected.type && !/^(poi|point.of.interest|label)$/i.test(selected.type)
    ? selected.type.replace(/[_-]+/g, ' ')
    : undefined;
  return { name: selected.name, category };
}

function isValidMapPoint(point: MapPoint): boolean {
  return Array.isArray(point)
    && point.length === 2
    && Number.isFinite(point[0])
    && Number.isFinite(point[1])
    && point[0] >= -90
    && point[0] <= 90
    && point[1] >= -180
    && point[1] <= 180;
}

function createMarkerSvg(symbol: string | undefined, color: string, kind: 'place' | 'search' | 'restaurant' | 'destination') {
  const body = symbol
    ?.replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '')
    .replaceAll('currentColor', '#fff')
    .replaceAll('stroke-width="1.8"', 'stroke-width="2"') ?? '<circle cx="12" cy="12" r="5"/>';
  const fill = color.replace(/[^#a-f0-9]/gi, '');
  if (kind === 'restaurant') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80">
      <defs>
        <linearGradient id="restaurant-pin" x1="8" y1="6" x2="64" y2="72" gradientUnits="userSpaceOnUse"><stop stop-color="#ffe067"/><stop offset=".48" stop-color="#ffc52f"/><stop offset="1" stop-color="#f39a16"/></linearGradient>
        <filter id="restaurant-pin-shadow" x="-20%" y="-12%" width="140%" height="135%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.3" flood-color="#68410c" flood-opacity=".32"/></filter>
      </defs>
      <ellipse cx="36" cy="75" rx="24" ry="4" fill="#8a5811" opacity=".2"/>
      <ellipse cx="36" cy="75" rx="17" ry="2.3" fill="#ffc333" opacity=".65"/>
      <path d="M36 72S9 42 9 27a27 27 0 1 1 54 0C63 42 36 72 36 72Z" fill="url(#restaurant-pin)" stroke="#fff" stroke-width="3.2" filter="url(#restaurant-pin-shadow)"/>
      <circle cx="36" cy="27" r="19.2" fill="#fff"/>
      <g fill="none" stroke="#f1a817" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M26 16v8a5 5 0 0 0 10 0v-8M29 16v8m4-8v8M31 29v17"/>
        <path d="M45 16c-5 5-6 12-3 15v15M45 16v30"/>
      </g>
    </svg>`;
  }
  if (kind === 'destination') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80">
      <defs>
        <linearGradient id="destination-pin" x1="8" y1="5" x2="63" y2="65" gradientUnits="userSpaceOnUse"><stop stop-color="#ff3040"/><stop offset=".5" stop-color="#f20d26"/><stop offset="1" stop-color="#b40019"/></linearGradient>
        <filter id="destination-shadow" x="-20%" y="-12%" width="140%" height="135%"><feDropShadow dx="0" dy="2.2" stdDeviation="2" flood-color="#4b1018" flood-opacity=".32"/></filter>
      </defs>
      <ellipse cx="36" cy="76" rx="16" ry="3.5" fill="#f3bd24" opacity=".94"/>
      <ellipse cx="36" cy="76" rx="7" ry="1.8" fill="#72000e"/>
      <path d="M33 56h6v20h-6z" fill="#79000e"/>
      <path d="M36 60S8 34 8 24a28 28 0 1 1 56 0C64 34 36 60 36 60Z" fill="url(#destination-pin)" stroke="#fff" stroke-width="2.6" filter="url(#destination-shadow)"/>
      <path d="M36 0a25 25 0 0 1 0 48V0Z" fill="#a90017" opacity=".48"/>
      <circle cx="36" cy="24" r="15.4" fill="#f3bd24"/>
      <circle cx="36" cy="24" r="12.1" fill="#fff4d9"/>
    </svg>`;
  }
  if (kind === 'search') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80"><path d="M36 77S7 44 7 30a29 29 0 1 1 58 0C65 44 36 77 36 77Z" fill="#db2777" stroke="#fff" stroke-width="4"/><circle cx="36" cy="30" r="22" fill="#db2777"/><g transform="translate(24 18)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></g></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80"><path d="M36 77S7 44 7 30a29 29 0 1 1 58 0C65 44 36 77 36 77Z" fill="${fill}" stroke="#fff" stroke-width="4"/><circle cx="36" cy="30" r="22" fill="${fill}"/><g transform="translate(24 18)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
}

function createFallbackMarkerSvg(color: string): string {
  const fill = /^#[\da-f]{3,8}$/i.test(color) ? color : '#7650db';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80"><path d="M36 76S10 44 10 29a26 26 0 1 1 52 0C62 44 36 76 36 76Z" fill="${fill}" stroke="#fff" stroke-width="4"/><circle cx="36" cy="29" r="17" fill="#fff"/><circle cx="36" cy="29" r="8" fill="${fill}"/></svg>`;
}

const userLocationFallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80">
  <ellipse cx="36" cy="69" rx="20" ry="6.2" fill="none" stroke="#ff315f" stroke-width="5.5"/>
  <path d="M36 63S9 38 9 27a27 27 0 1 1 54 0C63 39 36 63 36 63Z" fill="#ff315f" stroke="#fff" stroke-width="2.7"/>
  <circle cx="36" cy="27" r="19.2" fill="#fff"/>
  <circle cx="36" cy="27" r="15.2" fill="#ff315f"/>
  <circle cx="36" cy="22" r="5.2" fill="#fff"/>
  <path d="M25 42.5c0-6.5 4.9-11.5 11-11.5s11 5 11 11.5v1H25v-1Z" fill="#fff"/>
</svg>`;

function imageDataFromSvg(svg: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 72;
      canvas.height = 80;
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Canvas is unavailable for map marker rendering.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Map marker icon could not be prepared.'));
    };
    image.src = objectUrl;
  });
}

function imageDataFromUrl(url: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 80;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Canvas is unavailable for the user-location marker.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => reject(new Error('The original user-location symbol could not be loaded.'));
    image.src = url;
  });
}

function placeFeatures(props: RendererProps): FeatureCollectionOf<PointFeature<PlaceProperties>> {
  return {
    type: 'FeatureCollection',
    features: props.visiblePlaces.filter((place) => (
      place.id !== props.destinationMarker?.id
      && props.selectedGeocodedLocation?.id !== `osm-guide-${place.id}`
      && isValidMapPoint(place.position)
    )).map((place) => ({
      type: 'Feature',
      id: place.id,
      properties: {
        id: place.id,
        name: place.name,
        category: place.category,
        color: props.categoryColors[place.category],
        icon: categoryIconId(place.category),
      },
      geometry: { type: 'Point', coordinates: mapPoint(place.position) },
    })),
  };
}

function selectedMarkerFeatures(props: RendererProps): FeatureCollectionOf<PointFeature<SpecialMarkerProperties>> {
  const features: PointFeature<SpecialMarkerProperties>[] = [];
  const activeOrigin = props.trackingEnabled ? props.livePosition : props.location;
  const hasManualRouteOrigin = Boolean(activeOrigin && !props.trackingEnabled && props.originPlaceId !== 'current');
  const selectedGeocodeIsRouteOrigin = Boolean(
    hasManualRouteOrigin
    && props.selectedGeocodedLocation
    && props.selectedGeocodedLocation.position[0] === activeOrigin?.[0]
    && props.selectedGeocodedLocation.position[1] === activeOrigin?.[1],
  );
  const clickedIsSelectedGeocode = Boolean(
    props.clickedMapLocation
    && props.selectedGeocodedLocation
    && props.clickedMapLocation.name === props.selectedGeocodedLocation.name
    && props.clickedMapLocation.position[0] === props.selectedGeocodedLocation.position[0]
    && props.clickedMapLocation.position[1] === props.selectedGeocodedLocation.position[1],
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

  const renderedByExactUserIcon = props.originPlaceId === 'current';
  if (activeOrigin && isValidMapPoint(activeOrigin) && !renderedByExactUserIcon) {
    features.push({
      type: 'Feature',
      properties: {
        kind: props.trackingEnabled ? 'live-location' : hasManualRouteOrigin ? 'route-origin' : 'current-location',
        name: props.originLabel || 'Your location',
        icon: hasManualRouteOrigin ? 'bangkok-marker-origin' : 'bangkok-marker-user',
      },
      geometry: { type: 'Point', coordinates: mapPoint(activeOrigin) },
    });
  }

  for (const pin of props.pinnedMapLocations) {
    if (props.selectedGeocodedLocation?.id === pin.locationId) continue;
    const position: MapPoint = [pin.latitude, pin.longitude];
    if (!isValidMapPoint(position)) continue;
    features.push({
      type: 'Feature',
      properties: {
        kind: 'pinned-location',
        locationId: pin.locationId,
        name: pin.name,
        icon: 'bangkok-marker-pinned-location',
      },
      geometry: { type: 'Point', coordinates: mapPoint(position) },
    });
  }

  if (props.trackingStartPoint && isValidMapPoint(props.trackingStartPoint)) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'tracking-start',
        name: `START · ${props.trackingStartLabel || 'Selected point'}`,
        icon: 'bangkok-marker-tracking-start',
      },
      geometry: { type: 'Point', coordinates: mapPoint(props.trackingStartPoint) },
    });
  }

  if (props.clickedMapLocation && isValidMapPoint(props.clickedMapLocation.position) && !clickedIsSelectedGeocode) {
    features.push({
      type: 'Feature',
      properties: { kind: 'map-selected', name: props.clickedMapLocation.name, icon: 'bangkok-marker-search' },
      geometry: { type: 'Point', coordinates: mapPoint(props.clickedMapLocation.position) },
    });
  }

  const destination = props.destinationMarker;
  const selectedGeocodeIsDestination = Boolean(
    destination
    && props.selectedGeocodedLocation
    && destination.id === props.selectedGeocodedLocation.id,
  );
  const selectedDestinationUsesDomPin = Boolean(
    destination?.id.startsWith('osm-')
    && destination.id === props.selectedGeocodedLocation?.id,
  ) || Boolean(
    destination?.id.startsWith('guide-destination:')
    && destination.category === 'Hotels'
    && destination.id === props.selectedGeocodedLocation?.id,
  ) || Boolean(
    destination?.id.startsWith('food-map:')
    && destination.category === 'Restaurants'
    && destination.id === props.selectedGeocodedLocation?.id,
  );
  if (destination && isValidMapPoint(destination.position) && !selectedDestinationUsesDomPin) {
    const isHotelDestination = destination.id.startsWith('guide-destination:')
      && destination.category === 'Hotels';
    const isRestaurantDestination = destination.id.startsWith('food-map:')
      && destination.category === 'Restaurants';
    const isWorldwideSearchResult = destination.id.startsWith('osm-');
    features.push({
      type: 'Feature',
      properties: {
        kind: isHotelDestination
          ? 'hotel-destination'
          : isRestaurantDestination
            ? 'restaurant-destination'
            : isWorldwideSearchResult ? 'search-result' : 'destination',
        name: destination.name,
        icon: isHotelDestination
          ? 'bangkok-marker-hotel-destination'
          : isRestaurantDestination
            ? 'bangkok-marker-restaurant-destination'
            : isWorldwideSearchResult ? 'bangkok-marker-search-result' : 'bangkok-marker-destination',
      },
      geometry: { type: 'Point', coordinates: mapPoint(destination.position) },
    });
  }

  if (props.selectedGeocodedLocation && isValidMapPoint(props.selectedGeocodedLocation.position)
    && !selectedGeocodeIsRouteOrigin && !selectedGeocodeIsPinned && !selectedGeocodeIsTrackingStart) {
    const category = props.selectedGeocodedLocation.category as MapCategory;
    const validCategory = Object.prototype.hasOwnProperty.call(props.categoryColors, category);
    const isHotelDestination = props.selectedGeocodedLocation.id.startsWith('guide-destination:')
      && props.selectedGeocodedLocation.category === 'Hotels';
    const isRestaurantDestination = props.selectedGeocodedLocation.id.startsWith('food-map:')
      && props.selectedGeocodedLocation.category === 'Restaurants';
    const isWorldwideSearchResult = props.selectedGeocodedLocation.id.startsWith('osm-');
    if (!selectedGeocodeIsDestination && !isWorldwideSearchResult) features.push({
      type: 'Feature',
      properties: {
        kind: isHotelDestination ? 'hotel-destination' : isRestaurantDestination ? 'restaurant-destination' : 'search-result',
        name: props.selectedGeocodedLocation.name,
        icon: isHotelDestination
          ? 'bangkok-marker-hotel-destination'
          : isRestaurantDestination
            ? 'bangkok-marker-restaurant-destination'
            : isWorldwideSearchResult
              ? 'bangkok-marker-search-result'
              : validCategory ? categoryIconId(category) : 'bangkok-marker-search',
      },
      geometry: { type: 'Point', coordinates: mapPoint(props.selectedGeocodedLocation.position) },
    });
  }
  return { type: 'FeatureCollection', features };
}

function specialMarkerFeatures(props: RendererProps): FeatureCollectionOf<PointFeature<SpecialMarkerProperties>> {
  return selectedMarkerFeatures(props);
}

function routeFeature(props: RendererProps): FeatureCollectionOf<LineFeature<RouteProperties>> {
  if (!props.routeCoordinates || props.routeCoordinates.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }
  return {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: { color: props.routeColor },
      geometry: { type: 'LineString', coordinates: props.routeCoordinates.map(mapPoint) },
    }],
  };
}

function trackingTrailFeature(props: RendererProps): FeatureCollectionOf<LineFeature<Record<string, never>>> {
  if (props.trackingTrailCoordinates.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }
  return {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: props.trackingTrailCoordinates.map(mapPoint) },
    }],
  };
}

function locationAccuracyFeature(props: RendererProps): FeatureCollectionOf<PolygonFeature<Record<string, never>>> {
  const center = props.trackingEnabled && props.livePosition ? props.livePosition : props.location;
  const accuracy = props.locationAccuracy;
  if (!center || accuracy === null || accuracy === undefined || !Number.isFinite(accuracy) || accuracy <= 0) {
    return { type: 'FeatureCollection', features: [] };
  }
  const [latitude, longitude] = center;
  const angularDistance = accuracy / 6_371_000;
  const lat = latitude * Math.PI / 180;
  const lng = longitude * Math.PI / 180;
  const ring: [number, number][] = [];
  for (let step = 0; step <= 48; step += 1) {
    const bearing = step / 48 * Math.PI * 2;
    const destinationLat = Math.asin(
      Math.sin(lat) * Math.cos(angularDistance)
      + Math.cos(lat) * Math.sin(angularDistance) * Math.cos(bearing),
    );
    const destinationLng = lng + Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat),
      Math.cos(angularDistance) - Math.sin(lat) * Math.sin(destinationLat),
    );
    ring.push([destinationLng * 180 / Math.PI, destinationLat * 180 / Math.PI]);
  }
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }],
  };
}

async function installIconImages(map: MapboxMap, props: RendererProps) {
  const categoryIcons = Object.entries(props.categoryColors) as [MapCategory, string][];
  const definitions = [
    ...categoryIcons.map(([category, color]) => ({
      id: categoryIconId(category),
      color,
      svg: createMarkerSvg(props.categorySymbols[category], color, 'place'),
    })),
    { id: 'bangkok-marker-user', color: '#ff315f', svg: userLocationFallbackSvg },
    { id: 'bangkok-marker-hotel-destination', color: '#ffab12', svg: HOTEL_DESTINATION_MARKER_SVG },
    { id: 'bangkok-marker-search-result', color: '#f00012', svg: SEARCH_RESULT_MARKER_SVG },
    { id: 'bangkok-marker-pinned-location', color: '#e33246', svg: PINNED_MAP_LOCATION_MARKER_SVG },
    { id: 'bangkok-marker-tracking-start', color: '#e33246', svg: TRACKING_START_MARKER_SVG },
    { id: 'bangkok-marker-restaurant-destination', color: '#ffc333', svg: createMarkerSvg(undefined, '#ffc333', 'restaurant') },
    { id: 'bangkok-marker-destination', color: '#f20d26', svg: createMarkerSvg(undefined, '#f20d26', 'destination') },
    { id: 'bangkok-marker-origin', color: '#d97706', svg: createMarkerSvg(props.routeOriginSymbol, '#d97706', 'place') },
    { id: 'bangkok-marker-search', color: '#db2777', svg: createMarkerSvg(undefined, '#db2777', 'search') },
  ];
  const images = await Promise.all(definitions.map(async (definition) => {
    try {
      return { id: definition.id, data: await imageDataFromSvg(definition.svg) };
    } catch (error) {
      console.warn(`Map marker image "${definition.id}" failed; using a simple fallback.`, error);
      return { id: definition.id, data: await imageDataFromSvg(createFallbackMarkerSvg(definition.color)) };
    }
  }));
  for (const image of images) {
    if (map.hasImage(image.id)) continue;
    try {
      map.addImage(image.id, image.data, { pixelRatio: 2 });
    } catch (error) {
      console.error(`Map marker image "${image.id}" could not be registered.`, error);
    }
  }
  void imageDataFromUrl(props.userLocationSymbol).then((data) => {
    try {
      if (map.hasImage('bangkok-marker-user')) map.updateImage('bangkok-marker-user', data);
      else map.addImage('bangkok-marker-user', data, { pixelRatio: 2 });
    } catch (error) {
      console.warn('The original Flaticon user-location symbol could not replace its map fallback.', error);
    }
  }).catch((error) => {
    console.warn('The original Flaticon user-location symbol could not be loaded; keeping its map fallback.', error);
  });
}

function addSourceIfMissing(
  map: MapboxMap,
  id: string,
  source: Parameters<MapboxMap['addSource']>[1],
) {
  if (!map.getSource(id)) map.addSource(id, source);
}

function addLayerIfMissing(map: MapboxMap, layer: Parameters<MapboxMap['addLayer']>[0], beforeId?: string) {
  if (map.getLayer(layer.id)) return;
  try {
    if (beforeId) map.addLayer(layer, beforeId);
    else map.addLayer(layer);
  } catch (error) {
    console.error(`Map layer "${layer.id}" could not be added.`, error);
  }
}

async function installMapLayers(map: MapboxMap, props: RendererProps) {
  await installIconImages(map, props);
  if (!map.isStyleLoaded()) return;

  addSourceIfMissing(map, PLACE_SOURCE, {
    type: 'geojson',
    data: placeFeatures(props),
    cluster: true,
    clusterRadius: 48,
    clusterMaxZoom: 15,
  });
  addSourceIfMissing(map, SPECIAL_SOURCE, { type: 'geojson', data: specialMarkerFeatures(props) });
  addSourceIfMissing(map, ROUTE_SOURCE, { type: 'geojson', data: routeFeature(props) });
  addSourceIfMissing(map, TRACKING_TRAIL_SOURCE, { type: 'geojson', data: trackingTrailFeature(props) });
  addSourceIfMissing(map, ACCURACY_SOURCE, { type: 'geojson', data: locationAccuracyFeature(props) });
  if (props.fallbackToStreetsOnError) {
    addSourceIfMissing(map, METRO_ROUTE_SOURCE, { type: 'geojson', data: guideMetroRouteGeoJson });
    addSourceIfMissing(map, METRO_STATION_SOURCE, { type: 'geojson', data: guideMetroStationGeoJson });
  }

  addLayerIfMissing(map, {
    id: 'bangkok-route-shadow',
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#16131d', 'line-width': 10, 'line-opacity': 0.8 },
  });
  addLayerIfMissing(map, {
    id: 'bangkok-route-casing',
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#fff', 'line-width': 7, 'line-opacity': 0.98 },
  });
  addLayerIfMissing(map, {
    id: 'bangkok-route-line',
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 1 },
  });
  if (props.fallbackToStreetsOnError) {
    const firstSymbolLayer = map.getStyle().layers?.find((layer) => layer.type === 'symbol')?.id;
    addLayerIfMissing(map, {
      id: 'bangkok-guide-metro-route-casing',
      type: 'line',
      source: METRO_ROUTE_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fff', 'line-width': 8, 'line-opacity': 0.92 },
      minzoom: 8,
    }, firstSymbolLayer);
    addLayerIfMissing(map, {
      id: 'bangkok-guide-metro-route-lines',
      type: 'line',
      source: METRO_ROUTE_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 4.5, 'line-opacity': 1 },
      minzoom: 8,
    }, firstSymbolLayer);
    addLayerIfMissing(map, {
      id: 'bangkok-guide-metro-stations',
      type: 'circle',
      source: METRO_STATION_SOURCE,
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['case', ['boolean', ['get', 'interchange'], false], 3.3, 2.2],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.2,
        'circle-opacity': 1,
      },
      minzoom: 8,
    }, firstSymbolLayer);
    addLayerIfMissing(map, {
      id: 'bangkok-guide-metro-station-labels',
      type: 'symbol',
      source: METRO_STATION_SOURCE,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
        'text-size': 10,
        'text-anchor': 'top',
        'text-offset': [0, 0.7],
        'text-optional': true,
        'text-max-width': 12,
      },
      paint: {
        'text-color': '#202632',
        'text-halo-color': '#fff',
        'text-halo-width': 1.8,
        'text-opacity': ['step', ['zoom'], 0, 13, 0.95],
      },
      minzoom: 13,
    }, firstSymbolLayer);
  }
  addLayerIfMissing(map, {
    id: 'bangkok-tracking-trail-shadow',
    type: 'line',
    source: TRACKING_TRAIL_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#10243b', 'line-width': 9, 'line-opacity': 0.72 },
  });
  addLayerIfMissing(map, {
    id: 'bangkok-tracking-trail-line',
    type: 'line',
    source: TRACKING_TRAIL_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#08a8d5', 'line-width': 5, 'line-opacity': 1 },
  });
  addLayerIfMissing(map, {
    id: 'bangkok-location-accuracy',
    type: 'fill',
    source: ACCURACY_SOURCE,
    paint: { 'fill-color': '#397cb2', 'fill-opacity': 0.13 },
  });
  addLayerIfMissing(map, {
    id: clusterLayerId,
    type: 'circle',
    source: PLACE_SOURCE,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': ['step', ['get', 'point_count'], '#7650db', 50, '#d94e9a', 250, '#ef6844'],
      'circle-radius': ['step', ['get', 'point_count'], 18, 50, 22, 250, 28],
      'circle-stroke-color': '#fff',
      'circle-stroke-width': 2.5,
      'circle-opacity': 0.95,
    },
  });
  addLayerIfMissing(map, {
    id: clusterCountLayerId,
    type: 'symbol',
    source: PLACE_SOURCE,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
      'text-size': 12,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#fff' },
  });
  addLayerIfMissing(map, {
    id: placeIconLayerId,
    type: 'symbol',
    source: PLACE_SOURCE,
    filter: ['!', ['has', 'point_count']],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': props.fallbackToStreetsOnError ? 0.98 : 0.8,
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      ...(!props.fallbackToStreetsOnError ? {
        'text-field': ['get', 'name'],
        'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
        'text-size': 10,
        'text-anchor': 'top',
        'text-offset': [0, 0.35],
        'text-optional': true,
        'text-max-width': 12,
      } : {}),
    },
    paint: props.fallbackToStreetsOnError ? {} : {
      'text-color': '#292531',
      'text-halo-color': '#fff',
      'text-halo-width': 1.4,
      'text-opacity': ['step', ['zoom'], 0, 14, 0.92],
    },
    minzoom: 12,
  });
  addLayerIfMissing(map, {
    id: ROUTE_ORIGIN_HALO_LAYER,
    type: 'circle',
    source: SPECIAL_SOURCE,
    filter: ['==', ['get', 'kind'], 'route-origin'],
    paint: {
      'circle-radius': 16,
      'circle-color': '#d97706',
      'circle-stroke-color': '#fff',
      'circle-stroke-width': 3,
      'circle-opacity': 0.98,
    },
  });
  addLayerIfMissing(map, {
    id: userLocationMarkerLayerId,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['any', ['==', ['get', 'kind'], 'current-location'], ['==', ['get', 'kind'], 'live-location']],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['match', ['get', 'kind'], 'live-location', 1.4, 1.3],
      'icon-anchor': 'bottom',
      'icon-offset': [0, 0],
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'name'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.5],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#17151c',
      'text-halo-color': '#fff',
      'text-halo-width': 1.8,
    },
  });
  addLayerIfMissing(map, {
    id: hotelDestinationMarkerLayerId,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['==', ['get', 'kind'], 'hotel-destination'],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': 1.16,
      'icon-anchor': 'bottom',
      'icon-offset': [0, -7],
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'name'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.55],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#17151c',
      'text-halo-color': '#fff',
      'text-halo-width': 1.8,
    },
  });
  addLayerIfMissing(map, {
    id: restaurantDestinationMarkerLayerId,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['==', ['get', 'kind'], 'restaurant-destination'],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': 1.16,
      'icon-anchor': 'bottom',
      'icon-offset': [0, -7],
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'name'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.55],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#17151c',
      'text-halo-color': '#fff',
      'text-halo-width': 1.8,
    },
  });
  addLayerIfMissing(map, {
    id: destinationMarkerLayerId,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['==', ['get', 'kind'], 'destination'],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': 1.18,
      'icon-anchor': 'bottom',
      'icon-offset': [0, -5],
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'name'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.52],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#17151c',
      'text-halo-color': '#fff',
      'text-halo-width': 1.8,
    },
  });
  addLayerIfMissing(map, {
    id: specialMarkerLayerId,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['all', ['!=', ['get', 'kind'], 'current-location'], ['!=', ['get', 'kind'], 'live-location'], ['!=', ['get', 'kind'], 'hotel-destination'], ['!=', ['get', 'kind'], 'restaurant-destination'], ['!=', ['get', 'kind'], 'destination']],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['match', ['get', 'kind'], 'tracking-start', 1.08, 'pinned-location', 0.92, 0.9],
      'icon-anchor': 'bottom',
      'icon-offset': ['match', ['get', 'kind'], 'pinned-location', [-12, 0], 'tracking-start', [12, 0], [0, 0]],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'name'],
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.45],
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#17151c',
      'text-halo-color': '#fff',
      'text-halo-width': 1.8,
    },
  });
  addLayerIfMissing(map, {
    id: ROUTE_ORIGIN_LABEL_LAYER,
    type: 'symbol',
    source: SPECIAL_SOURCE,
    filter: ['==', ['get', 'kind'], 'route-origin'],
    layout: {
      'text-field': 'START',
      'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 1.35],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': '#8d4c05',
      'text-halo-color': '#fff',
      'text-halo-width': 2,
    },
  });
  const requiredMarkerLayers = [
    clusterLayerId,
    userLocationMarkerLayerId,
    hotelDestinationMarkerLayerId,
    restaurantDestinationMarkerLayerId,
    destinationMarkerLayerId,
    specialMarkerLayerId,
  ];
  const missingMarkerLayers = requiredMarkerLayers.filter((id) => !map.getLayer(id));
  if (missingMarkerLayers.length > 0) {
    throw new Error(`Map markers could not be installed: ${missingMarkerLayers.join(', ')}`);
  }

  if (map.getLayer(userLocationMarkerLayerId)) {
    try {
      map.moveLayer(userLocationMarkerLayerId);
    } catch (error) {
      console.warn('Could not raise the current-location marker above the other map layers.', error);
    }
  }
}

function updateSourceData(map: MapboxMap, props: RendererProps) {
  const placeSource = map.getSource(PLACE_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
  const specialSource = map.getSource(SPECIAL_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
  const routeSource = map.getSource(ROUTE_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
  const trackingTrailSource = map.getSource(TRACKING_TRAIL_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
  const accuracySource = map.getSource(ACCURACY_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
  placeSource?.setData(placeFeatures(props));
  specialSource?.setData(specialMarkerFeatures(props));
  routeSource?.setData(routeFeature(props));
  trackingTrailSource?.setData(trackingTrailFeature(props));
  accuracySource?.setData(locationAccuracyFeature(props));
}

function hasVisibleBasemapFeatures(map: MapboxMap): boolean {
  try {
    return map.queryRenderedFeatures().some((feature) => {
      const layerId = feature.layer?.id;
      return typeof layerId === 'string' && !layerId.startsWith('bangkok-');
    });
  } catch {
    return false;
  }
}

function apply3DOptions(map: MapboxMap, props: RendererProps) {
  if (!map.isStyleLoaded()) return;
  const style = map.getStyle() as unknown as { imports?: { id: string }[]; sources?: Record<string, { type?: string }> };
  const hasStandardBasemap = Boolean(style.imports?.some((styleImport) => styleImport.id === 'basemap'));
  let featureNotice = '';

  if (hasStandardBasemap) {
    try {
      if (props.theme !== 'custom') {
        const config = getMapStyleConfig(props.theme, props.show3DBuildings).basemap;
        map.setConfigProperty('basemap', 'lightPreset', config.lightPreset);
        map.setConfigProperty('basemap', 'theme', config.theme);
      }
      map.setConfigProperty('basemap', 'show3dBuildings', props.show3DBuildings);
    } catch {
      featureNotice = '3D buildings are not available in this Mapbox Studio style.';
    }
  } else if (props.show3DBuildings) {
    const hasBuildings = Boolean(style.sources?.composite);
    if (hasBuildings && !map.getLayer(BUILDING_LAYER)) {
      const labelLayer = map.getStyle().layers?.find((layer) => layer.type === 'symbol' && Boolean(layer.layout?.['text-field']))?.id;
      map.addLayer({
        id: BUILDING_LAYER,
        type: 'fill-extrusion',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', 'extrude', 'true'],
        minzoom: 14,
        paint: {
          'fill-extrusion-color': '#a995d7',
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, ['to-number', ['get', 'height'], 0]],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, ['to-number', ['get', 'min_height'], 0]],
          'fill-extrusion-opacity': 0.88,
        },
      }, labelLayer);
    } else if (!hasBuildings) {
      featureNotice = 'This Studio style has no building layer. Choose a Mapbox Standard style for 3D buildings.';
    }
  } else if (map.getLayer(BUILDING_LAYER)) {
    map.removeLayer(BUILDING_LAYER);
  }

  if (props.show3DTerrain) {
    if (!map.getSource(TERRAIN_SOURCE)) {
      map.addSource(TERRAIN_SOURCE, {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14,
      });
    }
    map.setTerrain({ source: TERRAIN_SOURCE, exaggeration: 1.35 });
  } else {
    map.setTerrain(null);
  }

  const nextPitch = props.show3DBuildings || props.show3DTerrain ? 48 : 0;
  if (Math.abs(map.getPitch() - nextPitch) > 0.5) {
    map.easeTo({ pitch: nextPitch, duration: 550 });
  }
  props.onFeatureNotice(featureNotice);
}

export default function MapboxGLCanvas(props: RendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const searchMarkerRef = useRef<MapboxMarker | null>(null);
  const userLocationMarkerRef = useRef<MapboxMarker | null>(null);
  const syncSearchMarkerRef = useRef<(() => void) | null>(null);
  const syncUserLocationMarkerRef = useRef<(() => void) | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const styleUrlRef = useRef(props.styleUrl);
  const styleGenerationRef = useRef(0);
  const fittedGuideRoutesRef = useRef(false);

  const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim() ?? '';

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!token) {
      propsRef.current.onEngineStatus('error');
      return;
    }

    let disposed = false;
    let map: MapboxMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let loadTimeout: number | undefined;
    let transientMapErrorCount = 0;

    propsRef.current.onEngineStatus('loading');
    void import('mapbox-gl').then(({ default: mapboxgl }) => {
      if (disposed) return;
      try {
        if (!mapboxgl.supported()) {
          propsRef.current.onEngineStatus('error');
          return;
        }
        const current = propsRef.current;
        map = new mapboxgl.Map({
          accessToken: token,
          container,
          style: current.styleUrl,
          center: [100.5018, 13.7563],
          zoom: 11,
          minZoom: current.minZoom,
          maxZoom: 20,
          maxBounds: toMapboxBounds(current.maxBounds),
          pitch: current.show3DBuildings || current.show3DTerrain ? 48 : 0,
          maxPitch: 75,
          antialias: true,
          dragRotate: true,
          touchZoomRotate: true,
          attributionControl: true,
          logoPosition: 'bottom-left',
          language: getMapLanguage(current.locale),
          fadeDuration: 0,
          ...(current.theme === 'custom' || !/\/standard(?:-satellite)?(?:[?#]|$)/i.test(current.styleUrl ?? '')
            ? {}
            : { config: getMapStyleConfig(current.theme, current.show3DBuildings) }),
        });
        if (current.zoomSensitivity === 'reduced') {
          map.scrollZoom.setWheelZoomRate(1 / 600);
          map.scrollZoom.setZoomRate(1 / 150);
        }
        mapRef.current = map;
        map.addControl(new mapboxgl.NavigationControl({ showCompass: true, showZoom: true, visualizePitch: true }), 'bottom-right');

        const syncSearchMarker = () => {
          if (!map) return;
          const location = propsRef.current.selectedGeocodedLocation;
          const pinnedLocation = location
            ? propsRef.current.pinnedMapLocations.find((pin) => pin.locationId === location.id)
            : undefined;
          const replacedByTrackingStart = Boolean(
            location
            && propsRef.current.trackingStartPoint
            && location.position[0] === propsRef.current.trackingStartPoint[0]
            && location.position[1] === propsRef.current.trackingStartPoint[1],
          );
          const isRouteDestination = Boolean(
            location && propsRef.current.destinationMarker?.id === location.id,
          );
          const isHotelDestination = Boolean(
            location
            && location.id.startsWith('guide-destination:')
            && propsRef.current.destinationMarker?.id === location.id
            && propsRef.current.destinationMarker.category === 'Hotels',
          );
          const isRestaurantDestination = Boolean(
            location
            && location.id.startsWith('food-map:')
            && propsRef.current.destinationMarker?.id === location.id
            && propsRef.current.destinationMarker.category === 'Restaurants',
          );
          const isAttractionDestination = Boolean(
            location
            && location.id.startsWith('guide-destination:')
            && propsRef.current.destinationMarker?.id === location.id
            && propsRef.current.destinationMarker.category === 'Attractions',
          );
          const shouldRenderMarker = Boolean(
            location && (location.id.startsWith('osm-') || pinnedLocation || isHotelDestination || isRestaurantDestination || isAttractionDestination),
          );
          if (!location || !shouldRenderMarker || !isValidMapPoint(location.position) || (replacedByTrackingStart && !pinnedLocation)) {
            searchMarkerRef.current?.remove();
            searchMarkerRef.current = null;
            return;
          }
          const coordinates: [number, number] = [location.position[1], location.position[0]];
          const markerLabel = pinnedLocation
            ? `Pinned location: ${location.name}`
            : isHotelDestination ? `Hotel location: ${location.name}`
            : isRestaurantDestination ? `Restaurant location: ${location.name}`
            : isRouteDestination ? `Destination: ${location.name}` : `Searched location: ${location.name}`;
          const markerSvg = pinnedLocation
            ? PINNED_MAP_LOCATION_MARKER_SVG
            : isHotelDestination ? HOTEL_DESTINATION_MARKER_SVG
            : isRestaurantDestination ? createMarkerSvg(undefined, '#ffc333', 'restaurant')
            : isRouteDestination ? createMarkerSvg(undefined, '#f20d26', 'destination') : SEARCH_RESULT_MARKER_SVG;
          const existingMarker = searchMarkerRef.current;
          if (existingMarker) {
            existingMarker.setLngLat(coordinates);
            existingMarker.getElement().setAttribute('aria-label', markerLabel);
            existingMarker.getElement().setAttribute('title', markerLabel);
            existingMarker.getElement().innerHTML = markerSvg;
            return;
          }
          const element = document.createElement('div');
          element.className = 'bangkok-map__search-result-pin bangkok-map__search-result-pin--mapbox';
          element.setAttribute('role', 'img');
          element.setAttribute('aria-label', markerLabel);
          element.setAttribute('title', markerLabel);
          element.innerHTML = markerSvg;
          searchMarkerRef.current = new mapboxgl.Marker({ element, anchor: 'bottom' })
            .setLngLat(coordinates)
            .addTo(map);
        };
        syncSearchMarkerRef.current = syncSearchMarker;

        const syncUserLocationMarker = () => {
          if (!map) return;
          const current = propsRef.current;
          const point = current.trackingEnabled
            ? current.livePosition
            : current.originPlaceId === 'current' ? current.location : null;
          if (!point || !isValidMapPoint(point)) {
            userLocationMarkerRef.current?.remove();
            userLocationMarkerRef.current = null;
            return;
          }
          const coordinates: [number, number] = [point[1], point[0]];
          const existingMarker = userLocationMarkerRef.current;
          if (existingMarker) {
            existingMarker.setLngLat(coordinates);
            const element = existingMarker.getElement();
            element.classList.toggle('is-live', current.trackingEnabled);
            const image = element.querySelector('img');
            if (image && image.src !== current.userLocationSymbol) image.src = current.userLocationSymbol;
            const directionArrow = element.querySelector<HTMLElement>('.bangkok-map__user-location-heading');
            if (directionArrow) {
              directionArrow.hidden = !current.trackingEnabled || current.liveHeading === null;
              if (current.liveHeading !== null) {
                directionArrow.style.setProperty('--heading-angle', `${(current.liveHeading - map.getBearing() + 360) % 360}deg`);
              }
            }
            return;
          }

          const element = document.createElement('span');
          element.className = 'bangkok-map__user-location-mapbox';
          element.setAttribute('role', 'img');
          element.setAttribute('aria-label', 'Your current location');
          element.setAttribute('title', 'Your current location');
          const image = document.createElement('img');
          image.src = current.userLocationSymbol;
          image.alt = '';
          image.draggable = false;
          element.appendChild(image);
          const directionArrow = document.createElement('span');
          directionArrow.className = 'bangkok-map__user-location-heading';
          directionArrow.setAttribute('aria-hidden', 'true');
          directionArrow.hidden = !current.trackingEnabled || current.liveHeading === null;
          directionArrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2 21 22l-9-5-9 5 9-20Z"/></svg>';
          if (current.liveHeading !== null) {
            directionArrow.style.setProperty('--heading-angle', `${(current.liveHeading - map.getBearing() + 360) % 360}deg`);
          }
          element.appendChild(directionArrow);
          element.classList.toggle('is-live', current.trackingEnabled);
          userLocationMarkerRef.current = new mapboxgl.Marker({ element, anchor: 'bottom' })
            .setLngLat(coordinates)
            .addTo(map);
        };
        syncUserLocationMarkerRef.current = syncUserLocationMarker;
        map.on('rotate', syncUserLocationMarker);

        const reportViewport = () => {
          if (!map) return;
          const bounds = map.getBounds();
          propsRef.current.onViewportChange({
            south: bounds.getSouth(),
            west: bounds.getWest(),
            north: bounds.getNorth(),
            east: bounds.getEast(),
          });
        };

        const onStyleLoad = () => {
          if (!map || disposed) return;
          const generation = ++styleGenerationRef.current;
          const currentProps = propsRef.current;
          void installMapLayers(map, currentProps).then(() => {
            if (!map || disposed || generation !== styleGenerationRef.current) return;
            updateSourceData(map, propsRef.current);
              syncSearchMarkerRef.current?.();
              syncUserLocationMarkerRef.current?.();
            apply3DOptions(map, propsRef.current);
            try {
              map.setLanguage(getMapLanguage(propsRef.current.locale));
            } catch {
              // Some custom Studio styles may not expose translatable text fields.
            }
            map.once('idle', () => {
              if (!map || disposed || generation !== styleGenerationRef.current) return;
              if (propsRef.current.fallbackToStreetsOnError && !hasVisibleBasemapFeatures(map)) {
                propsRef.current.onEngineStatus('error');
              } else {
                propsRef.current.onEngineStatus('ready');
              }
            });
          }).catch((error: unknown) => {
            console.error('Mapbox marker layers failed to initialize; switching to the raster map fallback.', error);
            propsRef.current.onEngineStatus('error');
          });
        };

        const handleMapClick = (event: import('mapbox-gl').MapMouseEvent) => {
          if (!map) return;
          const candidateLayers = [clusterLayerId, clusterCountLayerId, placeIconLayerId, userLocationMarkerLayerId, hotelDestinationMarkerLayerId, restaurantDestinationMarkerLayerId, destinationMarkerLayerId, specialMarkerLayerId]
            .filter((id) => Boolean(map?.getLayer(id)));
          const hits = candidateLayers.length ? map.queryRenderedFeatures(event.point, { layers: candidateLayers }) : [];
          const cluster = hits.find((feature) => feature.properties && feature.properties.cluster_id !== undefined);
          if (cluster) {
            const source = map.getSource(PLACE_SOURCE) as import('mapbox-gl').GeoJSONSource | undefined;
            const clusterId = Number(cluster.properties?.cluster_id);
            if (cluster.geometry.type !== 'Point') return;
            const coordinates = cluster.geometry.coordinates as [number, number];
            source?.getClusterExpansionZoom(clusterId, (error, zoom) => {
      if (!error && zoom !== undefined && zoom !== null) map?.easeTo({ center: coordinates, zoom, duration: 550 });
            });
            return;
          }

          const placeFeature = hits.find((feature) => feature.layer?.id === placeIconLayerId);
          if (placeFeature?.properties?.id) {
            const place = propsRef.current.visiblePlaces.find((item) => item.id === String(placeFeature.properties?.id));
            if (place) propsRef.current.onSelectPlace(place);
            return;
          }
          const pinnedLocationFeature = hits.find((feature) => feature.properties?.kind === 'pinned-location');
          if (pinnedLocationFeature?.properties?.locationId) {
            const pin = propsRef.current.pinnedMapLocations.find(
              (item) => item.locationId === String(pinnedLocationFeature.properties?.locationId),
            );
            if (pin) propsRef.current.onSelectPinnedLocation(pin);
            return;
          }
          if (hits.some((feature) => feature.layer?.id === specialMarkerLayerId || feature.layer?.id === userLocationMarkerLayerId || feature.layer?.id === hotelDestinationMarkerLayerId || feature.layer?.id === restaurantDestinationMarkerLayerId || feature.layer?.id === destinationMarkerLayerId)) return;
          const baseMapPlace = getClickedBaseMapPlace(map, event.point);
          propsRef.current.onMapClick([event.lngLat.lat, event.lngLat.lng], baseMapPlace);
        };

        const setPointerForMarker = (event: import('mapbox-gl').MapMouseEvent) => {
          if (!map) return;
          const layers = [clusterLayerId, clusterCountLayerId, placeIconLayerId, userLocationMarkerLayerId, hotelDestinationMarkerLayerId, restaurantDestinationMarkerLayerId, destinationMarkerLayerId, specialMarkerLayerId]
            .filter((id) => Boolean(map?.getLayer(id)));
          const feature = layers.length ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined;
          map.getCanvas().style.cursor = feature ? 'pointer' : propsRef.current.manualPick ? 'crosshair' : '';
        };

        map.on('style.load', onStyleLoad);
        map.on('load', () => {
          if (!map || disposed) return;
          propsRef.current.mapRef.current = createMapboxDashboardMapController(map);
          if (propsRef.current.fallbackToStreetsOnError && !fittedGuideRoutesRef.current) {
            map.fitBounds(guideMetroRouteBounds.mapbox, {
              padding: { top: 48, right: 48, bottom: 48, left: 48 },
              maxZoom: 11.8,
              duration: 0,
            });
            fittedGuideRoutesRef.current = true;
          }
          syncSearchMarker();
          syncUserLocationMarker();
          const generation = styleGenerationRef.current;
          map.once('idle', () => {
            if (!map || disposed || generation !== styleGenerationRef.current) return;
            if (propsRef.current.fallbackToStreetsOnError && !hasVisibleBasemapFeatures(map)) {
              propsRef.current.onEngineStatus('error');
            } else {
              propsRef.current.onEngineStatus('ready');
            }
          });
          reportViewport();
        });
        map.on('moveend', reportViewport);
        map.on('zoomend', reportViewport);
        map.on('click', handleMapClick);
        map.on('mousemove', setPointerForMarker);
        map.on('error', (event) => {
          const status = (event.error as Error & { status?: number }).status;
          if (
            status === 401
            || status === 403
            || (status === 404 && map && !map.isStyleLoaded())
          ) {
            propsRef.current.onEngineStatus('error');
            return;
          }
          if (status === 429 || (status !== undefined && status >= 500)) {
            transientMapErrorCount += 1;
            if (transientMapErrorCount >= 3) propsRef.current.onEngineStatus('error');
          }
        });
        loadTimeout = window.setTimeout(() => {
          if (map && !map.isStyleLoaded()) propsRef.current.onEngineStatus('error');
        }, 12_000);

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            if (container.clientWidth > 0 && container.clientHeight > 0) map?.resize();
          });
          resizeObserver.observe(container);
        }
      } catch {
        propsRef.current.onEngineStatus('error');
      }
    }).catch(() => {
      if (!disposed) propsRef.current.onEngineStatus('error');
    });

    return () => {
      disposed = true;
      styleGenerationRef.current += 1;
      if (loadTimeout !== undefined) window.clearTimeout(loadTimeout);
      resizeObserver?.disconnect();
      if (propsRef.current.mapRef.current) propsRef.current.mapRef.current = null;
      searchMarkerRef.current?.remove();
      searchMarkerRef.current = null;
      userLocationMarkerRef.current?.remove();
      userLocationMarkerRef.current = null;
      syncSearchMarkerRef.current = null;
      syncUserLocationMarkerRef.current = null;
      map?.remove();
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) updateSourceData(map, props);
    syncSearchMarkerRef.current?.();
    syncUserLocationMarkerRef.current?.();
  }, [
    props.visiblePlaces,
    props.pinnedMapLocations,
    props.routeCoordinates,
    props.trackingTrailCoordinates,
    props.trackingStartPoint?.[0],
    props.trackingStartPoint?.[1],
    props.trackingStartLabel,
    props.routeColor,
    props.travelMode,
    props.location,
    props.livePosition,
    props.liveHeading,
    props.trackingEnabled,
    props.locationAccuracy,
    props.originLabel,
    props.originPlaceId,
    props.clickedMapLocation,
    props.selectedGeocodedLocation,
    props.destinationMarker?.id,
    props.destinationMarker?.name,
    props.destinationMarker?.category,
    props.destinationMarker?.position[0],
    props.destinationMarker?.position[1],
    props.categoryColors,
    props.categorySymbols,
    props.userLocationSymbol,
    props.routeOriginSymbol,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (styleUrlRef.current !== props.styleUrl) {
      styleUrlRef.current = props.styleUrl;
      props.onEngineStatus('loading');
      map.setStyle(props.styleUrl || 'mapbox://styles/mapbox/standard');
      return;
    }
    if (!map.isStyleLoaded()) return;
    apply3DOptions(map, props);
  }, [props.styleUrl, props.theme, props.show3DBuildings, props.show3DTerrain]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setMaxBounds(toMapboxBounds(props.maxBounds));
    map.setMinZoom(props.minZoom);
  }, [props.maxBounds, props.minZoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    try {
      map.setLanguage(getMapLanguage(props.locale));
    } catch {
      // Keep the current labels if the selected Studio style has no translatable labels.
    }
  }, [props.locale]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = props.manualPick ? 'crosshair' : '';
  }, [props.manualPick]);

  return <div
    ref={containerRef}
    className={`bangkok-map__mapbox-gl${props.manualPick ? ' bangkok-map__pick-mode' : ''}`}
    data-testid="mapbox-gl-canvas"
    aria-label="Interactive Bangkok map"
  />;
}
