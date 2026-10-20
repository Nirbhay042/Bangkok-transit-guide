import type { BangkokMapPlace } from './bangkok-map';
import { guideEntries, type GuideEntry } from './guide';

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

  return [...listings.values()].sort((a, b) => a.name.localeCompare(b.name));
}
