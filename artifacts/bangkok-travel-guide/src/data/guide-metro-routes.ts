import routeGeometry from './bangkok-metro-route-geometry.json';

type Position = [number, number];

type FeatureCollection<Feature> = {
  type: 'FeatureCollection';
  features: Feature[];
};

export type GuideMetroRouteProperties = {
  key: string;
  name: string;
  color: string;
  masterRelationIds: number[];
  routeRelationIds: number[];
  osmWayIds: number[];
};

export type GuideMetroStationProperties = {
  kind: 'station';
  name: string;
  lineKeys: string[];
  lineColors: string[];
  color: string;
  interchange: boolean;
  osmNodeIds: number[];
};

type RouteDataset = {
  routes: FeatureCollection<{
    type: 'Feature';
    id: string;
    properties: GuideMetroRouteProperties;
    geometry: { type: 'MultiLineString'; coordinates: Position[][] };
  }>;
  stations: FeatureCollection<{
    type: 'Feature';
    properties: GuideMetroStationProperties;
    geometry: { type: 'Point'; coordinates: Position };
  }>;
};

const dataset = routeGeometry as unknown as RouteDataset;

export const guideMetroRouteGeoJson = dataset.routes;
export const guideMetroStationGeoJson = dataset.stations;
export const guideMetroLines = [...dataset.routes.features]
  .map(({ properties }) => ({
    key: properties.key,
    name: properties.name,
    color: properties.color,
  }))
  .sort((first, second) => {
    const order = [
      'bts-sukhumvit',
      'bts-silom',
      'bts-gold',
      'mrt-blue',
      'mrt-purple',
      'mrt-yellow',
      'mrt-pink',
      'airport-rail-link',
      'srt-dark-red',
      'srt-light-red',
      'brt-bangkok',
    ];
    return order.indexOf(first.key) - order.indexOf(second.key);
  });

export const guideMetroRouteBounds = (() => {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;

  guideMetroRouteGeoJson.features.forEach((feature) => {
    feature.geometry.coordinates.forEach((line) => {
      line.forEach(([longitude, latitude]) => {
        south = Math.min(south, latitude);
        west = Math.min(west, longitude);
        north = Math.max(north, latitude);
        east = Math.max(east, longitude);
      });
    });
  });

  return {
    leaflet: [[south, west], [north, east]] as [[number, number], [number, number]],
    mapbox: [[west, south], [east, north]] as [[number, number], [number, number]],
  };
})();
