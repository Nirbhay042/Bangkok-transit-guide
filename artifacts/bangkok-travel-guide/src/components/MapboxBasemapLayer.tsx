import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { TileLayer, useMap } from 'react-leaflet';
import type { Map as MapboxGLMap } from 'mapbox-gl';
import type { AppLocale } from '../i18n/LanguageProvider';
import { getRasterTilesUrl, getRasterFallbackStyleUrl, getMapStyleUrl } from '../lib/mapbox-styles';
import 'mapbox-gl/dist/mapbox-gl.css';

type MapView = 'street' | 'satellite';
type BasemapStatus = 'loading' | 'ready' | 'fallback' | 'error';

const MAPBOX_PANE = 'bangkok-mapbox-basemap';
const MAPBOX_ATTRIBUTION = '© <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://apps.mapbox.com/feedback/" target="_blank" rel="noreferrer">Improve this map</a>';

function mapLanguage(locale: AppLocale) {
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

export default function MapboxBasemapLayer({
  locale,
  mapView,
  styleUrl,
  rasterStyleUrl,
  rasterOnly = false,
  fallbackToStreetsOnError = false,
  onStatusChange,
}: {
  locale: AppLocale;
  mapView: MapView;
  styleUrl?: string;
  rasterStyleUrl?: string;
  rasterOnly?: boolean;
  fallbackToStreetsOnError?: boolean;
  onStatusChange(status: BasemapStatus | 'style-fallback'): void;
}) {
  const leafletMap = useMap();
  const mapboxMapRef = useRef<MapboxGLMap | null>(null);
  const layerContainerRef = useRef<HTMLDivElement | null>(null);
  const initialStyle = useRef(styleUrl || getMapStyleUrl(mapView === 'satellite' ? 'satellite' : 'streets'));
  const initialLocale = useRef(locale);
  const activeStyle = useRef(styleUrl || getMapStyleUrl(mapView === 'satellite' ? 'satellite' : 'streets'));
  const latestStatusCallback = useRef(onStatusChange);
  const [mapboxReady, setMapboxReady] = useState(false);
  const [useRasterFallback, setUseRasterFallback] = useState(true);
  const [failedRasterStyleUrl, setFailedRasterStyleUrl] = useState<string | null>(null);
  const rasterTileErrorCountRef = useRef(0);
  const rasterTileSuccessCountRef = useRef(0);
  const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim() ?? '';
  const requestedRasterStyleUrl = rasterStyleUrl?.trim()
    || styleUrl?.trim()
    || getMapStyleUrl(mapView === 'satellite' ? 'satellite' : 'streets');
  const streetsRasterStyleUrl = getRasterFallbackStyleUrl('streets');
  const fallbackRasterStyleUrl = requestedRasterStyleUrl === streetsRasterStyleUrl
    ? getRasterFallbackStyleUrl('light')
    : streetsRasterStyleUrl;
  const usingFallbackStyle = fallbackToStreetsOnError
    && failedRasterStyleUrl === requestedRasterStyleUrl;

  useEffect(() => {
    rasterTileErrorCountRef.current = 0;
    rasterTileSuccessCountRef.current = 0;
  }, [requestedRasterStyleUrl, usingFallbackStyle]);

  latestStatusCallback.current = onStatusChange;

  useEffect(() => {
    let cancelled = false;
    let mapLoaded = false;
    let timeoutId: number | undefined;
    let animationFrame = 0;
    let mapboxMap: MapboxGLMap | null = null;

    setMapboxReady(false);
    setUseRasterFallback(true);
    latestStatusCallback.current(!token ? 'error' : rasterOnly ? 'fallback' : 'loading');

    const pane = leafletMap.getPane(MAPBOX_PANE) ?? leafletMap.createPane(MAPBOX_PANE);
    pane.style.zIndex = '250';
    pane.style.pointerEvents = 'none';
    pane.replaceChildren();

    const container = L.DomUtil.create('div', 'bangkok-map__mapbox-layer', pane);
    layerContainerRef.current = container;
    container.style.opacity = '0';
    container.setAttribute('aria-hidden', 'true');

    const setStatus = (status: BasemapStatus) => {
      if (!cancelled) latestStatusCallback.current(status);
    };

    const syncView = () => {
      if (!mapboxMap || cancelled || animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        if (!mapboxMap || cancelled) return;
        const center = leafletMap.getCenter();
        mapboxMap.jumpTo({
          center: [center.lng, center.lat],
          zoom: leafletMap.getZoom(),
        });
      });
    };
    const resizeMapbox = () => {
      mapboxMap?.resize();
      syncView();
    };

    const removeMapboxAndUseRaster = (status: 'fallback' | 'error') => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (mapboxMap) {
        mapboxMap.remove();
        mapboxMap = null;
        mapboxMapRef.current = null;
      }
      if (!cancelled) {
        setMapboxReady(false);
        setUseRasterFallback(true);
        setStatus(status);
      }
    };

    leafletMap.on('move zoom', syncView);
    leafletMap.on('resize', resizeMapbox);

    if (token && !rasterOnly) {
      void import('mapbox-gl').then(({ default: mapboxgl }) => {
        if (cancelled) return;
        if (!mapboxgl.supported()) {
          setMapboxReady(false);
          setUseRasterFallback(true);
          setStatus('fallback');
          return;
        }

        try {
          mapboxMap = new mapboxgl.Map({
            accessToken: token,
            container,
            style: initialStyle.current,
            center: [leafletMap.getCenter().lng, leafletMap.getCenter().lat],
            zoom: leafletMap.getZoom(),
            minZoom: 2,
            maxZoom: 20,
            interactive: false,
            attributionControl: false,
            logoPosition: 'top-left',
            language: mapLanguage(initialLocale.current),
            fadeDuration: 0,
          });
          mapboxMapRef.current = mapboxMap;

          mapboxMap.once('load', () => {
            if (cancelled) return;
            mapLoaded = true;
            if (timeoutId !== undefined) window.clearTimeout(timeoutId);
            container.style.opacity = '1';
            setMapboxReady(true);
            setUseRasterFallback(false);
            setStatus('ready');
            syncView();
          });

          mapboxMap.on('error', (event) => {
            const statusCode = (event.error as Error & { status?: number }).status;
            if (
              statusCode === 401
              || statusCode === 403
              || (!mapLoaded && statusCode === 404)
            ) {
              removeMapboxAndUseRaster('error');
            }
          });

          timeoutId = window.setTimeout(() => {
            if (!mapLoaded) removeMapboxAndUseRaster('fallback');
          }, 10_000);
        } catch {
          removeMapboxAndUseRaster('fallback');
        }
      }).catch(() => {
        removeMapboxAndUseRaster('fallback');
      });
    }

    leafletMap.attributionControl?.addAttribution(MAPBOX_ATTRIBUTION);

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      leafletMap.off('move zoom', syncView);
      leafletMap.off('resize', resizeMapbox);
      leafletMap.attributionControl?.removeAttribution(MAPBOX_ATTRIBUTION);
      mapboxMap?.remove();
      if (mapboxMapRef.current === mapboxMap) mapboxMapRef.current = null;
      container.remove();
      if (layerContainerRef.current === container) layerContainerRef.current = null;
    };
  }, [leafletMap, rasterOnly, token]);

  useEffect(() => {
    const mapboxMap = mapboxMapRef.current;
    if (!mapboxReady || !mapboxMap) return;

    const applyLanguage = () => {
      if (mapboxMapRef.current === mapboxMap) mapboxMap.setLanguage(mapLanguage(locale));
    };
    const nextStyle = styleUrl || getMapStyleUrl(mapView === 'satellite' ? 'satellite' : 'streets');

    if (activeStyle.current !== nextStyle) {
      activeStyle.current = nextStyle;
      setUseRasterFallback(true);
      latestStatusCallback.current('loading');
      if (layerContainerRef.current) layerContainerRef.current.style.opacity = '0';
      mapboxMap.once('style.load', () => {
        if (mapboxMapRef.current !== mapboxMap) return;
        mapboxMap.setLanguage(mapLanguage(locale));
        if (layerContainerRef.current) layerContainerRef.current.style.opacity = '1';
        setUseRasterFallback(false);
        latestStatusCallback.current('ready');
      });
      mapboxMap.setStyle(nextStyle);
      return;
    }

    if (mapboxMap.isStyleLoaded()) applyLanguage();
    else mapboxMap.once('style.load', applyLanguage);
  }, [locale, mapView, mapboxReady, styleUrl]);

  if (!useRasterFallback || !token) return null;
  const tilesUrl = getRasterTilesUrl(
    usingFallbackStyle ? fallbackRasterStyleUrl : requestedRasterStyleUrl,
    token,
  );
  if (!tilesUrl) return null;

  return <TileLayer
    url={tilesUrl}
    tileSize={512}
    zoomOffset={-1}
    maxZoom={22}
    maxNativeZoom={22}
    attribution={MAPBOX_ATTRIBUTION}
    eventHandlers={{
      tileload: () => {
        rasterTileSuccessCountRef.current += 1;
        latestStatusCallback.current(usingFallbackStyle ? 'style-fallback' : 'ready');
      },
      tileerror: () => {
        rasterTileErrorCountRef.current += 1;
        if (!fallbackToStreetsOnError) {
          latestStatusCallback.current('error');
          return;
        }
        if (rasterTileErrorCountRef.current >= 3 && rasterTileSuccessCountRef.current === 0) {
          if (!usingFallbackStyle) {
            setFailedRasterStyleUrl(requestedRasterStyleUrl);
            latestStatusCallback.current('style-fallback');
          } else {
            latestStatusCallback.current('error');
          }
        }
      },
    }}
    key={`${requestedRasterStyleUrl}:${usingFallbackStyle}`}
  />;
}
