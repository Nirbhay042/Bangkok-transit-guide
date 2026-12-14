import { useEffect, useRef, useState } from 'react';
import OpenStreetMapCanvas, { type MapCanvasProps } from './OpenStreetMapCanvas';
import MapboxGLCanvas from './MapboxGLCanvas';
import { getMapStyleUrl, getRasterFallbackStyleUrl, type MapTheme } from '../lib/mapbox-styles';
import type { DashboardMapController } from '../lib/dashboard-map-controller';

export type MapEngineStatus = 'loading' | 'ready' | 'raster' | 'error';

type Props = MapCanvasProps & {
  theme: MapTheme;
  show3DBuildings: boolean;
  show3DTerrain: boolean;
  rasterOnly?: boolean;
  onEngineStatus(status: MapEngineStatus): void;
  onFeatureNotice(message: string): void;
};

export default function MapboxDashboardCanvas({
  theme,
  show3DBuildings,
  show3DTerrain,
  rasterOnly = false,
  onEngineStatus,
  onFeatureNotice,
  ...mapProps
}: Props) {
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [mapboxGlReady, setMapboxGlReady] = useState(false);
  const fallbackMapRef = useRef<DashboardMapController | null>(null);
  const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim() ?? '';
  const keepRasterVisible = Boolean(mapProps.fallbackToStreetsOnError);
  const styleTheme = theme === 'custom' ? 'streets' : theme;
  const styleUrl = mapProps.styleUrl?.trim() || getMapStyleUrl(styleTheme);
  const rasterStyleUrl = mapProps.rasterStyleUrl || getRasterFallbackStyleUrl(styleTheme, styleUrl);

  useEffect(() => {
    let active = true;
    if (rasterOnly) {
      setWebglAvailable(null);
      setMapboxGlReady(false);
      onEngineStatus(token ? 'raster' : 'error');
      onFeatureNotice('');
      return () => { active = false; };
    }
    if (!token) {
      setWebglAvailable(false);
      onEngineStatus('error');
      return () => { active = false; };
    }
    setMapboxGlReady(false);
    if (!keepRasterVisible) onEngineStatus('loading');
    void import('mapbox-gl').then(({ default: mapboxgl }) => {
      if (!active) return;
      const supported = mapboxgl.supported();
      setWebglAvailable(supported);
      if (!supported) {
        onEngineStatus('raster');
        onFeatureNotice('3D terrain and high-volume clustering need WebGL; the Mapbox raster map remains available.');
      } else {
        onFeatureNotice('');
      }
    }).catch(() => {
      if (!active) return;
      setWebglAvailable(false);
      onEngineStatus('raster');
      onFeatureNotice('3D terrain and high-volume clustering need WebGL; the Mapbox raster map remains available.');
    });
    return () => { active = false; };
  }, [keepRasterVisible, onEngineStatus, onFeatureNotice, rasterOnly, token]);

  if (rasterOnly) {
    return <OpenStreetMapCanvas
      {...mapProps}
      mapView={theme === 'satellite' ? 'satellite' : 'street'}
      styleUrl={styleUrl}
      rasterStyleUrl={rasterStyleUrl}
      rasterOnly
    />;
  }

  if (webglAvailable === null) {
    if (keepRasterVisible) {
      return <OpenStreetMapCanvas
        {...mapProps}
        mapView={theme === 'satellite' ? 'satellite' : 'street'}
        styleUrl={styleUrl}
        rasterStyleUrl={rasterStyleUrl}
        rasterOnly
      />;
    }
    return <div className="bangkok-map__map-loading" role="status">Loading Mapbox…</div>;
  }

  if (!webglAvailable) {
    return <OpenStreetMapCanvas
      {...mapProps}
      mapView={theme === 'satellite' ? 'satellite' : 'street'}
      styleUrl={styleUrl}
      rasterStyleUrl={rasterStyleUrl}
      rasterOnly
    />;
  }

  return <>
    {keepRasterVisible && !mapboxGlReady && <div className="bangkok-map__mapbox-raster-pending" aria-hidden="true">
      <OpenStreetMapCanvas
        {...mapProps}
        mapRef={fallbackMapRef}
        mapView={theme === 'satellite' ? 'satellite' : 'street'}
        styleUrl={styleUrl}
        rasterStyleUrl={rasterStyleUrl}
        rasterOnly
      />
    </div>}
    <div className={`bangkok-map__mapbox-gl-stage${mapboxGlReady || !keepRasterVisible ? ' is-ready' : ''}`}>
      <MapboxGLCanvas
        {...mapProps}
        styleUrl={styleUrl}
        rasterStyleUrl={rasterStyleUrl}
        theme={theme}
        show3DBuildings={show3DBuildings}
        show3DTerrain={show3DTerrain}
        onEngineStatus={(status) => {
          if (status === 'loading') {
            setMapboxGlReady(false);
            if (!keepRasterVisible) onEngineStatus(status);
            return;
          }
          if (status === 'error') {
            setMapboxGlReady(false);
            setWebglAvailable(false);
            onEngineStatus('raster');
            onFeatureNotice('Mapbox GL could not start, so the interactive Mapbox raster fallback is being used.');
            return;
          }
          setMapboxGlReady(true);
          onEngineStatus(status);
        }}
        onFeatureNotice={onFeatureNotice}
      />
    </div>
  </>;
}
