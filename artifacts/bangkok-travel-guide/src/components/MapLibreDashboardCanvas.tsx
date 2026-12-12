import { useEffect, useRef } from "react";
import {
  AttributionControl,
  FullscreenControl,
  Map as MapLibreMapClass,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type Map as MapLibreMap,
  type MapMouseEvent,
} from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { BangkokMapPlace, MapCategory } from "../data/bangkok-map";
import {
  createMapLibreDashboardMapController,
  type MapPoint,
} from "../lib/dashboard-map-controller";
import type { MapCanvasProps, PinnedMapLocationMarker } from "./OpenStreetMapCanvas";
import type { MapTheme } from "../lib/mapbox-styles";
import "maplibre-gl/dist/maplibre-gl.css";

type Props = MapCanvasProps & {
  theme: MapTheme;
  stationPlaces: BangkokMapPlace[];
  onEngineStatus(status: "loading" | "ready" | "error"): void;
  onFeatureNotice(message: string): void;
};

const OPEN_FREE_MAP_STYLES: Record<"streets" | "light" | "dark", string> = {
  streets: "https://tiles.openfreemap.org/styles/liberty",
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
const ROUTE_SOURCE = "dashboard-map-route";
const TRACK_SOURCE = "dashboard-map-tracking";
const ACCURACY_SOURCE = "dashboard-map-accuracy";
const STATION_SOURCE = "dashboard-map-stations";
const PLACE_SOURCE = "dashboard-map-places";
const EARTH_RADIUS_METERS = 6_371_008.8;

setWorkerUrl(mapWorkerUrl);

function isPoint(point: MapPoint | null | undefined): point is MapPoint {
  return Boolean(point
    && Number.isFinite(point[0])
    && Number.isFinite(point[1])
    && point[0] >= -90 && point[0] <= 90
    && point[1] >= -180 && point[1] <= 180);
}

function safeColor(value: string): string {
  return /^#[\da-f]{3,8}$/i.test(value) ? value : "#7045dc";
}

function createMarkerElement(label: string, color: string, className: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `bangkok-map__maplibre-marker ${className}`;
  element.style.setProperty("--marker-color", safeColor(color));
  element.textContent = label.slice(0, 1).toLocaleUpperCase();
  element.setAttribute("aria-label", label);
  element.title = label;
  return element;
}

function routeFeature(coordinates: MapPoint[], color: string) {
  const validPoints = coordinates.filter(isPoint).map(([latitude, longitude]) => [longitude, latitude] as [number, number]);
  if (validPoints.length < 2) return null;
  return {
    type: "Feature" as const,
    properties: { color },
    geometry: { type: "LineString" as const, coordinates: validPoints },
  };
}

function stationFeatureCollection(places: BangkokMapPlace[]) {
  return {
    type: "FeatureCollection" as const,
    features: places.filter((place) => place.category === "Metro stations" && isPoint(place.position))
      .map((place) => ({
        type: "Feature" as const,
        properties: {
          id: place.id,
          name: place.name,
          category: place.category,
          address: place.address ?? "",
          description: place.description ?? "",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [place.position[1], place.position[0]],
        },
      })),
  };
}

function placeFeatureCollection(places: BangkokMapPlace[], colors: Record<MapCategory, string>) {
  return {
    type: "FeatureCollection" as const,
    features: places.filter((place) => isPoint(place.position))
      .map((place) => ({
        type: "Feature" as const,
        properties: {
          id: place.id,
          name: place.name,
          category: place.category,
          address: place.address ?? "",
          description: place.description ?? "",
          color: safeColor(colors[place.category]),
        },
        geometry: {
          type: "Point" as const,
          coordinates: [place.position[1], place.position[0]],
        },
      })),
  };
}

function accuracyPolygon(point: MapPoint, radiusMeters: number) {
  const points: [number, number][] = [];
  const lat = point[0] * Math.PI / 180;
  const lon = point[1] * Math.PI / 180;
  const angular = Math.min(radiusMeters, 100_000) / EARTH_RADIUS_METERS;
  for (let index = 0; index <= 32; index += 1) {
    const bearing = (index / 32) * 2 * Math.PI;
    const nextLat = Math.asin(
      Math.sin(lat) * Math.cos(angular)
      + Math.cos(lat) * Math.sin(angular) * Math.cos(bearing),
    );
    const nextLon = lon + Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
      Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat),
    );
    points.push([nextLon * 180 / Math.PI, nextLat * 180 / Math.PI]);
  }
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "Polygon" as const, coordinates: [points] },
  };
}

function makePointPopup(
  map: MapLibreMap,
  position: MapPoint,
  title: string,
  category: string,
  address: string | undefined,
  props: MapCanvasProps,
): Popup {
  const root = document.createElement("div");
  root.className = "bangkok-map__popup";
  const categoryElement = document.createElement("span");
  categoryElement.className = "bangkok-map__popup-category";
  categoryElement.textContent = category;
  root.appendChild(categoryElement);
  const heading = document.createElement("strong");
  heading.textContent = title;
  root.appendChild(heading);
  if (address) {
    const detail = document.createElement("p");
    detail.textContent = address;
    root.appendChild(detail);
  }
  const actions = document.createElement("div");
  actions.className = "bangkok-map__popup-actions";
  const startButton = document.createElement("button");
  startButton.type = "button";
  startButton.textContent = "Set as starting point";
  startButton.addEventListener("click", () => props.onSetStartingPoint(position, title));
  const directionsButton = document.createElement("button");
  directionsButton.type = "button";
  directionsButton.textContent = "Directions";
  directionsButton.addEventListener("click", () => props.onRequestDirections(position, title, category, address));
  actions.append(startButton, directionsButton);
  root.appendChild(actions);
  return new Popup({ closeButton: true, closeOnClick: false, maxWidth: "280px" })
    .setLngLat([position[1], position[0]])
    .setDOMContent(root)
    .addTo(map);
}

function addPinnedMarker(
  map: MapLibreMap,
  pin: PinnedMapLocationMarker,
  props: MapCanvasProps,
): Marker | null {
  const position: MapPoint = [pin.latitude, pin.longitude];
  if (!isPoint(position)) return null;
  const marker = new Marker({
    element: createMarkerElement(pin.name, "#be7429", "bangkok-map__maplibre-marker--saved"),
    anchor: "bottom",
  }).setLngLat([position[1], position[0]]).addTo(map);
  marker.getElement().addEventListener("click", (event) => {
    event.stopPropagation();
    props.onSelectPinnedLocation(pin);
  });
  return marker;
}

export default function MapLibreDashboardCanvas(props: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const propsRef = useRef(props);
  const markersRef = useRef<Marker[]>([]);
  const loadedRef = useRef(false);
  propsRef.current = props;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    props.onEngineStatus("loading");
    loadedRef.current = false;
    let disposed = false;
    let interactiveLayersBound = false;
    let timeout: number | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let map: MapLibreMap;
    const bounds: [[number, number], [number, number]] = [
      [props.maxBounds[0][1], props.maxBounds[0][0]],
      [props.maxBounds[1][1], props.maxBounds[1][0]],
    ];

    try {
      map = new MapLibreMapClass({
        container,
        style: OPEN_FREE_MAP_STYLES[props.theme as keyof typeof OPEN_FREE_MAP_STYLES] ?? OPEN_FREE_MAP_STYLES.streets,
        center: [100.5018, 13.7563],
        zoom: 11,
        minZoom: props.minZoom,
        maxZoom: 20,
        maxBounds: bounds,
        attributionControl: false,
        pitchWithRotate: true,
        dragRotate: true,
        touchZoomRotate: true,
        keyboard: true,
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
      map.addControl(new FullscreenControl(), "top-right");
      map.addControl(new AttributionControl({ compact: false }), "bottom-right");

      const addSourcesAndLayers = () => {
        if (disposed || !map.isStyleLoaded()) return;
        if (!map.getSource(ROUTE_SOURCE)) {
          map.addSource(ROUTE_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "dashboard-map-route-line",
            type: "line",
            source: ROUTE_SOURCE,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": ["get", "color"],
              "line-width": 5,
              "line-opacity": 0.92,
            },
          });
        }
        if (!map.getSource(TRACK_SOURCE)) {
          map.addSource(TRACK_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "dashboard-map-track-line",
            type: "line",
            source: TRACK_SOURCE,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": "#e99a26", "line-width": 4, "line-opacity": 0.85 },
          });
        }
        if (!map.getSource(ACCURACY_SOURCE)) {
          map.addSource(ACCURACY_SOURCE, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "dashboard-map-location-accuracy",
            type: "fill",
            source: ACCURACY_SOURCE,
            paint: { "fill-color": "#2e7dd1", "fill-opacity": 0.14 },
          });
        }
        if (!map.getSource(STATION_SOURCE)) {
          map.addSource(STATION_SOURCE, {
            type: "geojson",
            data: stationFeatureCollection(propsRef.current.stationPlaces),
            cluster: true,
            clusterRadius: 48,
            clusterMaxZoom: 13,
          });
          map.addLayer({
            id: "dashboard-map-station-clusters",
            type: "circle",
            source: STATION_SOURCE,
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#167c83",
              "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 35, 24],
              "circle-stroke-color": "#fff",
              "circle-stroke-width": 2,
            },
          });
          map.addLayer({
            id: "dashboard-map-station-cluster-count",
            type: "symbol",
            source: STATION_SOURCE,
            filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 11 },
            paint: { "text-color": "#fff" },
          });
          map.addLayer({
            id: "dashboard-map-station-points",
            type: "circle",
            source: STATION_SOURCE,
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": "#167c83",
              "circle-radius": 6,
              "circle-stroke-color": "#fff",
              "circle-stroke-width": 2,
            },
          });
        }
        if (!map.getSource(PLACE_SOURCE)) {
          map.addSource(PLACE_SOURCE, {
            type: "geojson",
            data: placeFeatureCollection(propsRef.current.visiblePlaces, propsRef.current.categoryColors),
            cluster: true,
            clusterRadius: 48,
            clusterMaxZoom: 15,
          });
          map.addLayer({
            id: "dashboard-map-place-clusters",
            type: "circle",
            source: PLACE_SOURCE,
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#7656bf",
              "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 35, 24],
              "circle-stroke-color": "#fff",
              "circle-stroke-width": 2,
            },
          });
          map.addLayer({
            id: "dashboard-map-place-cluster-count",
            type: "symbol",
            source: PLACE_SOURCE,
            filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 11 },
            paint: { "text-color": "#fff" },
          });
          map.addLayer({
            id: "dashboard-map-place-points",
            type: "circle",
            source: PLACE_SOURCE,
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": ["get", "color"],
              "circle-radius": 6,
              "circle-stroke-color": "#fff",
              "circle-stroke-width": 2,
            },
          });
        }
        if (!interactiveLayersBound) {
          const setPointerCursor = () => { map.getCanvas().style.cursor = "pointer"; };
          const resetCursor = () => { map.getCanvas().style.cursor = ""; };
          for (const layerId of [
            "dashboard-map-station-clusters",
            "dashboard-map-station-points",
            "dashboard-map-place-clusters",
            "dashboard-map-place-points",
          ]) {
            map.on("mouseenter", layerId, setPointerCursor);
            map.on("mouseleave", layerId, resetCursor);
          }
          interactiveLayersBound = true;
        }
        updateMapData(map, propsRef.current);
      };

      const reportViewport = () => {
        const currentMap = mapRef.current;
        if (!currentMap) return;
        const currentBounds = currentMap.getBounds();
        propsRef.current.onViewportChange({
          south: currentBounds.getSouth(),
          west: currentBounds.getWest(),
          north: currentBounds.getNorth(),
          east: currentBounds.getEast(),
        });
      };

      const handleMapClick = (event: MapMouseEvent) => {
        const currentProps = propsRef.current;
        if (currentProps.manualPick) {
          currentProps.onMapClick([event.lngLat.lat, event.lngLat.lng]);
          return;
        }
        const visibleFeatures = map.queryRenderedFeatures(event.point, {
          layers: [
            "dashboard-map-station-clusters",
            "dashboard-map-station-points",
            "dashboard-map-place-clusters",
            "dashboard-map-place-points",
          ],
        });
        const clusterFeature = visibleFeatures.find((feature) => feature.properties?.cluster_id !== undefined);
        if (clusterFeature) {
          const clusterId = Number(clusterFeature.properties?.cluster_id);
          const sourceName = clusterFeature.layer.id.startsWith("dashboard-map-station")
            ? STATION_SOURCE
            : PLACE_SOURCE;
          const clusterSource = map.getSource(sourceName) as GeoJSONSource | undefined;
          const coordinates: [number, number] = clusterFeature.geometry.type === "Point"
            ? clusterFeature.geometry.coordinates as [number, number]
            : [event.lngLat.lng, event.lngLat.lat];
          void clusterSource?.getClusterExpansionZoom(clusterId)
            .then((zoom) => map.easeTo({ center: coordinates, zoom, duration: 450 }))
            .catch(() => undefined);
          return;
        }
        const stationFeature = visibleFeatures.find((feature) => feature.layer.id === "dashboard-map-station-points");
        const placeFeature = visibleFeatures.find((feature) => feature.layer.id === "dashboard-map-place-points");
        const stationId = stationFeature?.properties?.id;
        const place = typeof stationId === "string"
          ? currentProps.stationPlaces.find((item) => item.id === stationId)
          : typeof placeFeature?.properties?.id === "string"
            ? currentProps.visiblePlaces.find((item) => item.id === placeFeature.properties.id)
            : undefined;
        if (place) {
          currentProps.onSelectPlace(place);
          makePointPopup(map, place.position, place.name, place.category, place.address, currentProps);
          return;
        }
        const feature = map.queryRenderedFeatures(event.point)
          .find((item) => item.properties?.name || item.properties?.["name:en"] || item.properties?.["name:latin"]);
        const properties = feature?.properties;
        const name = properties?.name ?? properties?.["name:en"] ?? properties?.["name:latin"];
        const category = properties?.class ?? properties?.subclass ?? properties?.type;
        currentProps.onMapClick(
          [event.lngLat.lat, event.lngLat.lng],
          typeof name === "string"
            ? { name, ...(typeof category === "string" ? { category } : {}) }
            : undefined,
        );
      };

      map.on("load", () => {
        if (disposed) return;
        loadedRef.current = true;
        propsRef.current.mapRef.current = createMapLibreDashboardMapController(map);
        addSourcesAndLayers();
        propsRef.current.onEngineStatus("ready");
        reportViewport();
      });
      map.on("style.load", addSourcesAndLayers);
      map.on("moveend", reportViewport);
      map.on("zoomend", reportViewport);
      map.on("click", handleMapClick);
      map.on("error", (event) => {
        const status = (event.error as Error & { status?: number }).status;
        if (status === 401 || status === 403 || (status === 404 && !map.isStyleLoaded())) {
          propsRef.current.onEngineStatus("error");
        }
      });
      timeout = window.setTimeout(() => {
        if (!disposed && !map.isStyleLoaded()) propsRef.current.onEngineStatus("error");
      }, 15_000);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (container.clientWidth > 0 && container.clientHeight > 0) map.resize();
        });
        resizeObserver.observe(container);
      }
    } catch {
      props.onEngineStatus("error");
      return undefined;
    }

    return () => {
      disposed = true;
      loadedRef.current = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
      resizeObserver?.disconnect();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      if (propsRef.current.mapRef.current) propsRef.current.mapRef.current = null;
      map.remove();
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [props.maxBounds, props.minZoom, props.theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    updateMapData(map, props);
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    const mapProps = propsRef.current;
    const selectedPosition = mapProps.selectedGeocodedLocation?.position;

    mapProps.pinnedMapLocations.forEach((pin) => {
      const marker = addPinnedMarker(map, pin, mapProps);
      if (marker) markersRef.current.push(marker);
    });

    if (mapProps.trackingStartPoint) {
      markersRef.current.push(new Marker({
        element: createMarkerElement("Tracking start", "#e99a26", "bangkok-map__maplibre-marker--tracking"),
        anchor: "bottom",
      }).setLngLat([mapProps.trackingStartPoint[1], mapProps.trackingStartPoint[0]]).addTo(map));
    }

    const activePosition = mapProps.trackingEnabled
      ? mapProps.livePosition
      : mapProps.originPlaceId === "current" ? mapProps.location : null;
    if (isPoint(activePosition)) {
      const userElement = createMarkerElement("Your location", "#2580c7", "bangkok-map__maplibre-marker--user");
      markersRef.current.push(new Marker({ element: userElement, anchor: "bottom" })
        .setLngLat([activePosition[1], activePosition[0]]).addTo(map));
    }

    const selectedIsPlace = mapProps.visiblePlaces.some((place) => (
      selectedPosition
      && place.position[0] === selectedPosition[0]
      && place.position[1] === selectedPosition[1]
    ));
    if (isPoint(selectedPosition) && !selectedIsPlace) {
      const marker = new Marker({
        element: createMarkerElement(
          mapProps.selectedGeocodedLocation?.name ?? "Selected location",
          "#db2777",
          "bangkok-map__maplibre-marker--selected",
        ),
        anchor: "bottom",
      }).setLngLat([selectedPosition[1], selectedPosition[0]]).addTo(map);
      markersRef.current.push(marker);
    }

    if (mapProps.destinationMarker && isPoint(mapProps.destinationMarker.position)) {
      const marker = new Marker({
        element: createMarkerElement(
          mapProps.destinationMarker.name,
          mapProps.categoryColors[mapProps.destinationMarker.category],
          "bangkok-map__maplibre-marker--destination",
        ),
        anchor: "bottom",
      }).setLngLat([mapProps.destinationMarker.position[1], mapProps.destinationMarker.position[0]]).addTo(map);
      markersRef.current.push(marker);
    }

    if (mapProps.clickedMapLocation && isPoint(mapProps.clickedMapLocation.position)) {
      const current = mapProps.clickedMapLocation;
      const marker = new Marker({
        element: createMarkerElement(current.name, "#da8c24", "bangkok-map__maplibre-marker--clicked"),
        anchor: "bottom",
      }).setLngLat([current.position[1], current.position[0]]).addTo(map);
      marker.getElement().addEventListener("click", (event) => {
        event.stopPropagation();
        makePointPopup(map, current.position, current.name, "Map location", current.address, mapProps);
      });
      markersRef.current.push(marker);
    }
  }, [
    props.visiblePlaces,
    props.pinnedMapLocations,
    props.routeCoordinates,
    props.trackingTrailCoordinates,
    props.trackingStartPoint,
    props.location,
    props.livePosition,
    props.trackingEnabled,
    props.locationAccuracy,
    props.originPlaceId,
    props.clickedMapLocation,
    props.selectedGeocodedLocation,
    props.destinationMarker,
    props.stationPlaces,
  ]);

  return (
    <div className={`bangkok-map__canvas bangkok-map__maplibre${props.manualPick ? " is-picking" : ""}`} data-testid="maplibre-canvas">
      <div ref={containerRef} className="bangkok-map__maplibre-surface" />
      <div className="bangkok-map__maplibre-attribution">
        Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        {" · "}OpenFreeMap
        {" · "}Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a>
      </div>
    </div>
  );
}

function updateMapData(map: MapLibreMap, props: Props): void {
  const route = props.routeCoordinates?.length
    ? routeFeature(props.routeCoordinates, props.routeColor)
    : null;
  const trail = props.trackingTrailCoordinates.length
    ? routeFeature(props.trackingTrailCoordinates, "#e99a26")
    : null;
  const accuracy = isPoint(props.livePosition) && Number.isFinite(props.locationAccuracy) && props.locationAccuracy! > 0
    ? accuracyPolygon(props.livePosition, props.locationAccuracy!)
    : null;

  const routeSource = map.getSource(ROUTE_SOURCE) as GeoJSONSource | undefined;
  routeSource?.setData({
    type: "FeatureCollection",
    features: route ? [route] : [],
  });
  const trackingSource = map.getSource(TRACK_SOURCE) as GeoJSONSource | undefined;
  trackingSource?.setData({
    type: "FeatureCollection",
    features: trail ? [trail] : [],
  });
  const accuracySource = map.getSource(ACCURACY_SOURCE) as GeoJSONSource | undefined;
  accuracySource?.setData({
    type: "FeatureCollection",
    features: accuracy ? [accuracy] : [],
  });
  const stationSource = map.getSource(STATION_SOURCE) as GeoJSONSource | undefined;
  stationSource?.setData(stationFeatureCollection(props.stationPlaces));
  const placesSource = map.getSource(PLACE_SOURCE) as GeoJSONSource | undefined;
  placesSource?.setData(placeFeatureCollection(props.visiblePlaces, props.categoryColors));
}
