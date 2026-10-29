import type { GuideCategory } from './guide';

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

const foodPhotoPool: CategoryPhotoFallback[] = [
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

export type FoodCardPhotoPlan = {
  hideSourcePhoto: boolean;
  fallbackPhoto: CategoryPhotoFallback | null;
};

type FoodPhotoEntry = {
  id: string;
  imageUrl?: string;
  galleryImages?: readonly { url: string }[];
};

export function planFoodCardPhotos(
  entries: readonly FoodPhotoEntry[],
  maxUsesPerImage = 5,
): Map<string, FoodCardPhotoPlan> {
  const usage = new Map<string, number>();
  const plans = new Map<string, FoodCardPhotoPlan>();
  let nextFallbackIndex = 0;

  const recordUse = (url: string) => {
    usage.set(url, (usage.get(url) ?? 0) + 1);
  };

  const nextFallback = () => {
    for (let offset = 0; offset < foodPhotoPool.length; offset += 1) {
      const index = (nextFallbackIndex + offset) % foodPhotoPool.length;
      const photo = foodPhotoPool[index];
      if ((usage.get(photo.url) ?? 0) >= maxUsesPerImage) continue;
      recordUse(photo.url);
      nextFallbackIndex = (index + 1) % foodPhotoPool.length;
      return photo;
    }
    return null;
  };

  for (const entry of entries) {
    const sourcePhotoUrl = entry.galleryImages?.[0]?.url ?? entry.imageUrl;
    if (sourcePhotoUrl && (usage.get(sourcePhotoUrl) ?? 0) < maxUsesPerImage) {
      recordUse(sourcePhotoUrl);
      plans.set(entry.id, { hideSourcePhoto: false, fallbackPhoto: null });
      continue;
    }

    plans.set(entry.id, {
      hideSourcePhoto: Boolean(sourcePhotoUrl),
      fallbackPhoto: nextFallback(),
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
      ? foodPhotoPool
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
