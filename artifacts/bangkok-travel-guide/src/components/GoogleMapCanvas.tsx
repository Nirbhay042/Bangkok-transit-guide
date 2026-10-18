/// <reference types="google.maps" />

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { AlertCircle, LoaderCircle } from 'lucide-react';
import type { BangkokMapPlace, MapCategory } from '../data/bangkok-map';
import type { GeocodedBangkokLocation } from '../lib/bangkok-geocoder';
import { createDashboardMapController, type DashboardMapController, type MapBounds, type MapPoint } from '../lib/dashboard-map-controller';

type MapView = 'street' | 'satellite';
type ClickedLocation = {
  position: MapPoint;
  name: string;
  address?: string;
  imageUrl?: string;
  loading: boolean;
};

type Props = {
  mapRef: MutableRefObject<DashboardMapController | null>;
  locale: string;
  mapView: MapView;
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
  originLabel: string;
  clickedMapLocation: ClickedLocation | null;
  selectedGeocodedLocation: GeocodedBangkokLocation | null;
  manualPick: boolean;
  categoryColors: Record<MapCategory, string>;
  categorySymbols: Record<MapCategory, string>;
  userLocationSymbol: string;
  onViewportChange(bounds: { south: number; north: number; west: number; east: number }): void;
  onSelectPlace(place: BangkokMapPlace): void;
  onMapClick(point: MapPoint): void;
  onSetStartingPoint(point: MapPoint, label: string): void;
};

type GoogleMapsWindow = Window & {
  __bangkokTravelMapReady?: () => void;
  gm_authFailure?: () => void;
};

let googleMapsPromise: Promise<typeof google.maps> | null = null;

function mapLanguage(locale: string) {
  const normalized = locale.toLowerCase();
  if (normalized.startsWith('zh-tw')) return 'zh-TW';
  if (normalized.startsWith('zh-cn')) return 'zh-CN';
  return normalized.split('-')[0] || 'en';
}

function loadGoogleMaps(language: string): Promise<typeof google.maps> {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key) return Promise.reject(new Error('Google Maps API key is missing.'));
  if (typeof google !== 'undefined' && google.maps?.Map) return Promise.resolve(google.maps);
  if (googleMapsPromise) return googleMapsPromise;

  const mapsWindow = window as GoogleMapsWindow;
  googleMapsPromise = new Promise<typeof google.maps>((resolve, reject) => {
    const callbackName = '__bangkokTravelMapReady';
    const script = document.createElement('script');
    mapsWindow[callbackName] = () => {
      delete mapsWindow[callbackName];
      if (typeof google !== 'undefined' && google.maps?.Map) resolve(google.maps);
      else reject(new Error('Google Maps could not load. Check the API key and website domain restrictions.'));
    };
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&language=${encodeURIComponent(language)}&callback=${callbackName}`;
    script.onerror = () => {
      delete mapsWindow[callbackName];
      googleMapsPromise = null;
      reject(new Error('Google Maps could not load. Check the API key and website domain restrictions.'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    googleMapsPromise = null;
    throw error;
  });
  return googleMapsPromise!;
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

function createPinIcon(
  maps: typeof google.maps,
  color: string,
  symbol?: string,
  size = 34,
): google.maps.Icon {
  const innerSvg = symbol
    ?.replace(/<svg\b[^>]*>/i, '')
    .replace(/<\/svg>/i, '')
    .replaceAll('currentColor', '#fff');
  const glyph = innerSvg
    ? `<svg x="8" y="7" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${innerSvg}</svg>`
    : '<circle cx="17" cy="17" r="6" fill="#fff"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 42"><path d="M17 1C8.2 1 1 8.2 1 17c0 11 16 24 16 24s16-13 16-24C33 8.2 25.8 1 17 1Z" fill="${color}" stroke="#fff" stroke-width="2"/>${glyph}</svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(size, Math.round(size * 1.24)),
    anchor: new maps.Point(size / 2, Math.round(size * 1.2)),
  };
}

function textNode(tag: 'span' | 'strong' | 'p' | 'small', text: string, className?: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function placeInfoContent(place: BangkokMapPlace): HTMLElement {
  const root = document.createElement('div');
  root.className = 'bangkok-map__google-popup';
  const image = safeImageUrl(place.imageUrl);
  if (image) {
    const photo = document.createElement('img');
    photo.src = image;
    photo.alt = place.imageAlt || place.name;
    photo.loading = 'lazy';
    root.append(photo);
  }
  root.append(textNode('span', place.category, 'bangkok-map__popup-category'));
  root.append(textNode('strong', place.name));
  if (place.description) root.append(textNode('p', place.description));
  if (place.address) root.append(textNode('small', place.address));
  return root;
}

function simpleInfoContent(category: string, name: string, description?: string, imageUrl?: string): HTMLElement {
  const root = document.createElement('div');
  root.className = 'bangkok-map__google-popup';
  const image = safeImageUrl(imageUrl);
  if (image) {
    const photo = document.createElement('img');
    photo.src = image;
    photo.alt = name;
    photo.loading = 'lazy';
    root.append(photo);
  }
  root.append(textNode('span', category, 'bangkok-map__popup-category'));
  root.append(textNode('strong', name));
  if (description) root.append(textNode('p', description));
  return root;
}

function position(point: MapPoint): google.maps.LatLngLiteral {
  return { lat: point[0], lng: point[1] };
}

export default function GoogleMapCanvas(props: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRefLocal = useRef<google.maps.Map | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [mapsApi, setMapsApi] = useState<typeof google.maps | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const mapsWindow = window as GoogleMapsWindow;
    const previousAuthFailure = mapsWindow.gm_authFailure;
    mapsWindow.gm_authFailure = () => {
      setLoadError('Google Maps rejected this key. Check API access and website restrictions.');
      previousAuthFailure?.();
    };
    loadGoogleMaps(mapLanguage(props.locale))
      .then((maps) => {
        if (!cancelled) setMapsApi(maps);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Google Maps could not load.');
      });
    return () => {
      cancelled = true;
      mapsWindow.gm_authFailure = previousAuthFailure;
    };
  }, [props.locale]);

  useEffect(() => {
    if (!mapsApi || !canvasRef.current) return;
    const map = new mapsApi.Map(canvasRef.current, {
      center: { lat: 13.7563, lng: 100.5018 },
      zoom: 11,
      minZoom: props.minZoom,
      maxZoom: 20,
      mapTypeId: props.mapView === 'satellite' ? mapsApi.MapTypeId.HYBRID : mapsApi.MapTypeId.ROADMAP,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      zoomControl: true,
      gestureHandling: 'greedy',
      backgroundColor: '#e8e7dc',
    });
    mapRefLocal.current = map;
      props.mapRef.current = createDashboardMapController(map);
    const infoWindow = new mapsApi.InfoWindow();
    infoWindowRef.current = infoWindow;
    const clickListener = map.addListener('click', (event: google.maps.MapMouseEvent) => {
      if (!event.latLng) return;
      propsRef.current.onMapClick([event.latLng.lat(), event.latLng.lng()]);
    });
    const updateBounds = () => {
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
    };
    const idleListener = map.addListener('idle', updateBounds);
    const resizeObserver = new ResizeObserver(() => mapsApi.event.trigger(map, 'resize'));
    resizeObserver.observe(canvasRef.current);
    updateBounds();
    return () => {
      clickListener.remove();
      idleListener.remove();
      resizeObserver.disconnect();
      infoWindow.close();
      props.mapRef.current = null;
      mapRefLocal.current = null;
      infoWindowRef.current = null;
    };
  }, [mapsApi, props.mapRef]);

  useEffect(() => {
    if (!mapsApi || !mapRefLocal.current) return;
    mapRefLocal.current.setMapTypeId(props.mapView === 'satellite' ? mapsApi.MapTypeId.HYBRID : mapsApi.MapTypeId.ROADMAP);
  }, [mapsApi, props.mapView]);

  useEffect(() => {
    props.mapRef.current?.setMaxBounds(props.maxBounds);
    props.mapRef.current?.setMinZoom(props.minZoom);
  }, [props.mapRef, props.maxBounds, props.minZoom, mapsApi]);

  useEffect(() => {
    const map = mapRefLocal.current;
    if (!mapsApi || !map || !infoWindowRef.current) return;
    const markers = props.visiblePlaces.map((place) => {
      const marker = new mapsApi.Marker({
        map,
        position: position(place.position),
        title: place.name,
        icon: createPinIcon(mapsApi, props.categoryColors[place.category], props.categorySymbols[place.category]),
        label: props.mapView === 'satellite'
          ? { text: place.name, className: 'bangkok-map__google-marker-label' }
          : undefined,
        optimized: true,
      });
      marker.addListener('click', () => {
        propsRef.current.onSelectPlace(place);
        infoWindowRef.current?.setContent(placeInfoContent(place));
        infoWindowRef.current?.open({ map, anchor: marker });
      });
      return marker;
    });
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [mapsApi, props.visiblePlaces, props.categoryColors, props.categorySymbols, props.mapView]);

  useEffect(() => {
    const map = mapRefLocal.current;
    if (!mapsApi || !map || !infoWindowRef.current) return;
    let marker: google.maps.Marker | null = null;
    if (props.clickedMapLocation) {
      const clicked = props.clickedMapLocation;
      marker = new mapsApi.Marker({
        map,
        position: position(clicked.position),
        title: clicked.name,
        icon: createPinIcon(mapsApi, '#db2777', undefined, 29),
        label: { text: clicked.name, className: 'bangkok-map__google-marker-label' },
        zIndex: 1200,
      });
      marker.addListener('click', () => {
        const content = simpleInfoContent('OpenStreetMap location', clicked.name, clicked.address || (clicked.loading ? 'Looking up this location…' : ''));
        const startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.className = 'bangkok-map__google-popup-action';
        startButton.textContent = 'Use as starting point';
        startButton.addEventListener('click', () => propsRef.current.onSetStartingPoint(clicked.position, clicked.name));
        content.append(startButton);
        infoWindowRef.current?.setContent(content);
        infoWindowRef.current?.open({ map, anchor: marker });
      });
      infoWindowRef.current.setContent(simpleInfoContent(
        'OpenStreetMap location',
        clicked.name,
        clicked.address || (clicked.loading ? 'Looking up this location…' : ''),
        clicked.imageUrl,
      ));
      infoWindowRef.current.open({ map, anchor: marker });
    }
    return () => marker?.setMap(null);
  }, [mapsApi, props.clickedMapLocation]);

  useEffect(() => {
    const map = mapRefLocal.current;
    if (!mapsApi || !map || !infoWindowRef.current || !props.selectedGeocodedLocation) return;
    const selected = props.selectedGeocodedLocation;
    const selectedCategory = props.categoryColors[selected.category as MapCategory]
      ? selected.category as MapCategory
      : null;
    const marker = new mapsApi.Marker({
      map,
      position: position(selected.position),
      title: selected.name,
      icon: createPinIcon(
        mapsApi,
        selectedCategory ? props.categoryColors[selectedCategory] : '#db2777',
        selectedCategory ? props.categorySymbols[selectedCategory] : undefined,
        37,
      ),
      label: { text: selected.name, className: 'bangkok-map__google-marker-label' },
      zIndex: 1100,
    });
    marker.addListener('click', () => {
      infoWindowRef.current?.setContent(simpleInfoContent(
        selected.category === 'Hotels' ? 'Hotels' : 'OpenStreetMap location',
        selected.name,
        selected.description || selected.address,
        selected.imageUrl,
      ));
      infoWindowRef.current?.open({ map, anchor: marker });
    });
    infoWindowRef.current.setContent(simpleInfoContent(
      selected.category === 'Hotels' ? 'Hotels' : 'OpenStreetMap location',
      selected.name,
      selected.description || selected.address,
      selected.imageUrl,
    ));
    infoWindowRef.current.open({ map, anchor: marker });
    return () => marker.setMap(null);
  }, [mapsApi, props.selectedGeocodedLocation, props.categoryColors, props.categorySymbols]);

  useEffect(() => {
    const map = mapRefLocal.current;
    if (!mapsApi || !map) return;
    const origin = props.trackingEnabled && props.livePosition ? props.livePosition : props.location;
    if (!origin) return;
    const marker = new mapsApi.Marker({
      map,
      position: position(origin),
      title: props.originLabel,
      icon: createPinIcon(mapsApi, '#397cb2', props.userLocationSymbol, 38),
      label: props.mapView === 'satellite'
        ? { text: props.originLabel, className: 'bangkok-map__google-marker-label' }
        : undefined,
      zIndex: 1300,
    });
    marker.addListener('click', () => {
      infoWindowRef.current?.setContent(simpleInfoContent(
        props.trackingEnabled ? 'Live location' : 'Route start',
        props.originLabel || 'Your location',
        `${origin[0].toFixed(5)}, ${origin[1].toFixed(5)}`,
      ));
      infoWindowRef.current?.open({ map, anchor: marker });
    });
    const accuracyCircle = props.locationAccuracy !== null
      ? new mapsApi.Circle({
        map,
        center: position(origin),
        radius: Math.max(5, props.locationAccuracy),
        strokeColor: '#397cb2',
        strokeOpacity: 0.72,
        strokeWeight: 1,
        fillColor: '#397cb2',
        fillOpacity: 0.12,
        clickable: false,
        zIndex: 2,
      })
      : null;
    const trackingCircle = props.trackingEnabled
      ? new mapsApi.Circle({
        map,
        center: position(origin),
        radius: 22,
        strokeColor: '#397cb2',
        strokeOpacity: 0.8,
        strokeWeight: 2,
        fillColor: '#397cb2',
        fillOpacity: 0.18,
        clickable: false,
        zIndex: 3,
      })
      : null;
    return () => {
      marker.setMap(null);
      accuracyCircle?.setMap(null);
      trackingCircle?.setMap(null);
    };
  }, [mapsApi, props.location, props.livePosition, props.trackingEnabled, props.locationAccuracy, props.originLabel, props.userLocationSymbol, props.mapView]);

  useEffect(() => {
    const map = mapRefLocal.current;
    if (!mapsApi || !map || !props.routeCoordinates?.length || props.travelMode === 'transit') return;
    const path = props.routeCoordinates.map(position);
    const casing = new mapsApi.Polyline({
      map,
      path,
      strokeColor: '#111827',
      strokeOpacity: 0.92,
      strokeWeight: 11,
      clickable: false,
      zIndex: 20,
    });
    const outline = new mapsApi.Polyline({
      map,
      path,
      strokeColor: '#fff',
      strokeOpacity: 1,
      strokeWeight: 7,
      clickable: false,
      zIndex: 21,
    });
    const line = new mapsApi.Polyline({
      map,
      path,
      strokeColor: props.routeColor,
      strokeOpacity: 1,
      strokeWeight: 4,
      clickable: false,
      zIndex: 22,
    });
    return () => {
      casing.setMap(null);
      outline.setMap(null);
      line.setMap(null);
    };
  }, [mapsApi, props.routeCoordinates, props.routeColor, props.travelMode]);

  useEffect(() => {
    if (!props.manualPick || !mapRefLocal.current) return;
    const element = mapRefLocal.current.getDiv();
    element.classList.add('bangkok-map__google-pick-mode');
    return () => element.classList.remove('bangkok-map__google-pick-mode');
  }, [props.manualPick, mapsApi]);

  return (
    <>
      <div className="bangkok-map__google-canvas" ref={canvasRef} data-testid="google-map-canvas" />
      {!mapsApi && !loadError && <div className="bangkok-map__google-loading" role="status" data-testid="status-google-map-loading"><LoaderCircle size={18} className="spin" />Loading Google Map…</div>}
      {loadError && <div className="bangkok-map__google-error" role="alert" data-testid="status-google-map-error"><AlertCircle size={18} /><span>{loadError}</span></div>}
    </>
  );
}
