import type { BangkokMapPlace } from './bangkok-map';
import { guideCoordinates } from './coordinates';
import { guideEntries, type GuideEntry } from './guide';
import { formatSnapshotPrice, hotelRateSnapshots, type HotelRateSnapshot } from './hotel-rate-snapshot';
import thumbnailIds from './agoda-hotel-thumbnails.json';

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
  rateSnapshot?: HotelRateSnapshot;
};

function normalizeName(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

const rateSnapshotByName = new Map(hotelRateSnapshots.map((snapshot) => [normalizeName(snapshot.name), snapshot]));
const hotelThumbnailIds = new Set(thumbnailIds as string[]);
const rateSnapshotAliases = new Map([
  ['sundayharbourviewsukhumvit50hotel', 'sukhumvit50hotel'],
]);

function rateSnapshotFor(name: string) {
  const normalized = normalizeName(name);
  return rateSnapshotByName.get(normalized)
    ?? rateSnapshotByName.get(rateSnapshotAliases.get(normalized) ?? '');
}

function rateSnapshotImageUrl(snapshot?: HotelRateSnapshot) {
  return snapshot && hotelThumbnailIds.has(snapshot.id)
    ? `${import.meta.env.BASE_URL}hotel-snapshot/${snapshot.id}.jpg`
    : undefined;
}

function numericSnapshotPrice(value: string) {
  if (!formatSnapshotPrice(value)) return undefined;
  const amount = Number(value.replace(/[^\d]/g, ''));
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

export function hasCompleteHotelDetails(listing: HotelDirectoryListing) {
  const snapshot = listing.rateSnapshot;
  if (!snapshot || !listing.address?.trim() || !rateSnapshotImageUrl(snapshot)) return false;

  const currentPrice = numericSnapshotPrice(snapshot.currentPrice);
  const originalPrice = numericSnapshotPrice(snapshot.originalPrice);
  const hasRating = /\d(?:\.\d+)?/.test(snapshot.rating);

  return Boolean(
    hasRating
    && currentPrice
    && originalPrice
    && currentPrice < originalPrice
    && snapshot.guests === 2,
  );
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
  const rateSnapshot = rateSnapshotFor(guideEntry?.name ?? place.name) ?? rateSnapshotFor(place.name);
  const snapshotImageUrl = rateSnapshotImageUrl(rateSnapshot);
  const resolvedGuideEntry = guideEntry ? {
    ...guideEntry,
    position,
    ...(snapshotImageUrl ? {
      imageUrl: snapshotImageUrl,
      imageAlt: `Hotel photo shown for ${guideEntry.name} in the uploaded Agoda search video`,
      imageCredit: 'Agoda video snapshot',
      imageSource: '',
      galleryImages: [
        {
          url: snapshotImageUrl,
          alt: `Hotel photo shown for ${guideEntry.name} in the uploaded Agoda search video`,
          credit: 'Agoda video snapshot',
          source: '',
        },
        ...(guideEntry.galleryImages ?? []),
      ],
    } : {}),
    nightlyPrice: rateSnapshot
      ? formatSnapshotPrice(rateSnapshot.currentPrice) || 'Not shown in video'
      : guideEntry.nightlyPrice ?? guideEntry.price ?? 'Not listed',
    singleBed: guideEntry.singleBed ?? (rateSnapshot ? 'Not shown in video' : 'Check with hotel'),
    doubleBed: guideEntry.doubleBed ?? (rateSnapshot ? 'Not shown in video' : 'Check with hotel'),
  } : undefined;
  return {
    id: guideEntry?.id ?? place.id,
    name: guideEntry?.name ?? place.name,
    location: guideEntry?.location ?? place.address ?? 'Bangkok, Thailand',
    ...(place.address ? { address: place.address } : {}),
    about: guideEntry?.detail ?? place.description ?? (rateSnapshot
      ? 'This hotel appeared in the Agoda results shown in the uploaded video.'
      : `${place.propertyType || 'Hotel'} listed on OpenStreetMap.`),
    nightlyPrice: rateSnapshot
      ? formatSnapshotPrice(rateSnapshot.currentPrice) || 'Not shown in video'
      : guideEntry?.nightlyPrice ?? guideEntry?.price ?? 'Not listed',
    singleBed: guideEntry?.singleBed ?? (rateSnapshot ? 'Not shown in video' : 'Check with hotel'),
    doubleBed: guideEntry?.doubleBed ?? (rateSnapshot ? 'Not shown in video' : 'Check with hotel'),
    position,
    imageUrl: snapshotImageUrl ?? place.imageUrl ?? guideEntry?.imageUrl,
    imageAlt: snapshotImageUrl
      ? `Hotel photo shown for ${guideEntry?.name ?? place.name} in the uploaded Agoda search video`
      : place.imageAlt ?? guideEntry?.imageAlt ?? `Photo of ${place.name}`,
    imageCredit: snapshotImageUrl ? 'Agoda video snapshot' : place.imageCredit ?? guideEntry?.imageCredit,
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
    ...(rateSnapshot ? { rateSnapshot } : {}),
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

  for (const snapshot of hotelRateSnapshots) {
    const existing = listings.find((listing) => normalizeName(listing.name) === normalizeName(snapshot.name));
    if (existing) {
      existing.rateSnapshot = snapshot;
      existing.nightlyPrice = formatSnapshotPrice(snapshot.currentPrice) || existing.nightlyPrice;
      if (existing.guideEntry) {
        existing.guideEntry.nightlyPrice = existing.nightlyPrice;
        existing.guideEntry.singleBed ??= 'Not shown in video';
        existing.guideEntry.doubleBed ??= 'Not shown in video';
      } else {
        if (existing.singleBed === 'Check with hotel') existing.singleBed = 'Not shown in video';
        if (existing.doubleBed === 'Check with hotel') existing.doubleBed = 'Not shown in video';
      }
      continue;
    }

    listings.push({
      id: snapshot.id,
      name: snapshot.name,
      location: snapshot.area || 'Bangkok, Thailand',
      about: 'This hotel appeared in the Agoda results shown in the uploaded video.',
      nightlyPrice: formatSnapshotPrice(snapshot.currentPrice) || 'Not shown in video',
      singleBed: 'Not shown in video',
      doubleBed: 'Not shown in video',
      sourceName: 'Agoda video snapshot',
      rateSnapshot: snapshot,
      ...(rateSnapshotImageUrl(snapshot) ? {
        imageUrl: rateSnapshotImageUrl(snapshot),
        imageCredit: 'Agoda video snapshot',
      } : {}),
      imageAlt: `Hotel image for ${snapshot.name}`,
    });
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
