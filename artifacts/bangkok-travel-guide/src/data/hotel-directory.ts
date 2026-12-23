import type { BangkokMapPlace } from './bangkok-map';
import { guideCoordinates } from './coordinates';
import { guideEntries, type GuideEntry } from './guide';
import { formatSnapshotPrice, hotelRateSnapshots, type HotelRateSnapshot } from './hotel-rate-snapshot';
import hotelMapLocationData from './hotel-map-location-overrides.json';
import uploadedAgodaHotelPhotoIds from './uploaded-agoda-hotel-photo-ids.json';

const uploadedAgodaHotelPhotoIdSet = new Set(uploadedAgodaHotelPhotoIds as string[]);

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
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  website?: string;
  bookingUrl?: string;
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

const licensedHotelPhotos: Record<string, {
  file: string;
  alt: string;
  creator: string;
  source: string;
  license: string;
  licenseUrl: string;
}> = {
  'agoda-aloftbymarriottbangkoksukhumvit11': {
    file: 'hotel-licensed/aloft-sukhumvit-11.webp',
    alt: 'Exterior of Aloft Bangkok - Sukhumvit 11',
    creator: 'Medelam',
    source: 'https://commons.wikimedia.org/wiki/File:Aloft_Bangkok_-_Sukhumvit_11.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  'agoda-baiyokeboutiquehotel': {
    file: 'hotel-licensed/baiyoke-boutique.webp',
    alt: 'Entrance canopy at Baiyoke Boutique Hotel',
    creator: 'is_kyoto_jp',
    source: 'https://www.flickr.com/photos/47173486@N00/7030647261',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
  'agoda-baiyokeskyhotel': {
    file: 'hotel-licensed/baiyoke-sky-hotel.webp',
    alt: 'Baiyoke Sky Hotel tower in Bangkok',
    creator: 'Khaosaming',
    source: 'https://commons.wikimedia.org/wiki/File:Baiyoke_Tower_II_Bangkok_Thailand.jpg',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  'agoda-citadinessukhumvit11': {
    file: 'hotel-licensed/citadines-sukhumvit-11.webp',
    alt: 'Pool and fitness area at Citadines Bangkok Sukhumvit 11',
    creator: 'Farah3396',
    source: 'https://commons.wikimedia.org/wiki/File:Citadines_Bangkok_Sukhumvit_11.jpg',
    license: 'Public domain',
    licenseUrl: 'https://en.wikipedia.org/wiki/Public_domain',
  },
  'agoda-centuryparkhotelbangkok': {
    file: 'hotel-licensed/century-park-hotel.webp',
    alt: 'Century Park Hotel in Bangkok',
    creator: 'Jen Hunter',
    source: 'https://commons.wikimedia.org/wiki/File:Century_Park_Hotel_Bangkok.jpg',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
  'agoda-holidayinnbangkokbyihg': {
    file: 'hotel-licensed/holiday-inn-bangkok.webp',
    alt: 'Holiday Inn Bangkok hotel entrance',
    creator: 'Syced',
    source: 'https://commons.wikimedia.org/wiki/File:Holiday_Inn_Bangkok,_an_Ihg_Hotel.jpg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'agoda-hotelroyalbangkok': {
    file: 'hotel-licensed/hotel-royal-bangkok.webp',
    alt: 'Hotel Royal Bangkok entrance',
    creator: 'Syced',
    source: 'https://commons.wikimedia.org/wiki/File:Hotel_Royal_Bangkok.jpg',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'agoda-khaosanpalacehotel': {
    file: 'hotel-licensed/khaosan-palace-hotel.webp',
    alt: 'Khaosan Palace Hotel exterior on Khaosan Road',
    creator: 'calflier001',
    source: 'https://commons.wikimedia.org/wiki/File:KHOSAN_PALACE_HOTEL_BANGKOK_THAILAND_FEB_2012_(6840975860).jpg',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
  },
  'agoda-nanahotelbangkok': {
    file: 'hotel-licensed/nana-hotel-bangkok.webp',
    alt: 'Nana Hotel Bangkok entrance on Sukhumvit Road',
    creator: 'Blemished Paradise',
    source: 'https://commons.wikimedia.org/wiki/File:Nana_Hotel,_Bangkok_(37572118150).jpg',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
  },
  'agoda-ibisbangkoksiam': {
    file: 'hotel-licensed/ibis-bangkok-siam.webp',
    alt: 'Ibis Siam Hotel on a Bangkok street',
    creator: 'alexik',
    source: 'https://www.flickr.com/photos/44098626@N00/2174356223',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
  },
  'agoda-lebuaatstatetower': {
    file: 'hotel-licensed/lebua-state-tower.webp',
    alt: 'The Dome rooftop at lebua at State Tower in Bangkok',
    creator: 'Na derdingseben',
    source: 'https://commons.wikimedia.org/wiki/File:Lebua_at_State_Tower_IMG_1402_01.jpg',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  'agoda-novotelbangkokonsiamsquarehotel': {
    file: 'hotel-licensed/novotel-bangkok-siam-square.webp',
    alt: 'Entrance to Novotel Bangkok on Siam Square',
    creator: 'Syced',
    source: 'https://commons.wikimedia.org/wiki/File:Novotel_Bangkok_on_Siam_Square.jpg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'agoda-royalbenjahotel': {
    file: 'hotel-licensed/royal-benja.webp',
    alt: 'Royal Benja Hotel building on Sukhumvit Road',
    creator: 'ADwarf',
    source: 'https://commons.wikimedia.org/wiki/File:Royal_Benja_Hotel_Bangkok.jpg',
    license: 'Public domain',
    licenseUrl: 'https://en.wikipedia.org/wiki/Public_domain',
  },
  'agoda-zaynhotelbangkok': {
    file: 'hotel-licensed/zayn-hotel-bangkok.webp',
    alt: 'Zayn Hotel Bangkok building and entrance',
    creator: 'Syced',
    source: 'https://commons.wikimedia.org/wiki/File:Zayn_Hotel_Bangkok.jpg',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'agoda-thegrandfourwingsconventionhotel': {
    file: 'hotel-licensed/grand-fourwings.webp',
    alt: 'Grand Fourwings Convention Hotel building',
    creator: 'Syced',
    source: 'https://commons.wikimedia.org/wiki/File:The_Grand_Fourwings_Convention_Hotel_Bangkok.jpg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'agoda-tongtarariverviewhotel': {
    file: 'hotel-licensed/tongtara-riverview-hotel.webp',
    alt: 'Tongtara Riverview Hotel building in Bangkok',
    creator: 'Mj-bird',
    source: 'https://commons.wikimedia.org/wiki/File:Tongtara_Riverview_Hotel_in_Bangkok%2C.jpg',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
};

const rateSnapshotByName = new Map(hotelRateSnapshots.map((snapshot) => [normalizeName(snapshot.name), snapshot]));
const hotelMapLocations = hotelMapLocationData.locations as unknown as Record<string, {
  position: [number, number];
  address?: string;
}>;
const rateSnapshotAliases = new Map([
  ['sundayharbourviewsukhumvit50hotel', 'sukhumvit50hotel'],
]);

function rateSnapshotFor(name: string) {
  const normalized = normalizeName(name);
  return rateSnapshotByName.get(normalized)
    ?? rateSnapshotByName.get(rateSnapshotAliases.get(normalized) ?? '');
}

export function hasHotelRateSnapshot(listing: HotelDirectoryListing) {
  const snapshot = listing.rateSnapshot;
  return Boolean(
    snapshot
    && listing.name.trim()
    && snapshot.sourceFrames.length > 0
    && snapshot.evidence.length > 0,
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
  const licensedPhoto = rateSnapshot ? licensedHotelPhotos[rateSnapshot.id] : undefined;
  const verifiedHotelPhotoUrl = licensedPhoto ? `${import.meta.env.BASE_URL}${licensedPhoto.file}` : undefined;
  const uploadedAgodaPhotoUrl = rateSnapshot && uploadedAgodaHotelPhotoIdSet.has(rateSnapshot.id)
    ? `/api/storage/public-objects/hotel-photos/cleaned/agoda/${rateSnapshot.id}.webp`
    : undefined;
  const resolvedGuideEntry = guideEntry ? {
    ...guideEntry,
    position,
    ...(licensedPhoto && verifiedHotelPhotoUrl ? {
      imageUrl: verifiedHotelPhotoUrl,
      imageAlt: licensedPhoto.alt,
      imageCredit: `${licensedPhoto.creator} · ${licensedPhoto.license}`,
      imageSource: licensedPhoto.source,
      galleryImages: [
        {
          url: verifiedHotelPhotoUrl,
          alt: licensedPhoto.alt,
          credit: `${licensedPhoto.creator} · ${licensedPhoto.license}`,
          source: licensedPhoto.source,
        },
        ...(guideEntry.galleryImages ?? []),
      ],
    } : {}),
    nightlyPrice: rateSnapshot
      ? formatSnapshotPrice(rateSnapshot.currentPrice, rateSnapshot.currency) || 'Not listed'
      : guideEntry.nightlyPrice ?? guideEntry.price ?? 'Not listed',
    singleBed: guideEntry.singleBed ?? (rateSnapshot ? 'Not listed' : 'Check with hotel'),
    doubleBed: guideEntry.doubleBed ?? (rateSnapshot ? 'Not listed' : 'Check with hotel'),
  } : undefined;
  return {
    id: guideEntry?.id ?? place.id,
    name: guideEntry?.name ?? place.name,
    location: guideEntry?.location ?? place.address ?? rateSnapshot?.area ?? 'Location unavailable',
    ...(place.address ? { address: place.address } : {}),
    about: guideEntry?.detail ?? place.description ?? (rateSnapshot
      ? 'Agoda listing.'
      : `${place.propertyType || 'Hotel'} listed on OpenStreetMap.`),
    nightlyPrice: rateSnapshot
      ? formatSnapshotPrice(rateSnapshot.currentPrice, rateSnapshot.currency) || 'Not listed'
      : guideEntry?.nightlyPrice ?? guideEntry?.price ?? 'Not listed',
    singleBed: guideEntry?.singleBed ?? (rateSnapshot ? 'Not listed' : 'Check with hotel'),
    doubleBed: guideEntry?.doubleBed ?? (rateSnapshot ? 'Not listed' : 'Check with hotel'),
    position,
    imageUrl: verifiedHotelPhotoUrl ?? uploadedAgodaPhotoUrl ?? place.imageUrl ?? guideEntry?.imageUrl,
    imageAlt: licensedPhoto?.alt ?? (uploadedAgodaPhotoUrl ? `Photo of ${rateSnapshot?.name ?? place.name}` : undefined)
      ?? place.imageAlt ?? guideEntry?.imageAlt ?? `Photo of ${place.name}`,
    imageCredit: licensedPhoto
      ? `${licensedPhoto.creator} · ${licensedPhoto.license}`
      : uploadedAgodaPhotoUrl
        ? 'Agoda snapshot supplied by the project owner'
        : place.imageCredit ?? guideEntry?.imageCredit,
    imageSource: licensedPhoto?.source ?? (uploadedAgodaPhotoUrl ? undefined : place.imageSource ?? guideEntry?.imageSource),
    ...(licensedPhoto ? { imageLicense: licensedPhoto.license, imageLicenseUrl: licensedPhoto.licenseUrl } : {}),
    website: place.website ?? guideEntry?.link,
    sourceName: place.coordinatesSource === 'osm'
      ? 'OpenStreetMap'
      : guideEntry?.officialSource ?? 'Bangkok Transit Guide',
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
    const locationOverride = hotelMapLocations[snapshot.id];
    if (existing) {
      if (!existing.position && locationOverride) {
        existing.position = locationOverride.position;
        if (locationOverride.address) existing.address ??= locationOverride.address;
      }
      existing.rateSnapshot = snapshot;
      existing.nightlyPrice = formatSnapshotPrice(snapshot.currentPrice, snapshot.currency) || existing.nightlyPrice;
      if (existing.guideEntry) {
        existing.guideEntry.nightlyPrice = existing.nightlyPrice;
        existing.guideEntry.singleBed ??= 'Not listed';
        existing.guideEntry.doubleBed ??= 'Not listed';
      } else {
        if (existing.singleBed === 'Check with hotel') existing.singleBed = 'Not listed';
        if (existing.doubleBed === 'Check with hotel') existing.doubleBed = 'Not listed';
      }
      continue;
    }

    const licensedPhoto = licensedHotelPhotos[snapshot.id];
    const uploadedAgodaPhotoUrl = uploadedAgodaHotelPhotoIdSet.has(snapshot.id)
      ? `/api/storage/public-objects/hotel-photos/cleaned/agoda/${snapshot.id}.webp`
      : undefined;
    listings.push({
      id: snapshot.id,
      name: snapshot.name,
      location: snapshot.area || 'Location unavailable',
      ...(locationOverride ? {
        position: locationOverride.position,
        ...(locationOverride.address ? { address: locationOverride.address } : {}),
      } : {}),
      about: 'Agoda listing.',
      nightlyPrice: formatSnapshotPrice(snapshot.currentPrice, snapshot.currency) || 'Not listed',
      singleBed: 'Not listed',
      doubleBed: 'Not listed',
      sourceName: 'Agoda listing',
      rateSnapshot: snapshot,
    ...(licensedPhoto ? {
      imageUrl: `${import.meta.env.BASE_URL}${licensedPhoto.file}`,
      imageCredit: `${licensedPhoto.creator} · ${licensedPhoto.license}`,
      imageSource: licensedPhoto.source,
      imageLicense: licensedPhoto.license,
      imageLicenseUrl: licensedPhoto.licenseUrl,
      imageAlt: licensedPhoto.alt,
    } : uploadedAgodaPhotoUrl ? {
      imageUrl: uploadedAgodaPhotoUrl,
      imageAlt: `Photo of ${snapshot.name}`,
      imageCredit: 'Agoda snapshot supplied by the project owner',
    } : {}),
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

export function getLicensedHotelPhotoCredits() {
  return Object.entries(licensedHotelPhotos).map(([id, photo]) => ({
    title: hotelRateSnapshots.find((snapshot) => snapshot.id === id)?.name ?? id,
    credit: `${photo.creator} · ${photo.license}`,
    sourceUrl: photo.source,
    licenseUrl: photo.licenseUrl,
  }));
}
