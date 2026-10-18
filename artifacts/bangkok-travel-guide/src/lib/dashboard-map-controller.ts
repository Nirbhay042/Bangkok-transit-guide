export type MapPoint = [number, number];
export type MapBounds = [MapPoint, MapPoint];

export type MapViewportOptions = {
  padding?: number;
  maxZoom?: number;
};

export type DashboardMapController = {
  getZoom(): number;
  setMinZoom(zoom: number): void;
  setMaxBounds(bounds: MapBounds): void;
  flyTo(point: MapPoint, zoom: number): void;
  flyToBounds(bounds: MapBounds, options?: MapViewportOptions): void;
  panTo(point: MapPoint): void;
  fitBounds(bounds: MapBounds, options?: MapViewportOptions): void;
  invalidateSize(): void;
};

export function boundsForPoints(...points: MapPoint[]): MapBounds {
  const latitudes = points.map(([latitude]) => latitude);
  const longitudes = points.map(([, longitude]) => longitude);
  return [
    [Math.min(...latitudes), Math.min(...longitudes)],
    [Math.max(...latitudes), Math.max(...longitudes)],
  ];
}

export function extendMapBounds(bounds: MapBounds, point: MapPoint): MapBounds {
  return boundsForPoints(bounds[0], bounds[1], point);
}

export function padMapBounds(bounds: MapBounds, fraction: number): MapBounds {
  const latitudePadding = Math.max(0.002, (bounds[1][0] - bounds[0][0]) * fraction);
  const longitudePadding = Math.max(0.002, (bounds[1][1] - bounds[0][1]) * fraction);
  return [
    [bounds[0][0] - latitudePadding, bounds[0][1] - longitudePadding],
    [bounds[1][0] + latitudePadding, bounds[1][1] + longitudePadding],
  ];
}

export function createDashboardMapController(map: import('leaflet').Map): DashboardMapController {
  const fit = (bounds: MapBounds, options: MapViewportOptions = {}) => {
    const fitOptions: import('leaflet').FitBoundsOptions = {
      padding: [options.padding ?? 32, options.padding ?? 32],
      maxZoom: options.maxZoom,
      animate: true,
      duration: 0.7,
    };
    map.flyToBounds(bounds, fitOptions);
  };

  return {
    getZoom: () => map.getZoom(),
    setMinZoom: (zoom) => map.setMinZoom(zoom),
    setMaxBounds: (bounds) => map.setMaxBounds(bounds),
    flyTo: (point, zoom) => map.flyTo(point, zoom, { animate: true, duration: 0.7 }),
    flyToBounds: fit,
    panTo: (point) => map.panTo(point, { animate: true, duration: 0.4 }),
    fitBounds: fit,
    invalidateSize: () => map.invalidateSize({ pan: false, animate: false, debounceMoveend: true }),
  };
}
