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

export function createMapboxDashboardMapController(map: import('mapbox-gl').Map): DashboardMapController {
  const toMapboxBounds = (bounds: MapBounds): [[number, number], [number, number]] => [
    [bounds[0][1], bounds[0][0]],
    [bounds[1][1], bounds[1][0]],
  ];
  const fit = (bounds: MapBounds, options: MapViewportOptions = {}) => {
    map.fitBounds(toMapboxBounds(bounds), {
      padding: options.padding ?? 32,
      maxZoom: options.maxZoom,
      duration: 700,
    });
  };

  return {
    getZoom: () => map.getZoom(),
    setMinZoom: (zoom) => map.setMinZoom(zoom),
    setMaxBounds: (bounds) => map.setMaxBounds(toMapboxBounds(bounds)),
    flyTo: ([latitude, longitude], zoom) => map.flyTo({ center: [longitude, latitude], zoom, duration: 700 }),
    flyToBounds: fit,
    panTo: ([latitude, longitude]) => map.flyTo({ center: [longitude, latitude], duration: 400 }),
    fitBounds: fit,
    invalidateSize: () => map.resize(),
  };
}

export function createMapLibreDashboardMapController(map: import('maplibre-gl').Map): DashboardMapController {
  const toMapLibreBounds = (bounds: MapBounds): [[number, number], [number, number]] => [
    [bounds[0][1], bounds[0][0]],
    [bounds[1][1], bounds[1][0]],
  ];
  const fit = (bounds: MapBounds, options: MapViewportOptions = {}) => {
    map.fitBounds(toMapLibreBounds(bounds), {
      padding: options.padding ?? 32,
      maxZoom: options.maxZoom,
      duration: 700,
    });
  };

  return {
    getZoom: () => map.getZoom(),
    setMinZoom: (zoom) => map.setMinZoom(zoom),
    setMaxBounds: (bounds) => map.setMaxBounds(toMapLibreBounds(bounds)),
    flyTo: ([latitude, longitude], zoom) => map.flyTo({ center: [longitude, latitude], zoom, duration: 700 }),
    flyToBounds: fit,
    panTo: ([latitude, longitude]) => map.easeTo({ center: [longitude, latitude], duration: 400 }),
    fitBounds: fit,
    invalidateSize: () => map.resize(),
  };
}

export function createGoogleMapsDashboardMapController(map: google.maps.Map): DashboardMapController {
  const toGoogleBounds = (bounds: MapBounds): google.maps.LatLngBoundsLiteral => ({
    south: bounds[0][0],
    west: bounds[0][1],
    north: bounds[1][0],
    east: bounds[1][1],
  });
  const fit = (bounds: MapBounds, options: MapViewportOptions = {}) => {
    map.fitBounds(toGoogleBounds(bounds), options.padding ?? 32);
    if (options.maxZoom !== undefined) {
      google.maps.event.addListenerOnce(map, 'idle', () => {
        if ((map.getZoom() ?? options.maxZoom!) > options.maxZoom!) map.setZoom(options.maxZoom!);
      });
    }
  };

  return {
    getZoom: () => map.getZoom() ?? 0,
    setMinZoom: (zoom) => map.setOptions({ minZoom: zoom }),
    setMaxBounds: (bounds) => map.setOptions({
      restriction: { latLngBounds: toGoogleBounds(bounds), strictBounds: true },
    }),
    flyTo: (point, zoom) => {
      map.panTo({ lat: point[0], lng: point[1] });
      map.setZoom(zoom);
    },
    flyToBounds: fit,
    panTo: (point) => map.panTo({ lat: point[0], lng: point[1] }),
    fitBounds: fit,
    invalidateSize: () => {
      const center = map.getCenter();
      google.maps.event.trigger(map, 'resize');
      if (center) map.setCenter(center);
    },
  };
}
