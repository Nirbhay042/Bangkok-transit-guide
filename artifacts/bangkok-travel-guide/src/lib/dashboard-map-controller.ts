/// <reference types="google.maps" />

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

function toGoogleBounds(bounds: MapBounds): google.maps.LatLngBounds {
  return new google.maps.LatLngBounds(
    { lat: bounds[0][0], lng: bounds[0][1] },
    { lat: bounds[1][0], lng: bounds[1][1] },
  );
}

function isWorldBounds(bounds: MapBounds): boolean {
  return bounds[0][0] <= -80
    && bounds[1][0] >= 80
    && bounds[0][1] <= -170
    && bounds[1][1] >= 170;
}

export function createDashboardMapController(map: google.maps.Map): DashboardMapController {
  const fit = (bounds: MapBounds, options: MapViewportOptions = {}) => {
    if (options.maxZoom !== undefined) {
      google.maps.event.addListenerOnce(map, 'idle', () => {
        const zoom = map.getZoom();
        if (zoom !== undefined && zoom > options.maxZoom!) map.setZoom(options.maxZoom!);
      });
    }
    map.fitBounds(toGoogleBounds(bounds), options.padding ?? 32);
  };

  return {
    getZoom: () => map.getZoom() ?? 12,
    setMinZoom: (zoom) => map.setOptions({ minZoom: zoom }),
    setMaxBounds: (bounds) => map.setOptions({
      restriction: isWorldBounds(bounds) ? null : {
        latLngBounds: toGoogleBounds(bounds),
        strictBounds: true,
      },
    }),
    flyTo: (point, zoom) => {
      map.panTo({ lat: point[0], lng: point[1] });
      map.setZoom(zoom);
    },
    flyToBounds: fit,
    panTo: (point) => map.panTo({ lat: point[0], lng: point[1] }),
    fitBounds: fit,
    invalidateSize: () => google.maps.event.trigger(map, 'resize'),
  };
}
