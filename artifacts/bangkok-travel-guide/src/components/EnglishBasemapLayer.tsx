import { useEffect, useState } from 'react';
import { TileLayer, useMap } from 'react-leaflet';
import type { StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { AppLocale } from '../i18n/LanguageProvider';

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const OPENFREEMAP_ATTRIBUTION = '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';
const SATELLITE_REFERENCE_PANE = 'bangkok-localized-basemap-pane';
const SATELLITE_REFERENCE_ATTRIBUTION = 'Roads & labels &copy; Esri, HERE, Garmin, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';
let basemapStylePromise: Promise<StyleSpecification> | null = null;

function canCreateWebGLContext() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function getBasemapStyle() {
  if (!basemapStylePromise) {
    basemapStylePromise = fetch(OPENFREEMAP_STYLE_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Basemap style request failed (${response.status}).`);
        return response.json() as Promise<StyleSpecification>;
      })
      .catch((error: unknown) => {
        basemapStylePromise = null;
        throw error;
      });
  }
  return basemapStylePromise;
}

const ENGLISH_NAME_FIELD = [
  'case',
  ['has', 'name:en'],
  ['get', 'name:en'],
  ['has', 'name_en'],
  [
    'case',
    ['!=', ['get', 'name_en'], ['get', 'name']],
    ['get', 'name_en'],
    ['has', 'name:latin'],
    ['get', 'name:latin'],
    ['has', 'int_name'],
    ['get', 'int_name'],
    ['has', 'name:nonlatin'],
    '',
    ['get', 'name'],
  ],
  ['has', 'name:latin'],
  ['get', 'name:latin'],
  ['has', 'int_name'],
  ['get', 'int_name'],
  ['has', 'name:nonlatin'],
  '',
  ['get', 'name'],
];

function hasNameField(expression: unknown): boolean {
  if (!Array.isArray(expression)) return false;
  const [operator, property] = expression;
  if (
    (operator === 'get' || operator === 'has')
    && typeof property === 'string'
    && (property === 'name' || property.startsWith('name:') || property.startsWith('name_'))
  ) {
    return true;
  }
  return expression.some(hasNameField);
}

function isSatelliteRoadLayer(layer: StyleSpecification['layers'][number]) {
  return layer.type === 'line'
    && /^(highway-|tunnel-|bridge-)/.test(layer.id)
    && !layer.id.includes('railway');
}

function localizedNameField(locale: AppLocale) {
  const fields: Partial<Record<AppLocale, string[]>> = {
    'zh-CN': ['name:zh-Hans', 'name:zh-CN', 'name:zh', 'name_zh-Hans', 'name_zh_CN', 'name_zh'],
    hi: ['name:hi', 'name_hi'],
    ru: ['name:ru', 'name_ru'],
    vi: ['name:vi', 'name_vi'],
    ko: ['name:ko', 'name_ko'],
    'zh-TW': ['name:zh-Hant', 'name:zh-TW', 'name:zh', 'name_zh-Hant', 'name_zh_TW', 'name_zh'],
    id: ['name:id', 'name_id'],
    ja: ['name:ja', 'name_ja'],
    de: ['name:de', 'name_de'],
    th: ['name:th', 'name_th'],
  };
  const localizedFields = fields[locale] ?? [];
  const localScriptFallback = locale === 'th'
    ? ['all', ['has', 'name:nonlatin'], ['!=', ['get', 'name:nonlatin'], '']]
    : null;
  return [
    'case',
    ...localizedFields.flatMap((field) => [
      ['all', ['has', field], ['!=', ['get', field], '']],
      ['get', field],
    ]),
    ...(localScriptFallback ? [localScriptFallback, ['get', 'name:nonlatin']] : []),
    ENGLISH_NAME_FIELD,
  ];
}

function withLocalizedLabels(style: StyleSpecification, locale: AppLocale, labelsOnly: boolean): StyleSpecification {
  const nameField = localizedNameField(locale);
  const sourceLayers = labelsOnly
    ? style.layers.filter((layer) => isSatelliteRoadLayer(layer) || (layer.type === 'symbol' && hasNameField(layer.layout?.['text-field'])))
    : style.layers;
  return {
    ...style,
    layers: sourceLayers.map((layer) => {
      if (labelsOnly && isSatelliteRoadLayer(layer)) {
        const isCasing = layer.id.includes('casing');
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': isCasing ? '#172033' : '#ffe45c',
            'line-opacity': isCasing ? 0.92 : 0.88,
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, isCasing ? 2.2 : 1, 16, isCasing ? 6 : 3.2],
          },
        } as unknown as typeof layer;
      }
      if (layer.type !== 'symbol' || !hasNameField(layer.layout?.['text-field'])) return layer;
      return {
        ...layer,
        layout: {
          ...layer.layout,
          'text-field': nameField,
        },
        ...(labelsOnly ? {
          paint: {
            ...layer.paint,
            'text-color': '#ffffff',
            'text-halo-color': '#172033',
            'text-halo-width': 1.8,
            'text-halo-blur': 0.35,
          },
        } : {}),
      } as unknown as typeof layer;
    }),
  };
}

export function LocalizedBasemapLayer({
  locale,
  labelsOnly = false,
  onReady,
}: {
  locale: AppLocale;
  labelsOnly?: boolean;
  onReady(): void;
}) {
  const map = useMap();
  const [useSatelliteRasterFallback, setUseSatelliteRasterFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let removeLayer: (() => void) | null = null;
    let removeAttribution: (() => void) | null = null;
    let removeIdleListener: (() => void) | null = null;
    let removeErrorListener: (() => void) | null = null;
    setUseSatelliteRasterFallback(false);

    const ensureLabelsPane = () => {
      const pane = map.getPane(SATELLITE_REFERENCE_PANE) ?? map.createPane(SATELLITE_REFERENCE_PANE);
      pane.style.zIndex = '350';
      pane.style.pointerEvents = 'none';
    };

    const addLocalizedBasemap = async () => {
      try {
        if (!canCreateWebGLContext()) {
          if (labelsOnly) {
            ensureLabelsPane();
            setUseSatelliteRasterFallback(true);
          }
          return;
        }
        const [baseStyle, maplibre, leafletMaplibre] = await Promise.all([
          getBasemapStyle(),
          import('maplibre-gl'),
          import('@maplibre/maplibre-gl-leaflet'),
        ]);
        const style = withLocalizedLabels(baseStyle, locale, labelsOnly);
        if (cancelled) return;

        maplibre.setWorkerUrl(workerUrl);
        ensureLabelsPane();
        const layerOptions = {
          style,
          interactive: false,
          attributionControl: false,
          pane: SATELLITE_REFERENCE_PANE,
        } as Parameters<typeof leafletMaplibre.maplibreGL>[0] & { pane: string };
        const layer = leafletMaplibre.maplibreGL(layerOptions);
        layer.addTo(map);
        removeLayer = () => map.removeLayer(layer);

        map.attributionControl?.addAttribution(OPENFREEMAP_ATTRIBUTION);
        removeAttribution = () => map.attributionControl?.removeAttribution(OPENFREEMAP_ATTRIBUTION);

        const maplibreMap = layer.getMaplibreMap();
        const onIdle = () => {
          if (!cancelled) onReady();
        };
        const onMapError = () => {
          if (cancelled || !labelsOnly) return;
          removeLayer?.();
          removeLayer = null;
          removeAttribution?.();
          removeAttribution = null;
          ensureLabelsPane();
          setUseSatelliteRasterFallback(true);
        };
        maplibreMap.once('idle', onIdle);
        maplibreMap.on('error', onMapError);
        removeIdleListener = () => maplibreMap.off('idle', onIdle);
        removeErrorListener = () => maplibreMap.off('error', onMapError);
      } catch (error) {
        if (!cancelled) {
          console.error('Could not load localized Bangkok map labels; keeping a raster map layer visible.', error);
          if (labelsOnly) {
            ensureLabelsPane();
            setUseSatelliteRasterFallback(true);
          }
        }
      }
    };

    void addLocalizedBasemap();

    return () => {
      cancelled = true;
      removeIdleListener?.();
      removeErrorListener?.();
      removeLayer?.();
      removeAttribution?.();
    };
  }, [labelsOnly, locale, map, onReady]);

  return labelsOnly && useSatelliteRasterFallback
    ? <TileLayer
      pane={SATELLITE_REFERENCE_PANE}
      attribution={SATELLITE_REFERENCE_ATTRIBUTION}
      url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
      maxZoom={19}
    />
    : null;
}
