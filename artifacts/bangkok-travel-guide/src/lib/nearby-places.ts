import { searchNearbyMapPlaces as searchNearbyMapPlacesApi } from "@workspace/api-client-react";
import type { SearchNearbyMapPlacesParams } from "@workspace/api-client-react";
import type { BangkokMapPlace, MapCategory } from "../data/bangkok-map";

export type NearbySearchIntent = {
  category: MapCategory | "all";
  label: string;
};

const MAP_CATEGORIES: MapCategory[] = [
  "Attractions",
  "Hotels",
  "Shopping",
  "Restaurants",
  "Parks",
  "Temples",
  "Metro stations",
  "Hospitals",
  "Pharmacies",
];

export function parseNearbySearchIntent(query: string): NearbySearchIntent | null {
  const normalized = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  const isNearbySearch = /\bnear\s+(?:me|my location)\b|\bnearby\b|\bclose\s+to\s+me\b|\baround\s+me\b/.test(normalized);
  if (!isNearbySearch) return null;

  const terms = normalized.replace(/\bnear\s+(?:me|my location)\b|\bnearby\b|\bclose\s+to\s+me\b|\baround\s+me\b/g, " ").trim();
  if (/\b(hotels?|hostels?|guest\s*houses?|motels?|resorts?)\b/.test(terms)) return { category: "Hotels", label: "Hotels" };
  if (/\b(restor\w*|restaurants?|cafes?|coffee|food|fast\s*food)\b/.test(terms)) return { category: "Restaurants", label: "Restaurants & cafés" };
  if (/\b(hospitals?|clinics?|doctors?|medical|emergency)\b/.test(terms)) return { category: "Hospitals", label: "Hospitals & clinics" };
  if (/\b(pharmacies|pharmacy|chemist|drugstore|medicine)\b/.test(terms)) return { category: "Pharmacies", label: "Pharmacies" };
  if (/\b(shopping|shops?|malls?|supermarkets?|groceries|grocery|market)\b/.test(terms)) return { category: "Shopping", label: "Shopping" };
  if (/\b(parks?|gardens?)\b/.test(terms)) return { category: "Parks", label: "Parks & gardens" };
  if (/\b(temples?|wats?|churches|mosques|shrines)\b/.test(terms)) return { category: "Temples", label: "Temples & places of worship" };
  if (/\b(attractions?|sights?|museums?|monuments?|landmarks?|things\s+to\s+do)\b/.test(terms)) return { category: "Attractions", label: "Attractions" };
  return { category: "all", label: "Places" };
}

function isMapCategory(value: string): value is MapCategory {
  return MAP_CATEGORIES.includes(value as MapCategory);
}

export async function searchNearbyPlaces(
  center: [number, number],
  category: MapCategory | "all",
  signal?: AbortSignal,
): Promise<BangkokMapPlace[]> {
  const [latitude, longitude] = center;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("A valid device location is needed to search nearby places.");
  }
  const response = await searchNearbyMapPlacesApi({
    latitude,
    longitude,
    category: category as SearchNearbyMapPlacesParams["category"],
    radiusMeters: 5_000,
  }, { signal, credentials: "include" });
  return response.places.flatMap((place) => {
    if (!isMapCategory(place.category)
      || !Number.isFinite(place.latitude)
      || !Number.isFinite(place.longitude)) return [];
    return [{
      id: place.id,
      name: place.name,
      position: [place.latitude, place.longitude],
      category: place.category,
      coordinatesSource: "osm",
      ...(place.description ? { description: place.description } : {}),
      ...(place.address ? { address: place.address } : {}),
    }];
  });
}
