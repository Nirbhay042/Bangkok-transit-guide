import { guideCoordinates } from './coordinates';
import { guideEntries, type GuideCategory } from './guide';

export type MapCategory = 'Attractions' | 'Hotels' | 'Shopping' | 'Restaurants' | 'Parks' | 'Temples' | 'Metro stations';

export const BANGKOK_CITY_BOUNDS: [[number, number], [number, number]] = [
  [13.49, 100.32],
  [14.02, 100.95],
];

export type BangkokMapPlace = {
  id: string;
  name: string;
  description?: string;
  position: [number, number];
  category: MapCategory;
  guideCategory?: GuideCategory;
  guideEntryId?: string;
  coordinatesSource?: 'guide' | 'osm';
  stars?: string;
  address?: string;
  addressIsExact?: boolean;
  website?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
  openingHours?: string;
  cuisine?: string;
  operator?: string;
  phone?: string;
  propertyType?: string;
};

const knownAttractionCategories: Record<string, MapCategory> = {
  'grand-palace': 'Attractions',
  'wat-pho': 'Temples',
  'wat-arun': 'Temples',
  chatuchak: 'Shopping',
  lumphini: 'Parks',
};

const extraPlaces: BangkokMapPlace[] = [
  {
    id: 'siam-paragon',
    name: 'Siam Paragon',
    description: 'A large shopping and dining complex in the Siam district, beside the BTS Siam interchange.',
    position: [13.7466, 100.5347],
    category: 'Shopping',
    guideCategory: 'Places to see',
    coordinatesSource: 'guide',
  },
  {
    id: 'jim-thompson-house',
    name: 'Jim Thompson House',
    description: 'A museum complex of traditional Thai houses and collections associated with American silk entrepreneur Jim Thompson.',
    position: [13.7492, 100.5282],
    category: 'Attractions',
    guideCategory: 'Places to see',
    coordinatesSource: 'guide',
  },
];

const guidePlaces: BangkokMapPlace[] = guideEntries.flatMap((entry): BangkokMapPlace[] => {
  const position = guideCoordinates[entry.id];
  if (!position) return [];

  if (entry.category === 'Food & drink') {
    return [{
      id: `guide-${entry.id}`,
      name: entry.name,
      description: `${entry.detail} ${entry.location}.`,
      position,
      category: 'Restaurants',
      guideCategory: entry.category,
      guideEntryId: entry.id,
      coordinatesSource: 'guide',
      ...(entry.imageUrl ? { imageUrl: entry.imageUrl, imageAlt: entry.imageAlt, imageCredit: entry.imageCredit } : {}),
    }];
  }

  if (entry.category === 'Places to see') {
    const category = knownAttractionCategories[entry.id] ?? 'Attractions';
    return [{
      id: `guide-${entry.id}`,
      name: entry.name,
      description: `${entry.detail} ${entry.location}.`,
      position,
      category,
      guideCategory: entry.category,
      guideEntryId: entry.id,
      coordinatesSource: 'guide',
      ...(entry.imageUrl ? { imageUrl: entry.imageUrl, imageAlt: entry.imageAlt, imageCredit: entry.imageCredit } : {}),
    }];
  }

  if (entry.category === 'Streets & neighborhoods') {
    return [{
      id: `guide-${entry.id}`,
      name: entry.name,
      description: `${entry.detail} ${entry.location}.`,
      position,
      category: 'Attractions',
      guideCategory: entry.category,
      coordinatesSource: 'guide',
    }];
  }
  return [];
});

export const bangkokMapPlaces: BangkokMapPlace[] = [...guidePlaces, ...extraPlaces];

export const mapCategories: MapCategory[] = [
  'Attractions',
  'Hotels',
  'Shopping',
  'Restaurants',
  'Metro stations',
  'Parks',
  'Temples',
];

export function isPointInBangkok([latitude, longitude]: [number, number]) {
  const [[south, west], [north, east]] = BANGKOK_CITY_BOUNDS;
  return latitude >= south && latitude <= north && longitude >= west && longitude <= east;
}

export function categoryGuideTarget(category: MapCategory): GuideCategory | undefined {
  if (category === 'Restaurants') return 'Food & drink';
  if (category === 'Metro stations') return 'Metro & transit';
  if (category === 'Hotels') return 'Hotels';
  if (category === 'Attractions' || category === 'Parks' || category === 'Temples' || category === 'Shopping') {
    return 'Places to see';
  }
  return undefined;
}
