import { MarkerClusterer } from '@googlemaps/markerclusterer';
import { useEffect, useRef, useState } from 'react';
import type { AppLocale } from '../i18n/LanguageProvider';
import type { MapCategory } from '../data/bangkok-map';
import {
  HOTEL_DESTINATION_MARKER_SVG,
  PINNED_MAP_LOCATION_MARKER_SVG,
  SEARCH_RESULT_MARKER_SVG,
  TRACKING_START_MARKER_SVG,
} from '../lib/map-marker-icons';
import { createGoogleMapsDashboardMapController, type DashboardMapController, type MapBounds, type MapPoint } from '../lib/dashboard-map-controller';
import { ensureGoogleMapsLoaded, GOOGLE_MAPS_AUTH_FAILURE_EVENT } from '../lib/google-maps-loader';
import type { MapCanvasProps } from './OpenStreetMapCanvas';
import type { MapTheme } from '../lib/mapbox-styles';

type Props = MapCanvasProps & {
  theme: MapTheme;
  onEngineStatus(status: 'loading' | 'ready' | 'error'): void;
  onFeatureNotice(message: string): void;
};

export type GoogleMapsEngineStatus = 'loading' | 'ready' | 'error';

const BANGKOK_CENTER: MapPoint = [13.7563, 100.5018];
const GOOGLE_MAP_LANGUAGE: Partial<Record<AppLocale, string>> = {
  th: 'th',
  'zh-CN': 'zh-CN',
  hi: 'hi',
  ru: 'ru',
  vi: 'vi',
  ko: 'ko',
  'zh-TW': 'zh-TW',
  id: 'id',
  ja: 'ja',
  'en-GB': 'en',
  de: 'de',
};

function validPoint(point: MapPoint | null | undefined): point is MapPoint {
  return Boolean(point
    && Number.isFinite(point[0])
    && Number.isFinite(point[1])
    && point[0] >= -90 && point[0] <= 90
    && point[1] >= -180 && point[1] <= 180);
}

function toLatLng(point: MapPoint): google.maps.LatLngLiteral {
  return { lat: point[0], lng: point[1] };
}

function toBounds(bounds: MapBounds): google.maps.LatLngBoundsLiteral {
  return {
    south: bounds[0][0],
    west: bounds[0][1],
    north: bounds[1][0],
    east: bounds[1][1],
  };
}

function mapTypeForTheme(theme: MapTheme): google.maps.MapTypeId {
  if (theme === 'satellite') return google.maps.MapTypeId.HYBRID;
  if (theme === 'custom') return google.maps.MapTypeId.TERRAIN;
  return google.maps.MapTypeId.ROADMAP;
}

function stylesForTheme(theme: MapTheme): google.maps.MapTypeStyle[] | undefined {
  if (theme === 'dark') {
    return [
      { elementType: 'geometry', stylers: [{ color: '#21242b' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#d8deea' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#21242b' }] },
      { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#555b67' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#3b414d' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#131b2b' }] },
    ];
  }
  if (theme === 'light') {
    return [
      { elementType: 'geometry', stylers: [{ color: '#f1f4f8' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#48556a' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9d9eb' }] },
    ];
  }
  return undefined;
}

function safeColor(value: string): string {
  return /^#[\da-f]{3,8}$/i.test(value) ? value : '#7045dc';
}

function markerSvg(color: string, symbol?: string): string {
  const body = symbol
    ?.replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '')
    .replaceAll('currentColor', '#fff')
    .replaceAll('stroke-width="1.8"', 'stroke-width="2"')
    ?? '<circle cx="12" cy="12" r="5" fill="none" stroke="#fff" stroke-width="2"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80">
    <defs><filter id="shadow" x="-20%" y="-15%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#172b48" flood-opacity=".32"/></filter></defs>
    <path d="M36 77S7 44 7 30a29 29 0 1 1 58 0C65 44 36 77 36 77Z" fill="${safeColor(color)}" stroke="#fff" stroke-width="3" filter="url(#shadow)"/>
    <circle cx="36" cy="30" r="21" fill="${safeColor(color)}"/>
    <g transform="translate(24 18)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g>
  </svg>`;
}

function svgIcon(
  maps: typeof google.maps,
  svg: string,
  width = 45,
  height = 52,
): google.maps.Icon {
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(width, height),
    anchor: new maps.Point(width / 2, height - 3),
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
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

function makeInfoContent(options: {
  category: string;
  name: string;
  address?: string;
  description?: string;
  imageUrl?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  onDirections?: () => void;
}): HTMLElement {
  const root = document.createElement('div');
  root.className = 'bangkok-map__popup';
  const imageUrl = safeImageUrl(options.imageUrl);
  if (imageUrl) {
    const image = document.createElement('img');
    image.className = 'bangkok-map__popup-image';
    image.src = imageUrl;
    image.alt = options.name;
    image.loading = 'lazy';
    root.appendChild(image);
  }
  const attribution = [options.imageCredit, options.imageSource, options.imageLicense].filter(Boolean).join(' · ');
  if (attribution) {
    const credit = document.createElement('small');
    credit.className = 'bangkok-map__popup-attribution';
    const licenseUrl = safeImageUrl(options.imageLicenseUrl);
    if (licenseUrl) {
      const link = document.createElement('a');
      link.href = licenseUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = attribution;
      credit.appendChild(link);
    } else {
      credit.textContent = attribution;
    }
    root.appendChild(credit);
  }
  const category = document.createElement('span');
  category.className = 'bangkok-map__popup-category';
  category.textContent = options.category;
  root.appendChild(category);
  const title = document.createElement('strong');
  title.textContent = options.name;
  root.appendChild(title);
  const detail = options.description || options.address;
  if (detail) {
    const paragraph = document.createElement('p');
    paragraph.textContent = detail;
    root.appendChild(paragraph);
  }
  if (options.onDirections) {
    const actions = document.createElement('div');
    actions.className = 'bangkok-map__popup-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Directions';
    button.addEventListener('click', options.onDirections);
    actions.appendChild(button);
    root.appendChild(actions);
  }
  return root;
}

function createHtmlOverlayClass() {
  return class GoogleHtmlOverlay extends google.maps.OverlayView {
    private position: google.maps.LatLng;
    private readonly element: HTMLSpanElement;

    constructor(map: google.maps.Map, position: MapPoint, symbol: string, tracking: boolean, heading: number | null) {
      super();
      this.position = new google.maps.LatLng(position[0], position[1]);
      this.element = document.createElement('span');
      this.element.className = 'bangkok-map__google-user-overlay';
      this.element.setAttribute('role', 'img');
      this.element.setAttribute('aria-label', tracking ? 'Your live location' : 'Your location');
      const marker = document.createElement('span');
      marker.className = `bangkok-map__user-location-mapbox${tracking ? ' is-live' : ''}`;
      const image = document.createElement('img');
      image.src = symbol;
      image.alt = '';
      image.draggable = false;
      marker.appendChild(image);
      const direction = document.createElement('span');
      direction.className = 'bangkok-map__user-location-heading';
      direction.setAttribute('aria-hidden', 'true');
      direction.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2 21 22l-9-5-9 5 9-20Z"/></svg>';
      direction.hidden = !tracking || heading === null;
      if (heading !== null) direction.style.setProperty('--heading-angle', `${heading}deg`);
      marker.appendChild(direction);
      this.element.appendChild(marker);
      this.setMap(map);
    }

    update(position: MapPoint, symbol: string, tracking: boolean, heading: number | null) {
      this.position = new google.maps.LatLng(position[0], position[1]);
      const marker = this.element.firstElementChild as HTMLSpanElement | null;
      const image = marker?.querySelector('img');
      if (image && image.src !== symbol) image.src = symbol;
      marker?.classList.toggle('is-live', tracking);
      const direction = marker?.querySelector<HTMLElement>('.bangkok-map__user-location-heading');
      if (direction) {
        direction.hidden = !tracking || heading === null;
        if (heading !== null) direction.style.setProperty('--heading-angle', `${heading}deg`);
      }
      this.draw();
    }

    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(this.element);
    }

    draw() {
      const pixel = this.getProjection()?.fromLatLngToDivPixel(this.position);
      if (!pixel) return;
      this.element.style.left = `${pixel.x}px`;
      this.element.style.top = `${pixel.y}px`;
    }

    onRemove() {
      this.element.remove();
    }
  };
}

export default function GoogleMapsDashboardCanvas(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [canvasStatus, setCanvasStatus] = useState<GoogleMapsEngineStatus>('loading');
  const [canvasErrorMessage, setCanvasErrorMessage] = useState('');
  const mapRef = useRef<google.maps.Map | null>(null);
  const mapsRef = useRef<typeof google.maps | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const clustererRef = useRef<MarkerClusterer | null>(null);
  const placeMarkersRef = useRef<google.maps.Marker[]>([]);
  const specialMarkersRef = useRef<google.maps.Marker[]>([]);
  const linesRef = useRef<google.maps.Polyline[]>([]);
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const userOverlayRef = useRef<google.maps.OverlayView | null>(null);
  const syncRef = useRef<() => void>(() => {});

  const syncMapFeatures = () => {
    const map = mapRef.current;
    const maps = mapsRef.current;
    if (!map || !maps) return;
    const current = propsRef.current;

    clustererRef.current?.clearMarkers();
    placeMarkersRef.current.forEach((marker) => marker.setMap(null));
    placeMarkersRef.current = [];
    specialMarkersRef.current.forEach((marker) => marker.setMap(null));
    specialMarkersRef.current = [];
    linesRef.current.forEach((line) => line.setMap(null));
    linesRef.current = [];
    circlesRef.current.forEach((circle) => circle.setMap(null));
    circlesRef.current = [];

    const places = current.visiblePlaces.filter((place) => (
      place.id !== current.destinationMarker?.id
      && current.selectedGeocodedLocation?.id !== `osm-guide-${place.id}`
      && validPoint(place.position)
    ));
    placeMarkersRef.current = places.map((place) => {
      const marker = new maps.Marker({
        map,
        position: toLatLng(place.position),
        title: place.name,
        icon: svgIcon(maps, markerSvg(current.categoryColors[place.category], current.categorySymbols[place.category])),
        zIndex: 20,
      });
      marker.addListener('click', () => {
        propsRef.current.onSelectPlace(place);
        infoWindowRef.current?.setContent(makeInfoContent({
          category: place.category,
          name: place.name,
          address: place.address,
          description: place.description,
          imageUrl: place.imageUrl,
        }));
        infoWindowRef.current?.open({ map, anchor: marker });
      });
      return marker;
    });
    if (placeMarkersRef.current.length) {
      if (!clustererRef.current) {
        clustererRef.current = new MarkerClusterer({
          map,
          renderer: {
            render: ({ count, position }) => new maps.Marker({
              position,
              zIndex: 1000 + count,
              label: { text: String(count), color: '#fff', fontWeight: '700', fontSize: '12px' },
              icon: {
                path: maps.SymbolPath.CIRCLE,
                fillColor: '#245bc5',
                fillOpacity: 0.96,
                strokeColor: '#fff',
                strokeWeight: 3,
                scale: Math.min(25, Math.max(18, 13 + count / 4)),
              },
            }),
          },
        });
      }
      clustererRef.current.addMarkers(placeMarkersRef.current);
    }

    const addMarker = (
      position: MapPoint,
      name: string,
      icon: google.maps.Icon,
      zIndex: number,
      onClick?: (marker: google.maps.Marker) => void,
    ) => {
      if (!validPoint(position)) return null;
      const marker = new maps.Marker({
        map,
        position: toLatLng(position),
        title: name,
        icon,
        zIndex,
      });
      if (onClick) marker.addListener('click', () => onClick(marker));
      specialMarkersRef.current.push(marker);
      return marker;
    };

    const showLocationInfo = (
      marker: google.maps.Marker | null,
      details: {
        category: string;
        name: string;
        address?: string;
        description?: string;
        imageUrl?: string;
        imageCredit?: string;
        imageSource?: string;
        imageLicense?: string;
        imageLicenseUrl?: string;
        directionPoint?: MapPoint;
        directionCategory?: string;
      },
    ) => {
      if (!marker) return;
      infoWindowRef.current?.setContent(makeInfoContent({
        ...details,
        onDirections: details.directionPoint
          ? () => propsRef.current.onRequestDirections(
            details.directionPoint!,
            details.name,
            details.directionCategory ?? details.category,
            details.address,
          )
          : undefined,
      }));
      infoWindowRef.current?.open({ map, anchor: marker });
    };

    const activeOrigin = current.trackingEnabled ? current.livePosition : current.location;
    const hasManualOrigin = Boolean(activeOrigin && !current.trackingEnabled && current.originPlaceId !== 'current');
    if (validPoint(activeOrigin)) {
      if (current.originPlaceId === 'current') {
        if (!userOverlayRef.current) {
          const Overlay = createHtmlOverlayClass();
          userOverlayRef.current = new Overlay(map, activeOrigin, current.userLocationSymbol, current.trackingEnabled, current.liveHeading);
        } else {
          (userOverlayRef.current as google.maps.OverlayView & {
            update?: (position: MapPoint, symbol: string, tracking: boolean, heading: number | null) => void;
          }).update?.(activeOrigin, current.userLocationSymbol, current.trackingEnabled, current.liveHeading);
        }
      } else {
        userOverlayRef.current?.setMap(null);
        userOverlayRef.current = null;
        const userMarker = addMarker(activeOrigin, current.originLabel || 'Route start',
          svgIcon(maps, markerSvg('#d97706', current.routeOriginSymbol)), 3000);
        if (userMarker) userMarker.addListener('click', () => showLocationInfo(userMarker, {
          category: current.trackingEnabled ? 'Live location' : 'Route start',
          name: current.originLabel || 'Your location',
          address: `${activeOrigin[0].toFixed(5)}, ${activeOrigin[1].toFixed(5)}${current.locationAccuracy !== null ? ` · ±${Math.round(current.locationAccuracy)} m` : ''}`,
        }));
      }

      if (current.locationAccuracy !== null && Number.isFinite(current.locationAccuracy)) {
        circlesRef.current.push(new maps.Circle({
          map,
          center: toLatLng(activeOrigin),
          radius: Math.max(5, current.locationAccuracy),
          strokeColor: '#397cb2',
          strokeOpacity: 0.72,
          strokeWeight: 1,
          fillColor: '#397cb2',
          fillOpacity: 0.12,
          clickable: false,
        }));
      }
      if (current.trackingEnabled) {
        circlesRef.current.push(new maps.Circle({
          map,
          center: toLatLng(activeOrigin),
          radius: 22,
          strokeColor: '#397cb2',
          strokeOpacity: 0.8,
          strokeWeight: 2,
          fillColor: '#397cb2',
          fillOpacity: 0.18,
          clickable: false,
        }));
      }
    } else {
      userOverlayRef.current?.setMap(null);
      userOverlayRef.current = null;
    }

    for (const pin of current.pinnedMapLocations) {
      const position: MapPoint = [pin.latitude, pin.longitude];
      const marker = addMarker(position, `Pinned location: ${pin.name}`, svgIcon(maps, PINNED_MAP_LOCATION_MARKER_SVG), 1200,
        (activeMarker) => {
          propsRef.current.onSelectPinnedLocation(pin);
          showLocationInfo(activeMarker, {
            category: pin.category,
            name: pin.name,
            address: pin.address,
            directionPoint: position,
          });
        });
      void marker;
    }

    const selectedLocation = current.selectedGeocodedLocation;
    const selectedIsManualOrigin = Boolean(
      selectedLocation && hasManualOrigin
      && selectedLocation.position[0] === activeOrigin?.[0]
      && selectedLocation.position[1] === activeOrigin?.[1],
    );
    const selectedIsPinned = Boolean(selectedLocation
      && current.pinnedMapLocations.some((pin) => pin.locationId === selectedLocation.id));
    const selectedIsTrackingStart = Boolean(selectedLocation && current.trackingStartPoint
      && selectedLocation.position[0] === current.trackingStartPoint[0]
      && selectedLocation.position[1] === current.trackingStartPoint[1]);
    const selectedIsHotel = Boolean(selectedLocation?.id.startsWith('guide-destination:')
      && selectedLocation.category === 'Hotels');
    const selectedIsRestaurant = Boolean(selectedLocation?.id.startsWith('food-map:')
      && selectedLocation.category === 'Restaurants');
    const selectedIsWorldwide = Boolean(selectedLocation?.id.startsWith('osm-'));
    const destination = current.destinationMarker;
    const selectedIsDestination = Boolean(destination && selectedLocation?.id === destination.id);
    const destinationHasSpecialSelectedPin = Boolean(destination && selectedLocation?.id === destination.id
      && (selectedIsWorldwide || selectedIsHotel || selectedIsRestaurant));

    if (current.clickedMapLocation && validPoint(current.clickedMapLocation.position)
      && !(selectedLocation
        && current.clickedMapLocation.name === selectedLocation.name
        && current.clickedMapLocation.position[0] === selectedLocation.position[0]
        && current.clickedMapLocation.position[1] === selectedLocation.position[1])) {
      const marker = addMarker(current.clickedMapLocation.position, current.clickedMapLocation.name,
        svgIcon(maps, SEARCH_RESULT_MARKER_SVG), 1800,
        (activeMarker) => showLocationInfo(activeMarker, {
          category: 'OpenStreetMap location',
          name: current.clickedMapLocation!.name,
          address: current.clickedMapLocation!.address,
          imageUrl: current.clickedMapLocation!.imageUrl,
          directionPoint: current.clickedMapLocation!.position,
          directionCategory: 'Attractions',
        }));
      void marker;
    }

    if (selectedLocation && validPoint(selectedLocation.position)
      && !selectedIsManualOrigin && !selectedIsPinned && !selectedIsTrackingStart) {
      const iconSvg = selectedIsHotel ? HOTEL_DESTINATION_MARKER_SVG
        : selectedIsWorldwide ? SEARCH_RESULT_MARKER_SVG
          : selectedIsRestaurant ? markerSvg('#ffc333', current.categorySymbols.Restaurants)
            : selectedIsDestination && !destinationHasSpecialSelectedPin ? TRACKING_START_MARKER_SVG
              : markerSvg(current.categoryColors[selectedLocation.category as MapCategory] || '#db2777',
                current.categorySymbols[selectedLocation.category as MapCategory]);
      const marker = addMarker(selectedLocation.position, selectedLocation.name, svgIcon(maps, iconSvg), 2000,
        (activeMarker) => showLocationInfo(activeMarker, {
          category: selectedLocation.category,
          name: selectedLocation.name,
          address: selectedLocation.description || selectedLocation.address,
          imageUrl: selectedLocation.imageUrl,
          imageCredit: selectedLocation.imageCredit,
          imageSource: selectedLocation.imageSource,
          imageLicense: selectedLocation.imageLicense,
          imageLicenseUrl: selectedLocation.imageLicenseUrl,
          directionPoint: selectedLocation.position,
        }));
      void marker;
    }

    if (destination && validPoint(destination.position) && !selectedIsDestination && !destinationHasSpecialSelectedPin) {
      const marker = addMarker(destination.position, destination.name, svgIcon(maps, TRACKING_START_MARKER_SVG), 2200,
        (activeMarker) => showLocationInfo(activeMarker, {
          category: destination.category,
          name: destination.name,
          directionPoint: destination.position,
        }));
      void marker;
    }

    if (current.trackingStartPoint && validPoint(current.trackingStartPoint)) {
      addMarker(current.trackingStartPoint, `START · ${current.trackingStartLabel || 'Selected point'}`,
        svgIcon(maps, TRACKING_START_MARKER_SVG), 2400);
    }

    if (current.trackingTrailCoordinates.length > 1) {
      linesRef.current.push(new maps.Polyline({
        map,
        path: current.trackingTrailCoordinates.map(toLatLng),
        strokeColor: '#10243b',
        strokeOpacity: 0.65,
        strokeWeight: 9,
        clickable: false,
      }));
      linesRef.current.push(new maps.Polyline({
        map,
        path: current.trackingTrailCoordinates.map(toLatLng),
        strokeColor: '#08a8d5',
        strokeOpacity: 0.95,
        strokeWeight: 5,
        clickable: false,
      }));
    }
    if (current.routeCoordinates && current.routeCoordinates.length > 1) {
      linesRef.current.push(new maps.Polyline({
        map,
        path: current.routeCoordinates.map(toLatLng),
        strokeColor: '#111827',
        strokeOpacity: 0.92,
        strokeWeight: 11,
        clickable: false,
      }));
      linesRef.current.push(new maps.Polyline({
        map,
        path: current.routeCoordinates.map(toLatLng),
        strokeColor: '#fff',
        strokeOpacity: 1,
        strokeWeight: 7,
        clickable: false,
      }));
      linesRef.current.push(new maps.Polyline({
        map,
        path: current.routeCoordinates.map(toLatLng),
        strokeColor: current.routeColor,
        strokeOpacity: 1,
        strokeWeight: 4,
        clickable: false,
      }));
    }
  };
  syncRef.current = syncMapFeatures;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let readyTimeout = 0;
    let authFailed = false;
    let mapClickListener: google.maps.MapsEventListener | null = null;
    let viewportListener: google.maps.MapsEventListener | null = null;
    const showError = (message: string) => {
      if (disposed) return;
      setCanvasErrorMessage(message);
      setCanvasStatus('error');
      propsRef.current.onEngineStatus('error');
      propsRef.current.onFeatureNotice(message);
    };
    const handleAuthFailure = () => {
      authFailed = true;
      showError('Google rejected this Maps key. Allow this site’s HTTPS referrer and permit Maps JavaScript API, Geocoding API, and Routes API in the key restrictions, then reload.');
    };
    window.addEventListener(GOOGLE_MAPS_AUTH_FAILURE_EVENT, handleAuthFailure);
    if (window.__bangkokTransitGuideGoogleMapsAuthFailed) handleAuthFailure();
    const ready = () => {
      if (disposed || authFailed) return;
      window.clearTimeout(readyTimeout);
      setCanvasErrorMessage('');
      setCanvasStatus('ready');
      propsRef.current.onEngineStatus('ready');
      propsRef.current.onFeatureNotice('');
    };

    setCanvasStatus('loading');
    setCanvasErrorMessage('');
    propsRef.current.onEngineStatus('loading');
    void (async () => {
      try {
        await ensureGoogleMapsLoaded(GOOGLE_MAP_LANGUAGE[propsRef.current.locale] ?? 'en');
        if (disposed || authFailed || window.__bangkokTransitGuideGoogleMapsAuthFailed) return;
        await google.maps.importLibrary('maps');
        if (disposed || authFailed || window.__bangkokTransitGuideGoogleMapsAuthFailed) return;
        const maps = google.maps;
        mapsRef.current = maps;
        const initial = propsRef.current;
        const map = new maps.Map(container, {
          center: toLatLng(BANGKOK_CENTER),
          zoom: 11,
          minZoom: initial.minZoom,
          maxZoom: 20,
          mapTypeId: mapTypeForTheme(initial.theme),
          styles: stylesForTheme(initial.theme),
          clickableIcons: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          rotateControl: true,
          gestureHandling: 'greedy',
          restriction: { latLngBounds: toBounds(initial.maxBounds), strictBounds: true },
        });
        mapRef.current = map;
        infoWindowRef.current = new maps.InfoWindow();
        initial.mapRef.current = createGoogleMapsDashboardMapController(map);
        mapClickListener = map.addListener('click', (event: google.maps.MapMouseEvent) => {
          const placeEvent = event as google.maps.MapMouseEvent & { placeId?: string };
          if (propsRef.current.manualPick) {
            if (event.latLng) propsRef.current.onSetStartingPoint([event.latLng.lat(), event.latLng.lng()], 'Selected map point');
            return;
          }
          if (!event.latLng) return;
          if (placeEvent.placeId) {
            event.stop();
            const geocoder = new maps.Geocoder();
            void geocoder.geocode({ placeId: placeEvent.placeId }).then(({ results }) => {
              if (disposed) return;
              const result = results[0];
              const point = result?.geometry.location;
              if (!result || !point) return;
              const category = result.types?.[0]?.replaceAll('_', ' ');
              propsRef.current.onMapClick([point.lat(), point.lng()], {
                name: result.formatted_address || 'Selected place',
                category,
              });
            }).catch(() => {
              propsRef.current.onMapClick([event.latLng!.lat(), event.latLng!.lng()]);
            });
            return;
          }
          propsRef.current.onMapClick([event.latLng.lat(), event.latLng.lng()]);
        });
        viewportListener = map.addListener('idle', () => {
          ready();
          const bounds = map.getBounds();
          if (!bounds) return;
          const southWest = bounds.getSouthWest();
          const northEast = bounds.getNorthEast();
          propsRef.current.onViewportChange({
            south: southWest.lat(),
            west: southWest.lng(),
            north: northEast.lat(),
            east: northEast.lng(),
          });
        });
        map.addListener('dragstart', () => infoWindowRef.current?.close());
        map.addListener('maptypeid_changed', () => ready());
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            const center = map.getCenter();
            maps.event.trigger(map, 'resize');
            if (center) map.setCenter(center);
          });
          resizeObserver.observe(container);
        }
        readyTimeout = window.setTimeout(ready, 8000);
        syncRef.current();
      } catch (error) {
        if (disposed || authFailed || window.__bangkokTransitGuideGoogleMapsAuthFailed) return;
        console.error('Google Maps could not initialize.', error);
        const message = error instanceof Error ? error.message : '';
        if (message.includes('API key is not configured')) {
          showError('Google Maps API key is missing from this app environment. Set VITE_GOOGLE_MAPS_API_KEY in Replit Secrets, then restart the web workflow.');
        } else if (/not authorized|referer|api key|billing|ApiTargetBlocked|ApiNotActivated/i.test(message)) {
          showError('Google rejected this Maps key. Allow this site’s HTTPS referrer and permit Maps JavaScript API, Geocoding API, and Routes API in the key restrictions, then reload.');
        } else {
          showError(message.includes('failed to download')
            ? message
            : 'Google Maps loaded unsuccessfully. Check the restricted key selected for this app, Maps JavaScript API, billing, and allowed website domains.');
        }
      }
    })();

    return () => {
      disposed = true;
      window.clearTimeout(readyTimeout);
      window.removeEventListener(GOOGLE_MAPS_AUTH_FAILURE_EVENT, handleAuthFailure);
      resizeObserver?.disconnect();
      mapClickListener?.remove();
      viewportListener?.remove();
      const map = mapRef.current;
      if (map) {
        google.maps.event.clearInstanceListeners(map);
        infoWindowRef.current?.close();
      }
      clustererRef.current?.clearMarkers();
      placeMarkersRef.current.forEach((marker) => marker.setMap(null));
      specialMarkersRef.current.forEach((marker) => marker.setMap(null));
      linesRef.current.forEach((line) => line.setMap(null));
      circlesRef.current.forEach((circle) => circle.setMap(null));
      userOverlayRef.current?.setMap(null);
      if (propsRef.current.mapRef.current) propsRef.current.mapRef.current = null;
      mapRef.current = null;
      mapsRef.current = null;
      infoWindowRef.current = null;
      clustererRef.current = null;
      placeMarkersRef.current = [];
      specialMarkersRef.current = [];
      linesRef.current = [];
      circlesRef.current = [];
      userOverlayRef.current = null;
      container.replaceChildren();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsRef.current;
    if (!map || !maps) return;
    map.setOptions({
      mapTypeId: mapTypeForTheme(props.theme),
      styles: stylesForTheme(props.theme),
      minZoom: props.minZoom,
      restriction: { latLngBounds: toBounds(props.maxBounds), strictBounds: true },
      draggableCursor: props.manualPick ? 'crosshair' : null,
    });
  }, [props.theme, props.minZoom, props.maxBounds, props.manualPick]);

  useEffect(() => {
    syncMapFeatures();
  }, [
    props.visiblePlaces,
    props.pinnedMapLocations,
    props.routeCoordinates,
    props.trackingTrailCoordinates,
    props.trackingStartPoint,
    props.trackingStartLabel,
    props.routeColor,
    props.travelMode,
    props.location,
    props.livePosition,
    props.liveHeading,
    props.trackingEnabled,
    props.locationAccuracy,
    props.originPlaceId,
    props.originLabel,
    props.clickedMapLocation,
    props.selectedGeocodedLocation,
    props.destinationMarker,
    props.categoryColors,
    props.categorySymbols,
    props.userLocationSymbol,
    props.routeOriginSymbol,
  ]);

  return <>
    <div
      ref={containerRef}
      className={`bangkok-map__google${props.manualPick ? ' bangkok-map__pick-mode' : ''}`}
      role="application"
      aria-label={`Google map${props.locale === 'th' ? ' Bangkok' : ' of Bangkok'}`}
      data-testid="google-maps-canvas"
    />
    {canvasStatus !== 'ready' && <div className={`bangkok-map__google-status${canvasStatus === 'error' ? ' is-error' : ''}`} role={canvasStatus === 'error' ? 'alert' : 'status'}>
      {canvasStatus === 'error'
        ? canvasErrorMessage
        : 'Loading Google Maps…'}
    </div>}
  </>;
}
