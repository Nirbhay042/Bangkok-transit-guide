import { isPointInBangkok, type BangkokMapPlace } from './bangkok-map';
import { guideEntries, type GuideEntry } from './guide';
import establishmentsDirectory from './establishments-directory.json';
import bangkok400Directory from './bangkok-400-directory.json';
import { guideCoordinates } from './coordinates';

const foodGuideEntries = new Map(
  guideEntries.filter((entry) => entry.category === 'Food & drink').map((entry) => [entry.id, entry]),
);

function normalizeName(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

function sameVenueName(left: string, right: string) {
  const first = normalizeName(left);
  const second = normalizeName(right);
  if (first === second) return true;
  return (first === 'jayfai' && second === 'raanjayfai')
    || (first === 'raanjayfai' && second === 'jayfai');
}

function optionalText(value: string | null) {
  const cleaned = value?.trim();
  return cleaned || undefined;
}

function coordinatePair(latitude?: string | null, longitude?: string | null): [number, number] | undefined {
  if (!latitude || !longitude) return undefined;
  const position: [number, number] = [Number(latitude), Number(longitude)];
  return isPointInBangkok(position) ? position : undefined;
}

function osmListingUrl(id: string) {
  const match = id.match(/^osm-food-(node|way|relation)-(\d+)$/);
  return match ? `https://www.openstreetmap.org/${match[1]}/${match[2]}` : undefined;
}

function translateBangkokSpotDetails(area: string, source: string) {
  const descriptions: Array<{ sourcePhrase: string; text: string }> = [
    {
      sourcePhrase: 'temple & heritage site',
      text: 'A temple and heritage site featuring historic architecture, religious significance, and Thai culture.',
    },
    {
      sourcePhrase: 'boutique cafe',
      text: 'A boutique café known for specialty coffee, pastries, and Instagram-worthy interiors.',
    },
    {
      sourcePhrase: 'street food market stall',
      text: 'A street-food market stall serving authentic local Thai dishes and affordable street food.',
    },
    {
      sourcePhrase: 'rooftop lounge',
      text: 'A rooftop lounge with city skyline views, signature cocktails, and sunset atmosphere.',
    },
    {
      sourcePhrase: 'fine dining restaurant',
      text: 'A fine-dining restaurant offering gourmet dishes, Michelin recognition, and a luxury dining experience.',
    },
    {
      sourcePhrase: 'night market zone',
      text: 'A night-market area for late-night shopping, local snacks, clothing, and live music.',
    },
    {
      sourcePhrase: 'community park & garden',
      text: 'A community park and garden with greenery, jogging trails, a peaceful atmosphere, and room to unwind.',
    },
    {
      sourcePhrase: 'live music bar & pub',
      text: 'A live-music bar and pub featuring live bands, craft beer, and a lively nightlife atmosphere.',
    },
    {
      sourcePhrase: 'riverside pier & market',
      text: 'A riverside pier and market with Chao Phraya River views, seafood dining, and local handicrafts.',
    },
    {
      sourcePhrase: 'vegan & organic eatery',
      text: 'A vegan and organic eatery serving plant-based Thai food, smoothie bowls, and organic salads.',
    },
  ];
  const match = descriptions.find(({ sourcePhrase }) => source.includes(sourcePhrase));
  return match ? `${match.text} Located in ${area}.` : source;
}

export function buildFoodDirectory(places: BangkokMapPlace[]): GuideEntry[] {
  const listings = new Map<string, GuideEntry>();

  for (const place of places) {
    const address = place.address?.trim();
    if (
      place.category !== 'Restaurants'
      || !place.addressIsExact
      || !address
      || !place.imageUrl
    ) continue;

    const guideEntry = place.guideEntryId ? foodGuideEntries.get(place.guideEntryId) : undefined;
    const guidePhotoMatchesVenue = Boolean(
      guideEntry?.imageUrl === place.imageUrl
      && guideEntry.imageUrl
      && !guideEntry.imageAlt?.toLocaleLowerCase().includes('not photographed')
      && sameVenueName(place.name, guideEntry.name),
    );

    // A fuzzy OSM-to-guide name match can inherit the wrong guide photo. Keep
    // that image only when the venue names match; otherwise require an OSM photo.
    if (guideEntry?.imageUrl === place.imageUrl && !guidePhotoMatchesVenue) continue;

    const mapUrl = osmListingUrl(place.id);
    const name = guidePhotoMatchesVenue ? guideEntry!.name : place.name;
    const key = `${normalizeName(name)}|${normalizeName(address)}`;
    if (listings.has(key)) continue;

    listings.set(key, {
      id: guidePhotoMatchesVenue ? guideEntry!.id : place.id,
      category: 'Food & drink',
      name,
      location: address,
      position: place.position,
      locationIsExact: true,
      detail: '',
      advice: '',
      imageUrl: place.imageUrl,
      imageAlt: guidePhotoMatchesVenue
        ? guideEntry!.imageAlt ?? `Photo of ${name}`
        : `Photo listed for ${name} in OpenStreetMap`,
      imageCredit: guidePhotoMatchesVenue
        ? guideEntry!.imageCredit
        : 'Photo linked from OpenStreetMap listing',
      imageSource: guidePhotoMatchesVenue
        ? guideEntry!.imageSource ?? guideEntry!.link
        : mapUrl,
    });
  }

  for (const guideEntry of foodGuideEntries.values()) {
    if (!guideEntry.imageUrl || guideEntry.imageAlt?.toLocaleLowerCase().includes('not photographed')) continue;
    const alreadyListed = [...listings.values()].some((listing) => sameVenueName(listing.name, guideEntry.name));
    if (alreadyListed) continue;

    listings.set(`guide:${guideEntry.id}`, {
      id: guideEntry.id,
      category: 'Food & drink',
      name: guideEntry.name,
      location: guideEntry.location,
      position: guideCoordinates[guideEntry.id],
      locationIsExact: false,
      detail: '',
      advice: '',
      imageUrl: guideEntry.imageUrl,
      imageAlt: guideEntry.imageAlt,
      imageCredit: guideEntry.imageCredit,
      imageSource: guideEntry.imageSource ?? guideEntry.link,
    });
  }

  const importedListings = establishmentsDirectory.map((record): GuideEntry => {
    const matchingEntry = [...listings.values()].find((listing) => sameVenueName(listing.name, record.name));
    const guideEntry = [...foodGuideEntries.values()].find((entry) => sameVenueName(entry.name, record.name));
    const fullAddress = optionalText(record.fullAddress);
    const areaDistrict = optionalText(record.areaDistrict);
    const hasVerifiedMapAddress = Boolean(matchingEntry?.locationIsExact && matchingEntry.location);
    const location = fullAddress || (hasVerifiedMapAddress ? matchingEntry!.location : undefined) || areaDistrict || 'Location not provided';
    const imageEntry = matchingEntry?.imageUrl ? matchingEntry : guideEntry?.imageUrl ? guideEntry : undefined;
    const listingUrl = optionalText(record.listingUrl);
    const officialWebsite = optionalText(record.officialWebsite);

    return {
      id: `directory-${(record.id ?? record.name).toLocaleLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
      category: 'Food & drink',
      name: record.name,
      location,
      position: coordinatePair(record.latitude, record.longitude)
        ?? matchingEntry?.position
        ?? (guideEntry ? guideCoordinates[guideEntry.id] : undefined),
      locationLabel: fullAddress
        ? 'Address as listed'
        : hasVerifiedMapAddress
          ? 'Verified map address'
          : areaDistrict
            ? 'Area / district'
            : 'Location not provided',
      locationIsExact: Boolean(fullAddress || hasVerifiedMapAddress),
      detail: '',
      price: optionalText(record.priceRange),
      link: officialWebsite || listingUrl,
      imageUrl: imageEntry?.imageUrl,
      imageAlt: imageEntry?.imageAlt,
      imageCredit: imageEntry?.imageCredit,
      imageSource: imageEntry?.imageSource ?? imageEntry?.link,
      directoryMetadata: {
        mainCategory: record.mainCategory ?? 'Uncategorized',
        subcategory: record.subcategory ?? '',
        areaDistrict,
        postalCode: optionalText(record.postalCode),
        phoneNumber: optionalText(record.phoneNumber),
        officialWebsite,
        listingUrl,
        rating: optionalText(record.rating),
        reviewCount: optionalText(record.reviewCount),
        openingHours: optionalText(record.openingHours),
        servicesNotes: optionalText(record.servicesNotes),
        dataSource: optionalText(record.dataSource),
        verificationDate: optionalText(record.verificationDate),
        verificationNote: optionalText(record.verificationNote),
        latitude: optionalText(record.latitude),
        longitude: optionalText(record.longitude),
      },
    };
  });
  const importedNames = new Set([
    ...importedListings.map((entry) => normalizeName(entry.name)),
    ...bangkok400Directory.map((record) => normalizeName(record.name)),
  ]);
  const additionalMapListings = [...listings.values()].filter((entry) => !importedNames.has(normalizeName(entry.name)));

  const bangkok400Listings: GuideEntry[] = bangkok400Directory.map((record) => ({
    id: `bangkok-spot-${record.serialNumber}`,
    category: 'Food & drink',
    name: record.name,
    location: record.area,
    locationLabel: 'Area / district',
    locationIsExact: false,
    detail: translateBangkokSpotDetails(record.area, record.details),
    directoryMetadata: {
      mainCategory: record.category,
      subcategory: '',
      serialNumber: record.serialNumber,
      areaDistrict: record.area,
      foodPreference: record.foodPreference,
    },
  }));

  const existingDirectoryListings = [...importedListings, ...additionalMapListings].sort((a, b) => {
    if (Boolean(a.directoryMetadata) !== Boolean(b.directoryMetadata)) return a.directoryMetadata ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return [...bangkok400Listings, ...existingDirectoryListings];
}
