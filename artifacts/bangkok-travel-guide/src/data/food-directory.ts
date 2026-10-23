import type { BangkokMapPlace } from './bangkok-map';
import { guideEntries, type GuideEntry } from './guide';
import establishmentsDirectory from './establishments-directory.json';
import bangkok400Directory from './bangkok-400-directory.json';

const foodGuideEntries = new Map(
  guideEntries.filter((entry) => entry.category === 'Food & drink').map((entry) => [entry.id, entry]),
);

function normalizeName(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

function sampleRatingFor(id: string, minimum: number, maximum: number) {
  let hash = 2166136261;
  for (const character of id) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const steps = Math.round((maximum - minimum) * 10);
  return Number((minimum + ((hash >>> 0) % (steps + 1)) / 10).toFixed(1));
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

function osmListingUrl(id: string) {
  const match = id.match(/^osm-food-(node|way|relation)-(\d+)$/);
  return match ? `https://www.openstreetmap.org/${match[1]}/${match[2]}` : undefined;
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
        sampleRating: sampleRatingFor(record.id ?? record.name, 4, 5),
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
    detail: record.details,
    directoryMetadata: {
      mainCategory: record.category,
      subcategory: '',
      serialNumber: record.serialNumber,
      sampleRating: sampleRatingFor(`bangkok-spot-${record.serialNumber}`, 3, 4),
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
