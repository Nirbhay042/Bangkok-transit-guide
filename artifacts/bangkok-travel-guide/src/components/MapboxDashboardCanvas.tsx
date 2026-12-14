import { useEffect, useState } from 'react';
import OpenStreetMapCanvas, { type MapCanvasProps } from './OpenStreetMapCanvas';
import MapboxGLCanvas from './MapboxGLCanvas';
import { getMapStyleUrl, getRasterFallbackStyleUrl, type MapTheme } from '../lib/mapbox-styles';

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
  const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim() ?? '';
  const styleTheme = theme === 'custom' ? 'streets' : theme;
  const styleUrl = mapProps.styleUrl?.trim() || getMapStyleUrl(styleTheme);
  const rasterStyleUrl = mapProps.rasterStyleUrl || getRasterFallbackStyleUrl(styleTheme, styleUrl);

  useEffect(() => {
    let active = true;
    if (rasterOnly) {
      onEngineStatus(token ? 'raster' : 'error');
      onFeatureNotice('');
      return () => { active = false; };
    }
    if (!token) {
      setWebglAvailable(false);
      onEngineStatus('error');
      return () => { active = false; };
    }
    onEngineStatus('loading');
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
  }, [onEngineStatus, onFeatureNotice, rasterOnly, token]);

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

  return <MapboxGLCanvas
    {...mapProps}
    styleUrl={styleUrl}
    rasterStyleUrl={rasterStyleUrl}
    theme={theme}
    show3DBuildings={show3DBuildings}
    show3DTerrain={show3DTerrain}
    onEngineStatus={(status) => {
      if (status === 'error') {
        setWebglAvailable(false);
        onEngineStatus('raster');
        onFeatureNotice('Mapbox GL could not start, so the interactive Mapbox raster fallback is being used.');
      } else {
        onEngineStatus(status);
      }
    }}
    onFeatureNotice={onFeatureNotice}
  />;
}
