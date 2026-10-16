import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import type { StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';
const OPENFREEMAP_ATTRIBUTION = '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';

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

function withEnglishLabels(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      if (layer.type !== 'symbol' || !hasNameField(layer.layout?.['text-field'])) return layer;
      return {
        ...layer,
        layout: {
          ...layer.layout,
          'text-field': ENGLISH_NAME_FIELD,
        },
      } as unknown as typeof layer;
    }),
  };
}

export function EnglishBasemapLayer({ onReady }: { onReady(): void }) {
  const map = useMap();

  useEffect(() => {
    let cancelled = false;
    let removeLayer: (() => void) | null = null;
    let removeAttribution: (() => void) | null = null;
    let removeIdleListener: (() => void) | null = null;

    const addEnglishBasemap = async () => {
      try {
        const [response, maplibre, leafletMaplibre] = await Promise.all([
          fetch(OPENFREEMAP_STYLE_URL),
          import('maplibre-gl'),
          import('@maplibre/maplibre-gl-leaflet'),
        ]);
        if (!response.ok) throw new Error(`Basemap style request failed (${response.status}).`);
        const style = withEnglishLabels(await response.json() as StyleSpecification);
        if (cancelled) return;

        maplibre.setWorkerUrl(workerUrl);
        const layer = leafletMaplibre.maplibreGL({
          style,
          interactive: false,
          attributionControl: false,
        });
        layer.addTo(map);
        removeLayer = () => map.removeLayer(layer);

        map.attributionControl?.addAttribution(OPENFREEMAP_ATTRIBUTION);
        removeAttribution = () => map.attributionControl?.removeAttribution(OPENFREEMAP_ATTRIBUTION);

        const maplibreMap = layer.getMaplibreMap();
        const onIdle = () => {
          if (!cancelled) onReady();
        };
        maplibreMap.once('idle', onIdle);
        removeIdleListener = () => maplibreMap.off('idle', onIdle);
      } catch (error) {
        if (!cancelled) console.error('Could not load the English Bangkok map labels; keeping the standard OSM map visible.', error);
      }
    };

    void addEnglishBasemap();

    return () => {
      cancelled = true;
      removeIdleListener?.();
      removeLayer?.();
      removeAttribution?.();
    };
  }, [map, onReady]);

  return null;
}
