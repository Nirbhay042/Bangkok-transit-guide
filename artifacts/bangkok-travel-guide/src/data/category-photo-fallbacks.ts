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
];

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
