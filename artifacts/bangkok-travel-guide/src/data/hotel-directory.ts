import type { BangkokMapPlace } from './bangkok-map';
import { guideCoordinates } from './coordinates';
import { guideEntries, type GuideEntry } from './guide';

export type HotelDirectoryListing = {
  id: string;
  name: string;
  location: string;
  address?: string;
  about: string;
  nightlyPrice: string;
  singleBed: string;
  doubleBed: string;
  position?: [number, number];
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
  website?: string;
  sourceName: string;
  sourceUrl?: string;
  propertyType?: string;
  stars?: string;
  guideEntry?: GuideEntry;
};

function normalizeName(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

function guideEntryFor(place: BangkokMapPlace, hotels: GuideEntry[]) {
  if (place.guideEntryId) {
    const matched = hotels.find((entry) => entry.id === place.guideEntryId);
    if (matched) return matched;
  }
  const normalized = normalizeName(place.name);
  return hotels.find((entry) => {
    const candidate = normalizeName(entry.name);
    return candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate);
  });
}

function hotelListing(place: BangkokMapPlace, guideEntry?: GuideEntry): HotelDirectoryListing {
  const position = place.position;
  const osmObject = place.id.match(/^osm-hotel-(node|way|relation)-(\d+)$/);
  const resolvedGuideEntry = guideEntry ? {
    ...guideEntry,
    position,
    nightlyPrice: guideEntry.nightlyPrice ?? guideEntry.price ?? 'Not listed',
    singleBed: guideEntry.singleBed ?? 'Check with hotel',
    doubleBed: guideEntry.doubleBed ?? 'Check with hotel',
  } : undefined;
  return {
    id: guideEntry?.id ?? place.id,
    name: guideEntry?.name ?? place.name,
    location: guideEntry?.location ?? place.address ?? 'Bangkok, Thailand',
    ...(place.address ? { address: place.address } : {}),
    about: guideEntry?.detail ?? place.description ?? `${place.propertyType || 'Hotel'} listed on OpenStreetMap.`,
    nightlyPrice: guideEntry?.nightlyPrice ?? guideEntry?.price ?? 'Not listed',
    singleBed: guideEntry?.singleBed ?? 'Check with hotel',
    doubleBed: guideEntry?.doubleBed ?? 'Check with hotel',
    position,
    imageUrl: place.imageUrl ?? guideEntry?.imageUrl,
    imageAlt: place.imageAlt ?? guideEntry?.imageAlt ?? `Photo of ${place.name}`,
    imageCredit: place.imageCredit ?? guideEntry?.imageCredit,
    website: place.website ?? guideEntry?.link,
    sourceName: place.coordinatesSource === 'osm'
      ? 'OpenStreetMap'
      : guideEntry?.officialSource ?? 'Bangkok Travel Guide',
    ...(place.coordinatesSource === 'osm'
      ? {
          sourceUrl: osmObject
            ? `https://www.openstreetmap.org/${osmObject[1]}/${osmObject[2]}`
            : `https://www.openstreetmap.org/?mlat=${position[0]}&mlon=${position[1]}#map=18/${position[0]}/${position[1]}`,
        }
      : guideEntry?.link ? { sourceUrl: guideEntry.link } : {}),
    propertyType: place.propertyType,
    stars: place.stars,
    guideEntry: resolvedGuideEntry,
  };
}

export function buildHotelDirectory(osmHotels: BangkokMapPlace[]): HotelDirectoryListing[] {
  const guideHotels = guideEntries.filter((entry) => entry.category === 'Hotels');
  const matchedGuideIds = new Set<string>();
  const listings = osmHotels.map((place) => {
    const matched = guideEntryFor(place, guideHotels);
    if (matched) matchedGuideIds.add(matched.id);
    return hotelListing(place, matched);
  });

  for (const entry of guideHotels) {
    if (matchedGuideIds.has(entry.id)) continue;
    const position = guideCoordinates[entry.id];
    const place: BangkokMapPlace = {
      id: `guide-${entry.id}`,
      name: entry.name,
      description: entry.detail,
      position: position ?? [0, 0],
      category: 'Hotels',
      ...(position ? { coordinatesSource: 'guide' as const } : {}),
      ...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {}),
      ...(entry.imageAlt ? { imageAlt: entry.imageAlt } : {}),
      ...(entry.imageCredit ? { imageCredit: entry.imageCredit } : {}),
      ...(entry.link ? { website: entry.link } : {}),
    };
    const listing = hotelListing(place, entry);
    if (!position) {
      listing.position = undefined;
      if (listing.guideEntry) listing.guideEntry.position = undefined;
    }
    listings.push(listing);
  }

  const unique = new Map<string, HotelDirectoryListing>();
  for (const listing of listings) {
    const point = listing.position ? `${listing.position[0].toFixed(4)}:${listing.position[1].toFixed(4)}` : 'no-location';
    const key = listing.guideEntry ? `guide:${listing.guideEntry.id}` : `${normalizeName(listing.name)}:${point}`;
    const existing = unique.get(key);
    if (!existing || (!existing.guideEntry && listing.guideEntry)) unique.set(key, listing);
  }

  return [...unique.values()].sort((a, b) => {
    if (Boolean(a.guideEntry) !== Boolean(b.guideEntry)) return a.guideEntry ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}
