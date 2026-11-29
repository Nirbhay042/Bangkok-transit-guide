import {
  searchMapLocations as searchMapLocationsApi,
  reverseGeocodeMapLocation as reverseGeocodeMapLocationApi,
} from "@workspace/api-client-react";
import type { MapLocation, SearchMapLocationsParams } from "@workspace/api-client-react";
import { BANGKOK_CITY_BOUNDS, isPointInBangkok } from "../data/bangkok-map";
import type { MapBounds } from "./dashboard-map-controller";

export type GeocodedBangkokLocation = {
  id: string;
  name: string;
  address: string;
  category: string;
  position: [number, number];
  bounds?: MapBounds;
  imageUrl?: string;
  description?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
};

function toBounds(bounds: number[][] | undefined): MapBounds | undefined {
  if (!bounds || bounds.length < 2 || bounds[0]?.length < 2 || bounds[1]?.length < 2) return undefined;
  const result: MapBounds = [
    [Number(bounds[0][0]), Number(bounds[0][1])],
    [Number(bounds[1][0]), Number(bounds[1][1])],
  ];
  return result.flat(2).every(Number.isFinite) ? result : undefined;
}

function toGeocodedLocation(location: MapLocation): GeocodedBangkokLocation | null {
  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {
    id: location.id,
    name: location.name,
    address: location.address || location.name,
    category: location.category || "place",
    position: [latitude, longitude],
    ...(toBounds(location.bounds) ? { bounds: toBounds(location.bounds) } : {}),
  };
}

async function search(params: SearchMapLocationsParams, signal?: AbortSignal): Promise<GeocodedBangkokLocation[]> {
  const response = await searchMapLocationsApi(params, {
    signal,
    credentials: "include",
  });
  return response.results.flatMap((result) => {
    const location = toGeocodedLocation(result);
    return location ? [location] : [];
  });
}

export async function searchBangkokLocations(
  query: string,
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  if (normalizedQuery.length < 3) return [];
  const results = await search({
    query: normalizedQuery,
    scope: "bangkok",
    language: locale,
    latitude: 13.7563,
    longitude: 100.5018,
  }, signal);
  return results.filter((result) => isPointInBangkok(result.position));
}

export async function searchWorldwideLocations(
  query: string,
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  if (normalizedQuery.length < 3) return [];
  return search({
    query: normalizedQuery,
    scope: "worldwide",
    language: locale,
    latitude: 13.7563,
    longitude: 100.5018,
  }, signal);
}

async function searchBangkokPoiLocations(
  query: string,
  category: "Hotels" | "Restaurants",
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation[]> {
  const normalizedQuery = query.trim().replace(/\s+/g, " ").slice(0, 160);
  if (normalizedQuery.length < 3) return [];
  const results = await search({
    query: normalizedQuery,
    scope: "bangkok",
    language: locale,
    category,
    latitude: 13.7563,
    longitude: 100.5018,
  }, signal);
  return results.filter((result) => isPointInBangkok(result.position));
}

export function searchBangkokHotelLocations(
  query: string,
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation[]> {
  return searchBangkokPoiLocations(query, "Hotels", signal, locale);
}

export function searchBangkokRestaurantLocations(
  query: string,
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation[]> {
  return searchBangkokPoiLocations(query, "Restaurants", signal, locale);
}

export async function reverseGeocodeMapLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
  locale = "en",
): Promise<GeocodedBangkokLocation> {
  const location = await reverseGeocodeMapLocationApi({
    latitude,
    longitude,
    language: locale,
  }, { signal, credentials: "include" });
  const normalized = toGeocodedLocation(location);
  if (!normalized) throw new Error("The map provider returned an invalid location.");
  return normalized;
}

export const BANGKOK_SEARCH_BOUNDS = BANGKOK_CITY_BOUNDS;
