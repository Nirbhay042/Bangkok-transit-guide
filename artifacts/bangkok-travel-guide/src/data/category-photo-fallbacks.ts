import type { GuideCategory } from './guide';
import {
  generalThaiFoodImageFiles,
  vegetarianThaiFoodImageFiles,
} from './food-photo-assets';

export type CategoryPhotoFallback = {
  url: string;
  alt: string;
};

const streetPhotoPool: CategoryPhotoFallback[] = [
  {
    url: new URL('../assets/category-fallbacks/bangkok-street-day.jpg', import.meta.url).href,
    alt: 'Representative Bangkok neighborhood street',
  },
  {
    url: new URL('../assets/category-fallbacks/bangkok-street-night.jpg', import.meta.url).href,
    alt: 'Representative Bangkok night-market street',
  },
];

const legacyFoodPhotoPool: CategoryPhotoFallback[] = [
  {
    url: new URL('../assets/category-fallbacks/thai-food-spread.jpg', import.meta.url).href,
    alt: 'Representative Thai food spread',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-street-food.jpg', import.meta.url).href,
    alt: 'Representative Thai street-food stall',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-pad-thai.jpg', import.meta.url).href,
    alt: 'Representative Bangkok pad thai dish',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-mango-sticky-rice.jpg', import.meta.url).href,
    alt: 'Representative Thai mango sticky rice',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-som-tam-grilled-chicken.jpg', import.meta.url).href,
    alt: 'Representative Thai papaya salad and grilled chicken',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-green-curry.jpg', import.meta.url).href,
    alt: 'Representative Thai green curry',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-thai-seafood.jpg', import.meta.url).href,
    alt: 'Representative Thai seafood meal',
  },
  {
    url: new URL('../assets/category-fallbacks/thai-food-bangkok-night-market.jpg', import.meta.url).href,
    alt: 'Representative Bangkok night-market food stall',
  },
];

const storedFoodImageBase = '/api/storage/public-objects/bangkok-food';

function getFilenameLabel(fileName: string) {
  return fileName
    .replace(/\.jpg$/i, '')
    .replace(/^thai-(?:veg|general)-card-\d+-/, '')
    .replace(/-/g, ' ');
}

function getStoredPhotoPool(
  fileNames: readonly string[],
  description: string,
): CategoryPhotoFallback[] {
  return fileNames.map((fileName) => ({
    url: `${storedFoodImageBase}/${fileName}`,
    alt: `${description}: ${getFilenameLabel(fileName)}`,
  }));
}

const vegetarianFoodPhotoPool = getStoredPhotoPool(
  vegetarianThaiFoodImageFiles,
  'Representative plant-based Thai food photo',
);

const generatedGeneralFoodPhotoPool: CategoryPhotoFallback[] = Object.entries(
  import.meta.glob<string>('../assets/category-fallbacks/thai-food-card-*.jpg', {
    eager: true,
    import: 'default',
    query: '?url',
  }),
)
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([filePath, url]) => ({
    url,
    alt: `Representative Thai food photo: ${getFilenameLabel(filePath.split('/').at(-1) ?? '')}`,
  }));

const generalFoodPhotoPool: CategoryPhotoFallback[] = [
  ...legacyFoodPhotoPool,
  ...generatedGeneralFoodPhotoPool,
  ...getStoredPhotoPool(
    generalThaiFoodImageFiles,
    'Representative Bangkok food or restaurant photo',
  ),
];

export type FoodCardPhotoPlan = {
  hideSourcePhoto: boolean;
  fallbackPhoto: CategoryPhotoFallback | null;
};

type FoodPhotoEntry = {
  id: string;
  name: string;
  imageUrl?: string;
  galleryImages?: readonly { url: string }[];
  directoryMetadata?: {
    foodPreference?: string;
    mainCategory?: string;
    subcategory?: string;
    exactRestaurantPhoto?: boolean;
  };
};

function needsPlantBasedPhoto(entry: FoodPhotoEntry) {
  const foodDetails = [
    entry.name,
    entry.directoryMetadata?.foodPreference,
    entry.directoryMetadata?.mainCategory,
    entry.directoryMetadata?.subcategory,
  ].filter(Boolean).join(' ').toLocaleLowerCase();
  return /\bveg(?:an|etarian)?\b|plant[- ]based|pure veg/.test(foodDetails);
}

function sourcePhotoUrls(entry: FoodPhotoEntry) {
  return [...new Set(
    entry.galleryImages?.length
      ? entry.galleryImages.map((photo) => photo.url)
      : entry.imageUrl
        ? [entry.imageUrl]
        : [],
  )];
}

export function planFoodCardPhotos(
  entries: readonly FoodPhotoEntry[],
  maxUsesPerImage = 5,
): Map<string, FoodCardPhotoPlan> {
  const usage = new Map<string, number>();
  const plans = new Map<string, FoodCardPhotoPlan>();
  let nextVegetarianFallbackIndex = 0;
  let nextGeneralFallbackIndex = 0;

  const recordUse = (url: string) => {
    usage.set(url, (usage.get(url) ?? 0) + 1);
  };

  const nextFallback = (pool: CategoryPhotoFallback[], vegetarian: boolean) => {
    let cursor = vegetarian ? nextVegetarianFallbackIndex : nextGeneralFallbackIndex;
    for (let offset = 0; offset < pool.length; offset += 1) {
      const index = (cursor + offset) % pool.length;
      const photo = pool[index];
      if ((usage.get(photo.url) ?? 0) >= maxUsesPerImage) continue;
      recordUse(photo.url);
      cursor = (index + 1) % pool.length;
      if (vegetarian) nextVegetarianFallbackIndex = cursor;
      else nextGeneralFallbackIndex = cursor;
      return photo;
    }
    return null;
  };

  const prioritizedEntries = [...entries].sort((left, right) => {
    const needsFallbackFirst = (entry: FoodPhotoEntry) =>
      (!entry.directoryMetadata?.exactRestaurantPhoto && needsPlantBasedPhoto(entry))
      || sourcePhotoUrls(entry).length === 0;
    return Number(needsFallbackFirst(right)) - Number(needsFallbackFirst(left));
  });

  for (const entry of prioritizedEntries) {
    const requiresPlantBasedPhoto = !entry.directoryMetadata?.exactRestaurantPhoto
      && needsPlantBasedPhoto(entry);
    const photoUrls = sourcePhotoUrls(entry);
    const canUseSourcePhotos = !requiresPlantBasedPhoto
      && photoUrls.length > 0
      && photoUrls.every((url) => (usage.get(url) ?? 0) < maxUsesPerImage);
    if (canUseSourcePhotos) photoUrls.forEach(recordUse);

    plans.set(entry.id, {
      hideSourcePhoto: requiresPlantBasedPhoto
        || (sourcePhotoUrls.length > 0 && !canUseSourcePhotos),
      // Reserve one fallback per card as a local image-failure backup. This
      // keeps the five-use ceiling even if an external source photo later fails.
      fallbackPhoto: nextFallback(
        requiresPlantBasedPhoto ? vegetarianFoodPhotoPool : generalFoodPhotoPool,
        requiresPlantBasedPhoto,
      ),
    });
  }

  return plans;
}

function stablePhotoIndex(id: string, count: number) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) % count;
}

export function getCategoryPhotoFallback(
  category: GuideCategory,
  id: string,
  name: string,
  unavailableUrls: ReadonlySet<string>,
): CategoryPhotoFallback | undefined {
  const pool = category === 'Streets & neighborhoods'
    ? streetPhotoPool
    : category === 'Food & drink'
      ? generalFoodPhotoPool
      : [];
  if (!pool.length) return undefined;

  const start = stablePhotoIndex(id, pool.length);
  for (let offset = 0; offset < pool.length; offset += 1) {
    const photo = pool[(start + offset) % pool.length];
    if (unavailableUrls.has(photo.url)) continue;
    return {
      ...photo,
      alt: category === 'Streets & neighborhoods'
        ? `Representative Bangkok street photo, not a verified photo of ${name}`
        : `Representative Thai food photo, not a photo of ${name}`,
    };
  }
  return undefined;
}
