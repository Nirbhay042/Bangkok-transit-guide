import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { Link } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Bookmark, Building2, Landmark, LocateFixed, LoaderCircle, MapPin, Plus, Search, SlidersHorizontal, Utensils, X } from 'lucide-react';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  getListAdminHotelCardOverridesQueryKey,
  getListFavoritesQueryKey,
  getListReviewSummariesQueryKey,
  getListPublicHotelCardOverridesQueryKey,
  useGetCurrentPremiumPass,
  useGetSubscriptionAccessPolicy,
  useListFavorites,
  useListPublicHotelCardOverrides,
  useListReviewSummaries,
  useRemoveFavorite,
  useSaveFavorite,
  useCompleteAdminContentMediaUpload,
  useCreateAdminHotelCard,
  useHideAdminHotelCard,
  useRequestAdminContentMediaUpload,
  useUpdateAdminHotelCardOverride,
  type AdminContentMediaUploadInput,
  type HotelCardOverrideData,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { DirectoryAutocomplete, type DirectorySearchSuggestion } from '../components/DirectoryAutocomplete';
import { GuideCard } from '../components/GuideCard';
import { HotelListingCard } from '../components/HotelListingCard';
import HotelVideoDirectory, { type HotelVideoListing } from '../components/HotelVideoDirectory';
import { HotelCardAdminControls, type HotelCardAdminActions } from '../components/HotelCardAdminControls';
import { HotelCardCreateDialog } from '../components/HotelCardCreateDialog';
import { PremiumLockedCard, PremiumUnlockDialog, type LockedPremiumItem } from '../components/PremiumUnlock';
import { SeoFaqSection } from '../components/SeoFaqSection';
import { buildHotelDirectory, hasHotelRateSnapshot, type HotelDirectoryListing } from '../data/hotel-directory';
import { parseHotelPrice } from '../data/hotel-rate-snapshot';
import { hotelVideoListings } from '../data/hotel-video-listings';
import { buildFoodDirectory } from '../data/food-directory';
import { isPointInBangkok, type BangkokMapPlace } from '../data/bangkok-map';
import { guideEntries, type GuideCategory, type GuideEntry } from '../data/guide';
import { planFoodCardPhotos } from '../data/category-photo-fallbacks';
import { curatedPlacePhotos } from '../data/place-photos';
import { guideCoordinates } from '../data/coordinates';
import { getGuideDetailPath } from '../lib/seo';
import { readGuestFavoriteIds, saveGuestFavoriteIds } from '../lib/guestFavorites';
import { streetParts, streetPartById } from '../data/street-parts';
import { popularPlaceParts, popularPlacePartById } from '../data/popular-place-parts';
import { fetchBangkokHotels, fetchBangkokMapPlaces, getCachedBangkokHotels, getCachedBangkokMapPlaces } from '../lib/overpass-hotels';
import { googleMapsLocationUrl, openGoogleMapsLocation } from '../lib/google-maps-url';
import { trackAnalyticsFeature } from '../lib/siteAnalyticsEvents';
import { parseCurrencyAmount, useLocalCurrency } from '../lib/currencyDisplay';
import {
  applyHotelDirectoryOverride,
  applyHotelVideoOverride,
  makeCustomHotelDirectoryListing,
  makeCustomHotelVideoListing,
  makeHotelCardOverrideMap,
} from '../lib/hotel-card-overrides';
import { useAdminAccess } from '../hooks/useAdminAccess';

const MetroMapPlanner = lazy(() => import('../components/MetroMapPlanner').then((module) => ({
  default: module.MetroMapPlanner,
})));

const categoryIntro: Record<GuideCategory, string> = {
  Hotels: '',
  'Food & drink': 'Find restaurants, street food and cafés across Bangkok.',
  'Metro & transit': '',
  'Streets & neighborhoods': 'Explore Bangkok markets and neighborhoods by name and area.',
  'Places to see': 'Browse temples, parks, museums and Bangkok landmarks.',
};

function displayCategoryName(category: GuideCategory) {
  if (category === 'Food & drink') return 'Restaurants';
  if (category === 'Streets & neighborhoods') return 'Markets';
  if (category === 'Places to see') return 'Attractions';
  if (category === 'Metro & transit') return 'Metro';
  return category;
}

function distanceBetweenMeters(from: [number, number], to: [number, number]) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const [lat1, lon1] = from;
  const [lat2, lon2] = to;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function hotelDirectoryAdminData(listing: HotelDirectoryListing): HotelCardOverrideData {
  const currentPrice = listing.rateSnapshot?.currentPrice ?? "";
  const amountText = currentPrice.replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0];
  const parsedSnapshotAmount = parseHotelPrice(currentPrice)
    ?? (amountText ? Number.parseFloat(amountText) : null);
  return {
    name: listing.name,
    location: listing.location,
    address: listing.address ?? "",
    description: listing.about,
    imageUrl: listing.imageUrl ?? "",
    imageAlt: listing.imageAlt ?? "",
    imageCredit: listing.imageCredit ?? "",
    imageSource: listing.imageSource ?? "",
    imageLicense: listing.imageLicense ?? "",
    imageLicenseUrl: listing.imageLicenseUrl ?? "",
    nightlyPrice: listing.nightlyPrice,
    ...(parsedSnapshotAmount !== null ? { snapshotPriceAmount: parsedSnapshotAmount } : {}),
    snapshotCurrency: listing.rateSnapshot?.currency ?? "",
    stars: listing.stars ?? "",
    propertyType: listing.propertyType ?? "",
    transit: listing.rateSnapshot?.transit ?? "",
    website: listing.website ?? "",
    bookingUrl: listing.bookingUrl ?? "",
  };
}

function formatStreetDistance(meters: number) {
  return meters >= 1_000
    ? `${(meters / 1_000).toFixed(1)} km from you`
    : `${Math.round(meters / 10) * 10} m from you`;
}

function hasMappedBangkokPosition(position?: [number, number]) {
  return Boolean(position && isPointInBangkok(position));
}

function nearbyDistanceLabel(from: [number, number], to?: [number, number]) {
  if (!hasMappedBangkokPosition(to) || !to) return 'Distance unavailable';
  return formatStreetDistance(distanceBetweenMeters(from, to));
}

function shuffleKey(id: string, seed: number) {
  let hash = seed | 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function shuffleForRefresh<T extends { id: string }>(items: T[], seed: number) {
  return [...items].sort((left, right) =>
    shuffleKey(left.id, seed) - shuffleKey(right.id, seed)
    || left.id.localeCompare(right.id),
  );
}

function prioritizeSelected<T extends { id: string }>(items: T[], selectedId: string | null) {
  if (!selectedId) return items;
  return [...items].sort((left, right) => Number(right.id === selectedId) - Number(left.id === selectedId));
}

function stableFreeIds<T extends { id: string; name: string }>(items: T[], limit: number) {
  return new Set([...items]
    .sort((left, right) => left.name.localeCompare(right.name, 'en') || left.id.localeCompare(right.id))
    .slice(0, limit)
    .map((item) => item.id));
}

function prioritizeFreeListings<T extends { id: string }>(items: T[], freeIds: Set<string>, selectedId: string | null) {
  const freeFirst = [...items].sort((left, right) =>
    Number(!freeIds.has(left.id)) - Number(!freeIds.has(right.id)),
  );
  return prioritizeSelected(freeFirst, selectedId);
}

function rankSearchSuggestions<T extends { id: string }>(
  items: T[],
  query: string,
  toSuggestion: (item: T) => DirectorySearchSuggestion,
  searchableValues: (item: T) => string[],
) {
  const search = query.trim().toLocaleLowerCase();
  if (!search) return [];
  return items
    .map((item, index) => {
      const suggestion = toSuggestion(item);
      const name = suggestion.name.toLocaleLowerCase();
      const values = searchableValues(item).map((value) => value.toLocaleLowerCase());
      const matches = [name, ...values].some((value) => value.includes(search));
      const score = name === search ? 0
        : name.startsWith(search) ? 1
          : name.includes(search) ? 2
            : values.some((value) => value.startsWith(search)) ? 3 : 4;
      return { suggestion, index, matches, score };
    })
    .filter((item) => item.matches)
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .slice(0, 6)
    .map((item) => item.suggestion);
}

const SHUFFLE_SEED_KEY = 'bangkok-guide:directory-shuffle-seed';
const SHUFFLE_REFRESH_DOCUMENT_KEY = 'bangkok-guide:directory-shuffle-refresh-document';
let cachedShuffleDocumentId = '';
let cachedShuffleSeed: number | undefined;

function getShuffleSeedForDocument() {
  if (typeof window === 'undefined') return Math.floor(Math.random() * 2 ** 31);
  const documentId = String(window.performance.timeOrigin);
  if (cachedShuffleDocumentId === documentId && cachedShuffleSeed !== undefined) return cachedShuffleSeed;

  const navigation = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  let storedSeed: number | undefined;
  let refreshedDocumentId = '';
  try {
    const rawSeed = window.sessionStorage.getItem(SHUFFLE_SEED_KEY);
    const parsedSeed = rawSeed === null ? Number.NaN : Number(rawSeed);
    if (Number.isSafeInteger(parsedSeed) && parsedSeed >= 0) storedSeed = parsedSeed;
    refreshedDocumentId = window.sessionStorage.getItem(SHUFFLE_REFRESH_DOCUMENT_KEY) ?? '';
  } catch {
    // Keep a stable in-memory seed if session storage is unavailable.
  }

  const isNewManualRefresh = navigation?.type === 'reload' && refreshedDocumentId !== documentId;
  const seed = !isNewManualRefresh && storedSeed !== undefined
    ? storedSeed
    : Math.floor(Math.random() * 2 ** 31);

  try {
    window.sessionStorage.setItem(SHUFFLE_SEED_KEY, String(seed));
    if (isNewManualRefresh) window.sessionStorage.setItem(SHUFFLE_REFRESH_DOCUMENT_KEY, documentId);
  } catch {
    // The module-level cache still keeps route visits consistent for this page load.
  }

  cachedShuffleDocumentId = documentId;
  cachedShuffleSeed = seed;
  return seed;
}

function scheduleWhenIdle(callback: () => void) {
  const idleWindow = window as unknown as {
    requestIdleCallback?: (idleCallback: () => void, options?: { timeout?: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  if (idleWindow.requestIdleCallback) {
    const handle = idleWindow.requestIdleCallback(callback, { timeout: 3_500 });
    return () => idleWindow.cancelIdleCallback?.(handle);
  }

  const handle = window.setTimeout(callback, 2_500);
  return () => window.clearTimeout(handle);
}

export default function GuideCategoryPage({ category }: { category: GuideCategory }) {
  const [, navigate] = useLocation();
  const { isSignedIn } = useAuth();
  const { canAdmin: canManageHotels } = useAdminAccess();
  const localCurrency = useLocalCurrency(category === 'Hotels');
  const cache = useQueryClient();
  const invalidateHotelCards = () => Promise.all([
    cache.invalidateQueries({ queryKey: getListPublicHotelCardOverridesQueryKey() }),
    cache.invalidateQueries({ queryKey: getListAdminHotelCardOverridesQueryKey() }),
  ]);
  const saveAdminHotelCard = useUpdateAdminHotelCardOverride({
    request: { credentials: 'include' },
    mutation: { onSuccess: invalidateHotelCards },
  });
  const createAdminHotelCard = useCreateAdminHotelCard({
    request: { credentials: 'include' },
    mutation: { onSuccess: invalidateHotelCards },
  });
  const hideAdminHotelCard = useHideAdminHotelCard({
    request: { credentials: 'include' },
    mutation: { onSuccess: invalidateHotelCards },
  });
  const requestHotelImageUpload = useRequestAdminContentMediaUpload({ request: { credentials: 'include' } });
  const completeHotelImageUpload = useCompleteAdminContentMediaUpload({ request: { credentials: 'include' } });
  const uploadHotelImage = async (file: File): Promise<string> => {
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowedTypes.has(file.type) || file.size < 1 || file.size > 15 * 1024 * 1024) {
      throw new Error("Choose a JPEG, PNG or WebP image up to 15 MB.");
    }
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error("The selected photo could not be read.");
    }
    const dimensionsOkay = bitmap.width >= 700 && bitmap.height >= 450;
    bitmap.close();
    if (!dimensionsOkay) throw new Error("Choose an image at least 700 × 450 pixels.");

    const signed = await requestHotelImageUpload.mutateAsync({
      data: {
        name: file.name,
        size: file.size,
        contentType: file.type as AdminContentMediaUploadInput["contentType"],
      },
    });
    const uploadResponse = await fetch(signed.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      credentials: "include",
      body: file,
    });
    if (!uploadResponse.ok) throw new Error("The photo upload did not finish. Check storage availability and retry.");
    const completed = await completeHotelImageUpload.mutateAsync({ assetId: signed.assetId });
    return completed.mediaUrl;
  };
  const hotelCardActions = useMemo<HotelCardAdminActions>(() => ({
    create: async (overrides) => createAdminHotelCard.mutateAsync({ data: { overrides } }),
    save: async (hotelId, overrides) => {
      await saveAdminHotelCard.mutateAsync({ hotelId, data: { overrides } });
    },
    hide: async (hotelId) => {
      await hideAdminHotelCard.mutateAsync({ hotelId });
    },
    uploadImage: uploadHotelImage,
  }), [completeHotelImageUpload, createAdminHotelCard, hideAdminHotelCard, requestHotelImageUpload, saveAdminHotelCard]);
  const accessPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 5_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });
  const currentPremiumPass = useGetCurrentPremiumPass({
    query: {
      queryKey: getGetCurrentPremiumPassQueryKey(),
      enabled: isSignedIn === true,
      staleTime: 30_000,
    },
    request: { credentials: 'include' },
  });
  const hotelOverridesQuery = useListPublicHotelCardOverrides({
    query: {
      queryKey: getListPublicHotelCardOverridesQueryKey(),
      enabled: category === 'Hotels',
      staleTime: 60_000,
    },
  });
  const hotelOverrideMap = useMemo(
    () => makeHotelCardOverrideMap(hotelOverridesQuery.data?.items),
    [hotelOverridesQuery.data?.items],
  );
  const limitsEnabled = accessPolicy.data?.enabled ?? true;
  const premiumUnlocked = !limitsEnabled
    || currentPremiumPass.data?.adminAccess === true
    || currentPremiumPass.data?.pass?.hasPremiumAccess === true;
  const freeLimits = accessPolicy.data?.freeLimits;
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);
  // Read-only directory data is public; traveler-specific controls are checked separately.
  const hasTravelerAccess = true;
  const faqPath = {
    Hotels: '/guide/hotels',
    'Food & drink': '/guide/restaurants',
    'Metro & transit': '/guide/metro',
    'Streets & neighborhoods': '/guide/markets',
    'Places to see': '/guide/attractions',
  }[category];
  const [osmHotels, setOsmHotels] = useState<BangkokMapPlace[]>([]);
  const [osmFoodPlaces, setOsmFoodPlaces] = useState<BangkokMapPlace[]>([]);
  const [hotelLoading, setHotelLoading] = useState(false);
  const [foodFiltersOpen, setFoodFiltersOpen] = useState(false);
  const [foodAreaFilter, setFoodAreaFilter] = useState('all');
  const [draftFoodAreaFilter, setDraftFoodAreaFilter] = useState('all');
  const [foodPreferenceFilter, setFoodPreferenceFilter] = useState('all');
  const [draftFoodPreferenceFilter, setDraftFoodPreferenceFilter] = useState('all');
  const [foodSearchInput, setFoodSearchInput] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [selectedFoodSearchId, setSelectedFoodSearchId] = useState<string | null>(null);
  const [foodSavedOnly, setFoodSavedOnly] = useState(false);
  const [hotelSearchInput, setHotelSearchInput] = useState('');
  const [hotelSearch, setHotelSearch] = useState('');
  const [selectedHotelSearchId, setSelectedHotelSearchId] = useState<string | null>(null);
  const [hotelSavedOnly, setHotelSavedOnly] = useState(false);
  const [createHotelOpen, setCreateHotelOpen] = useState(false);
  const [hotelFiltersOpen, setHotelFiltersOpen] = useState(false);
  const [hotelAreaFilter, setHotelAreaFilter] = useState('all');
  const [draftHotelAreaFilter, setDraftHotelAreaFilter] = useState('all');
  const [hotelMinimumRating, setHotelMinimumRating] = useState('all');
  const [draftHotelMinimumRating, setDraftHotelMinimumRating] = useState('all');
  const [hotelMinimumPrice, setHotelMinimumPrice] = useState('');
  const [draftHotelMinimumPrice, setDraftHotelMinimumPrice] = useState('');
  const [hotelMaximumPrice, setHotelMaximumPrice] = useState('');
  const [draftHotelMaximumPrice, setDraftHotelMaximumPrice] = useState('');
  const [streetSearchInput, setStreetSearchInput] = useState('');
  const [streetSearch, setStreetSearch] = useState('');
  const [selectedStreetSearchId, setSelectedStreetSearchId] = useState<string | null>(null);
  const [streetFiltersOpen, setStreetFiltersOpen] = useState(false);
  const [selectedStreetPart, setSelectedStreetPart] = useState('all');
  const [draftStreetPart, setDraftStreetPart] = useState('all');
  const [streetAreaFilter, setStreetAreaFilter] = useState('all');
  const [draftStreetAreaFilter, setDraftStreetAreaFilter] = useState('all');
  const [streetSavedOnly, setStreetSavedOnly] = useState(false);
  const [popularPlaceSearchInput, setPopularPlaceSearchInput] = useState('');
  const [popularPlaceSearch, setPopularPlaceSearch] = useState('');
  const [selectedPopularPlaceSearchId, setSelectedPopularPlaceSearchId] = useState<string | null>(null);
  const [popularPlaceFiltersOpen, setPopularPlaceFiltersOpen] = useState(false);
  const [selectedPopularPlacePart, setSelectedPopularPlacePart] = useState('all');
  const [draftPopularPlacePart, setDraftPopularPlacePart] = useState('all');
  const [popularPlaceAreaFilter, setPopularPlaceAreaFilter] = useState('all');
  const [draftPopularPlaceAreaFilter, setDraftPopularPlaceAreaFilter] = useState('all');
  const [popularPlaceSavedOnly, setPopularPlaceSavedOnly] = useState(false);
  const [refreshShuffleSeed] = useState(getShuffleSeedForDocument);
  const [nearbyPosition, setNearbyPosition] = useState<[number, number] | null>(null);
  const [nearbyCategory, setNearbyCategory] = useState<'hotels' | 'food' | 'streets' | 'places' | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const activeNearbyCategory = category === 'Hotels'
    ? 'hotels'
    : category === 'Food & drink'
      ? 'food'
      : category === 'Streets & neighborhoods'
        ? 'streets'
        : category === 'Places to see'
          ? 'places'
          : null;
  const nearbyActive = nearbyCategory !== null && nearbyCategory === activeNearbyCategory;
  const [hotelResultLimit, setHotelResultLimit] = useState(12);
  const [foodResultLimit, setFoodResultLimit] = useState(12);
  const [streetResultLimit, setStreetResultLimit] = useState(24);
  const [popularPlaceResultLimit, setPopularPlaceResultLimit] = useState(24);
  const [guestFavoriteIds, setGuestFavoriteIds] = useState<string[]>(readGuestFavoriteIds);
  const favoriteQuery = useListFavorites({
    query: { enabled: isSignedIn === true, queryKey: getListFavoritesQueryKey() },
    request: { credentials: 'include' },
  });
  const reviewSummaries = useListReviewSummaries({
    query: { enabled: hasTravelerAccess, queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const saveFavorite = useSaveFavorite({ request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  useEffect(() => {
    setNearbyCategory(null);
    setNearbyPosition(null);
    setNearbyError('');
  }, [category]);
  useEffect(() => {
    if (!nearbyCategory || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setNearbyPosition([coords.latitude, coords.longitude]);
        setNearbyError('');
      },
      (error) => {
        setNearbyError(error.code === error.PERMISSION_DENIED
          ? 'Location access was blocked. Allow it in your browser settings to keep nearby distances updated.'
          : 'Live location could not be updated. Showing distances from the last available location.');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [nearbyCategory]);
  useEffect(() => {
    if (category !== 'Hotels' || !hasTravelerAccess) return;
    const controller = new AbortController();
    const cached = getCachedBangkokHotels();
    if (cached) setOsmHotels(cached.places);
    const loadSupplementaryPlaces = () => {
      if (controller.signal.aborted) return;
      setHotelLoading(true);
      fetchBangkokHotels({ signal: controller.signal })
        .then((places) => setOsmHotels(places))
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted) setHotelLoading(false);
        });
    };
    const cancelScheduledLoad = scheduleWhenIdle(loadSupplementaryPlaces);
    return () => {
      cancelScheduledLoad();
      controller.abort();
    };
  }, [category, hasTravelerAccess]);
  useEffect(() => {
    if (category !== 'Food & drink' || !hasTravelerAccess) return;
    const controller = new AbortController();
    const cached = getCachedBangkokMapPlaces();
    if (cached) setOsmFoodPlaces(cached.places.filter((place) => place.category === 'Restaurants'));
    const cancelScheduledLoad = scheduleWhenIdle(() => {
      if (controller.signal.aborted) return;
      fetchBangkokMapPlaces({ requireFoodAddressPrecision: true, signal: controller.signal })
        .then((places) => setOsmFoodPlaces(places.filter((place) => place.category === 'Restaurants')))
        .catch(() => undefined);
    });
    return () => {
      cancelScheduledLoad();
      controller.abort();
    };
  }, [category, hasTravelerAccess]);
  const entries = useMemo(
    () => guideEntries.filter((entry) => entry.category === category),
    [category],
  );
  const freeMarketIds = useMemo(
    () => new Set(entries
      .filter((entry) => entry.category === 'Streets & neighborhoods')
      .slice(0, freeLimits?.markets ?? 50)
      .map((entry) => entry.id)),
    [entries, freeLimits?.markets],
  );
  const freeAttractionIds = useMemo(
    () => new Set(entries
      .filter((entry) => entry.category === 'Places to see')
      .slice(0, freeLimits?.attractions ?? 10)
      .map((entry) => entry.id)),
    [entries, freeLimits?.attractions],
  );
  const streetAreaOptions = useMemo(
    () => [...new Set(entries
      .filter((entry) => entry.category === 'Streets & neighborhoods')
      .map((entry) => entry.location.trim())
      .filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [entries],
  );
  const popularPlaceAreaOptions = useMemo(
    () => [...new Set(entries
      .filter((entry) => entry.category === 'Places to see')
      .map((entry) => entry.location.trim())
      .filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [entries],
  );
  const customHotelDirectoryListings = useMemo(
    () => (hotelOverridesQuery.data?.items ?? []).flatMap((item) => {
      if (item.isHidden) return [];
      const listing = makeCustomHotelDirectoryListing(item.hotelId, item.overrides);
      return listing ? [listing] : [];
    }),
    [hotelOverridesQuery.data?.items],
  );
  const hotelListings = useMemo(() => {
    const directoryListings = buildHotelDirectory(osmHotels)
      .filter(hasHotelRateSnapshot)
      .filter((listing) => !hotelOverrideMap.get(listing.id)?.isHidden)
      .map((listing) => applyHotelDirectoryOverride(listing, hotelOverrideMap.get(listing.id)?.overrides));
    return [...directoryListings, ...customHotelDirectoryListings];
  }, [customHotelDirectoryListings, hotelOverrideMap, osmHotels]);
  const hotelCardListings = useMemo(
    () => hotelListings.filter((hotel) => Boolean(hotel.imageUrl?.trim() || hotel.guideEntry?.imageUrl?.trim())),
    [hotelListings],
  );
  const hotelPriceConversionReady = useMemo(() => {
    if (!localCurrency.isReady) return false;
    return hotelCardListings.some((hotel) => {
      const price = parseCurrencyAmount(hotel.nightlyPrice, 'THB');
      return price !== null && localCurrency.convert(price.amount, price.currency) !== null;
    });
  }, [hotelCardListings, localCurrency.convert, localCurrency.isReady]);
  const freeHotelIds = useMemo(
    () => stableFreeIds(hotelCardListings, freeLimits?.hotels ?? 100),
    [freeLimits?.hotels, hotelCardListings],
  );
  const hotelAreaOptions = useMemo(
    () => [...new Set(hotelCardListings
      .map((hotel) => hotel.rateSnapshot?.area.trim() || hotel.location.trim())
      .filter((area) => area && area.toLocaleLowerCase() !== 'location unavailable'))]
      .sort((a, b) => a.localeCompare(b)),
    [hotelCardListings],
  );
  const hotelFacetListings = useMemo(() => {
    const minimumRating = hotelMinimumRating === 'all' ? null : Number(hotelMinimumRating);
    const minimumPrice = hotelMinimumPrice === '' ? null : Number(hotelMinimumPrice);
    const maximumPrice = hotelMaximumPrice === '' ? null : Number(hotelMaximumPrice);
    return hotelCardListings.filter((hotel) => {
      const area = hotel.rateSnapshot?.area.trim() || hotel.location.trim();
      if (hotelAreaFilter !== 'all' && area !== hotelAreaFilter) return false;

      const ratingMatch = hotel.rateSnapshot?.rating.match(/\d+(?:\.\d+)?/);
      const rating = ratingMatch ? Number(ratingMatch[0]) : null;
      if (minimumRating !== null && (rating === null || rating < minimumRating)) return false;

      const displayedPrice = parseCurrencyAmount(hotel.nightlyPrice, 'THB');
      const price = displayedPrice
        ? localCurrency.convert(displayedPrice.amount, displayedPrice.currency)
        : null;
      if (minimumPrice !== null && (price === null || price < minimumPrice)) return false;
      if (maximumPrice !== null && (price === null || price > maximumPrice)) return false;
      return true;
    });
  }, [hotelAreaFilter, hotelCardListings, hotelMaximumPrice, hotelMinimumPrice, hotelMinimumRating, localCurrency.convert]);
  const filteredHotelListings = useMemo(() => {
    const query = hotelSearch.trim().toLocaleLowerCase();
    return shuffleForRefresh(hotelFacetListings.filter((hotel) => !query || [
      hotel.name,
      hotel.location,
      hotel.address ?? '',
      hotel.rateSnapshot?.area ?? '',
      hotel.rateSnapshot?.transit ?? '',
      hotel.about,
      hotel.propertyType ?? '',
      hotel.website ?? '',
      hotel.sourceName,
      hotel.stars ?? '',
    ].some((value) => value.toLocaleLowerCase().includes(query))), refreshShuffleSeed);
  }, [hotelFacetListings, hotelSearch, refreshShuffleSeed]);
  const foodListings = useMemo(() => buildFoodDirectory(osmFoodPlaces), [osmFoodPlaces]);
  const favoriteIds = useMemo(
    () => new Set(isSignedIn
      ? (favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)
      : guestFavoriteIds),
    [favoriteQuery.data?.favorites, guestFavoriteIds, isSignedIn],
  );
  const freeFoodIds = useMemo(
    () => {
      const ordered = new Map<string, GuideEntry>();
      for (const entry of guideEntries.filter((item) => item.category === 'Food & drink')) {
        ordered.set(entry.id, entry);
      }
      for (const entry of [...foodListings].sort((left, right) =>
        left.name.localeCompare(right.name, 'en') || left.id.localeCompare(right.id),
      )) {
        ordered.set(entry.id, entry);
      }
      return new Set([...ordered.keys()].slice(0, freeLimits?.eat ?? 50));
    },
    [foodListings, freeLimits?.eat],
  );
  const foodFilterOptions = useMemo(() => {
    const areas = new Set<string>();
    const preferences = new Set<string>();
    for (const entry of foodListings) {
      const metadata = entry.directoryMetadata;
      const area = metadata?.areaDistrict ?? (entry.locationLabel === 'Area / district' ? entry.location : undefined);
      if (area) areas.add(area);
      metadata?.areaAliases?.forEach((alias) => areas.add(alias));
      if (metadata?.foodPreference) preferences.add(metadata.foodPreference);
    }
    return {
      areas: [...areas].sort((a, b) => a.localeCompare(b)),
      preferences: [...preferences].sort((a, b) => a.localeCompare(b)),
    };
  }, [foodListings]);
  const foodFacetListings = useMemo(
    () => foodListings.filter((entry) => {
      const metadata = entry.directoryMetadata;
      const area = metadata?.areaDistrict ?? (entry.locationLabel === 'Area / district' ? entry.location : undefined);
      const matchesArea = area === foodAreaFilter || metadata?.areaAliases?.includes(foodAreaFilter);
      return (foodAreaFilter === 'all' || matchesArea)
        && (foodPreferenceFilter === 'all' || metadata?.foodPreference === foodPreferenceFilter);
    }),
    [foodListings, foodAreaFilter, foodPreferenceFilter],
  );
  const foodSearchCandidates = useMemo(
    () => foodSavedOnly
      ? foodFacetListings.filter((entry) => favoriteIds.has(entry.id))
      : foodFacetListings,
    [favoriteIds, foodFacetListings, foodSavedOnly],
  );
  const filteredFoodListings = useMemo(() => {
    const query = foodSearch.trim().toLocaleLowerCase();
    const filtered = foodSearchCandidates.filter((entry) => !query || [
      entry.name,
      entry.location,
      entry.detail,
      entry.directoryMetadata?.mainCategory ?? '',
      entry.directoryMetadata?.areaDistrict ?? '',
      ...(entry.directoryMetadata?.areaAliases ?? []),
      entry.directoryMetadata?.foodPreference ?? '',
      entry.directoryMetadata?.subcategory ?? '',
      entry.directoryMetadata?.serialNumber === undefined ? '' : String(entry.directoryMetadata.serialNumber),
    ].some((value) => value.toLocaleLowerCase().includes(query)));
    const ordered = !nearbyActive || !nearbyPosition
      ? shuffleForRefresh(filtered, refreshShuffleSeed)
      : filtered.sort((a, b) => {
      const distanceA = a.position ? distanceBetweenMeters(nearbyPosition, a.position) : Number.POSITIVE_INFINITY;
      const distanceB = b.position ? distanceBetweenMeters(nearbyPosition, b.position) : Number.POSITIVE_INFINITY;
      return distanceA - distanceB || shuffleKey(a.id, refreshShuffleSeed) - shuffleKey(b.id, refreshShuffleSeed);
    });
    return prioritizeFreeListings(ordered, freeFoodIds, selectedFoodSearchId);
  }, [foodSearchCandidates, foodSearch, freeFoodIds, nearbyActive, nearbyPosition, refreshShuffleSeed, selectedFoodSearchId]);
  const foodCardPhotoPlans = useMemo(
    () => planFoodCardPhotos(shuffleForRefresh(foodListings, refreshShuffleSeed)),
    [foodListings, refreshShuffleSeed],
  );
  const streetSearchCandidates = useMemo(() => entries
    .filter((entry) => entry.category === 'Streets & neighborhoods')
    .map((entry) => ({
      ...entry,
      ...(!entry.imageUrl && !entry.galleryImages?.length ? curatedPlacePhotos[entry.id] : {}),
      position: guideCoordinates[entry.id] ?? entry.position,
    }))
    .filter((entry) => !streetSavedOnly || favoriteIds.has(entry.id))
    .filter((entry) => selectedStreetPart === 'all' || streetPartById[entry.id] === selectedStreetPart)
    .filter((entry) => streetAreaFilter === 'all' || entry.location === streetAreaFilter),
  [entries, favoriteIds, selectedStreetPart, streetAreaFilter, streetSavedOnly]);
  const streetSearchSuggestions = useMemo(
    () => rankSearchSuggestions(
      streetSearchCandidates,
      streetSearchInput,
      (entry) => ({
        id: entry.id,
        name: entry.name,
        detail: entry.location,
        category: streetParts.find((part) => part.id === streetPartById[entry.id])?.label ?? 'Bangkok street',
      }),
      (entry) => [
        entry.location,
        entry.detail,
        entry.advice ?? '',
        entry.station ?? '',
        streetParts.find((part) => part.id === streetPartById[entry.id])?.label ?? '',
      ],
    ),
    [streetSearchCandidates, streetSearchInput],
  );
  const streetListings = useMemo(() => {
    const query = streetSearch.trim().toLocaleLowerCase();
    const filtered = streetSearchCandidates.filter((entry) => !query || [
        entry.name,
        entry.location,
        entry.detail,
        entry.advice ?? '',
        entry.station ?? '',
        streetParts.find((part) => part.id === streetPartById[entry.id])?.label ?? '',
      ].some((value) => value.toLocaleLowerCase().includes(query)));
    const ordered = !nearbyActive || !nearbyPosition
      ? shuffleForRefresh(filtered, refreshShuffleSeed)
      : filtered.sort((a, b) => {
      const distanceA = a.position ? distanceBetweenMeters(nearbyPosition, a.position) : Number.POSITIVE_INFINITY;
      const distanceB = b.position ? distanceBetweenMeters(nearbyPosition, b.position) : Number.POSITIVE_INFINITY;
      return distanceA - distanceB || shuffleKey(a.id, refreshShuffleSeed) - shuffleKey(b.id, refreshShuffleSeed);
    });
    return prioritizeFreeListings(ordered, freeMarketIds, selectedStreetSearchId);
  }, [freeMarketIds, nearbyActive, nearbyPosition, refreshShuffleSeed, selectedStreetSearchId, streetSearch, streetSearchCandidates]);
  const popularPlaceCandidateListings = useMemo(
    () => entries
      .filter((entry) => entry.category === 'Places to see')
      .filter((entry) => !popularPlaceSavedOnly || favoriteIds.has(entry.id))
      .filter((entry) => selectedPopularPlacePart === 'all' || popularPlacePartById[entry.id] === selectedPopularPlacePart)
      .filter((entry) => popularPlaceAreaFilter === 'all' || entry.location === popularPlaceAreaFilter)
      .map((entry) => ({
        ...entry,
        ...(!entry.imageUrl && !entry.galleryImages?.length ? curatedPlacePhotos[entry.id] : {}),
        position: guideCoordinates[entry.id] ?? entry.position,
      })),
    [entries, favoriteIds, popularPlaceAreaFilter, popularPlaceSavedOnly, selectedPopularPlacePart],
  );
  const popularPlaceListings = useMemo(() => {
    const query = popularPlaceSearch.trim().toLocaleLowerCase();
    const places = popularPlaceCandidateListings.filter((entry) => !query || [
        entry.name,
        entry.location,
        entry.detail,
        entry.advice ?? '',
        popularPlaceParts.find((part) => part.id === popularPlacePartById[entry.id])?.label ?? '',
      ].some((value) => value.toLocaleLowerCase().includes(query)));
    const ordered = !nearbyActive || !nearbyPosition
      ? shuffleForRefresh(places, refreshShuffleSeed)
      : places.sort((a, b) => {
      const distanceA = a.position ? distanceBetweenMeters(nearbyPosition, a.position) : Number.POSITIVE_INFINITY;
      const distanceB = b.position ? distanceBetweenMeters(nearbyPosition, b.position) : Number.POSITIVE_INFINITY;
      return distanceA - distanceB || shuffleKey(a.id, refreshShuffleSeed) - shuffleKey(b.id, refreshShuffleSeed);
    });
    return prioritizeFreeListings(ordered, freeAttractionIds, selectedPopularPlaceSearchId);
  }, [freeAttractionIds, nearbyActive, nearbyPosition, popularPlaceCandidateListings, popularPlaceSearch, refreshShuffleSeed, selectedPopularPlaceSearchId]);
  const hotelSearchCandidates = useMemo(
    () => hotelSavedOnly
      ? hotelFacetListings.filter((listing) => favoriteIds.has(listing.id))
      : hotelFacetListings,
    [favoriteIds, hotelFacetListings, hotelSavedOnly],
  );
  const videoMappedHotelIds = useMemo(
    () => new Set([
      ...hotelVideoListings.flatMap((hotel) => hotel.directoryId ? [hotel.directoryId] : []),
      ...customHotelDirectoryListings.map((hotel) => hotel.id),
    ]),
    [customHotelDirectoryListings],
  );
  const visibleVideoHotelListings = useMemo(() => {
    const query = hotelSearch.trim().toLocaleLowerCase();
    const customVideoListings = (hotelOverridesQuery.data?.items ?? []).flatMap((item) => {
      if (item.isHidden) return [];
      const listing = makeCustomHotelVideoListing(item.hotelId, item.overrides);
      return listing ? [listing] : [];
    });
    return [
      ...hotelVideoListings.map((hotel) => applyHotelVideoOverride(hotel, hotelOverrideMap.get(hotel.directoryId ?? hotel.id)?.overrides)),
      ...customVideoListings,
    ]
      .filter((hotel) => !hotelOverrideMap.get(hotel.directoryId ?? hotel.id)?.isHidden)
      .filter((hotel) => hotelAreaFilter === 'all'
        || hotel.areaName === hotelAreaFilter
        || hotel.location.toLocaleLowerCase().includes(hotelAreaFilter.toLocaleLowerCase()))
      .filter((hotel) => !hotelSavedOnly || favoriteIds.has(hotel.directoryId ?? hotel.id))
      .filter((hotel) => !query || [
        hotel.name,
        hotel.areaName,
        hotel.location,
        hotel.transit,
        ...hotel.nearby,
        ...hotel.perks,
        ...hotel.promoLabels,
      ].some((value) => value.toLocaleLowerCase().includes(query)))
      .map((hotel) => ({
        ...hotel,
        saved: favoriteIds.has(hotel.directoryId ?? hotel.id),
        locked: limitsEnabled && !premiumUnlocked
          && (!hotel.directoryId || !freeHotelIds.has(hotel.directoryId)),
      }));
  }, [favoriteIds, freeHotelIds, hotelAreaFilter, hotelOverrideMap, hotelOverridesQuery.data?.items, hotelSavedOnly, hotelSearch, limitsEnabled, premiumUnlocked]);
  const showVideoHotelDirectory = hotelSavedOnly
    ? visibleVideoHotelListings.length > 0
    : !nearbyActive
      && hotelMinimumRating === 'all'
      && hotelMinimumPrice === ''
      && hotelMaximumPrice === '';
  const displayedHotelListings = useMemo(() => {
    const listings = (hotelSavedOnly
      ? filteredHotelListings.filter((listing) => favoriteIds.has(listing.id))
      : filteredHotelListings)
      .filter((listing) => !showVideoHotelDirectory || !videoMappedHotelIds.has(listing.id));
    const ordered = !nearbyActive || !nearbyPosition
      ? shuffleForRefresh(listings, refreshShuffleSeed)
      : [...listings].sort((a, b) => {
      const distanceA = a.position ? distanceBetweenMeters(nearbyPosition, a.position) : Number.POSITIVE_INFINITY;
      const distanceB = b.position ? distanceBetweenMeters(nearbyPosition, b.position) : Number.POSITIVE_INFINITY;
      return distanceA - distanceB || shuffleKey(a.id, refreshShuffleSeed) - shuffleKey(b.id, refreshShuffleSeed);
    });
    return prioritizeFreeListings(ordered, freeHotelIds, selectedHotelSearchId);
  }, [favoriteIds, filteredHotelListings, freeHotelIds, hotelSavedOnly, nearbyActive, nearbyPosition, refreshShuffleSeed, selectedHotelSearchId, showVideoHotelDirectory, videoMappedHotelIds]);
  const hotelSearchSuggestions = useMemo(
    () => rankSearchSuggestions(
      hotelSearchCandidates,
      hotelSearchInput,
      (listing) => ({
        id: listing.id,
        name: listing.name,
        detail: listing.address ?? listing.location,
        category: listing.propertyType ?? listing.stars,
      }),
      (listing) => [
        listing.location,
        listing.address ?? '',
        listing.rateSnapshot?.area ?? '',
        listing.rateSnapshot?.transit ?? '',
        listing.about,
        listing.propertyType ?? '',
        listing.website ?? '',
        listing.sourceName,
        listing.stars ?? '',
      ],
    ),
    [hotelSearchCandidates, hotelSearchInput],
  );
  const foodSearchSuggestions = useMemo(
    () => rankSearchSuggestions(
      foodSearchCandidates,
      foodSearchInput,
      (entry) => ({
        id: entry.id,
        name: entry.name,
        detail: entry.location,
        category: entry.directoryMetadata?.mainCategory ?? 'Food & drink',
      }),
      (entry) => [
        entry.location,
        entry.detail,
        entry.directoryMetadata?.mainCategory ?? '',
        entry.directoryMetadata?.areaDistrict ?? '',
        ...(entry.directoryMetadata?.areaAliases ?? []),
        entry.directoryMetadata?.foodPreference ?? '',
        entry.directoryMetadata?.subcategory ?? '',
        entry.directoryMetadata?.serialNumber === undefined ? '' : String(entry.directoryMetadata.serialNumber),
      ],
    ),
    [foodSearchCandidates, foodSearchInput],
  );
  const popularPlaceSearchSuggestions = useMemo(
    () => rankSearchSuggestions(
      popularPlaceCandidateListings,
      popularPlaceSearchInput,
      (entry) => ({
        id: entry.id,
        name: entry.name,
        detail: entry.location,
        category: popularPlaceParts.find((part) => part.id === popularPlacePartById[entry.id])?.label ?? 'Bangkok place',
      }),
      (entry) => [
        entry.location,
        entry.detail,
        entry.advice ?? '',
        popularPlaceParts.find((part) => part.id === popularPlacePartById[entry.id])?.label ?? '',
      ],
    ),
    [popularPlaceCandidateListings, popularPlaceSearchInput],
  );
  const shuffledEntries = useMemo(() => shuffleForRefresh(entries, refreshShuffleSeed), [entries, refreshShuffleSeed]);
  const hotelFiltersActive = hotelAreaFilter !== 'all'
    || hotelMinimumRating !== 'all'
    || hotelMinimumPrice !== ''
    || hotelMaximumPrice !== '';
  const summariesByPlace = useMemo(
    () => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])),
    [reviewSummaries.data?.summaries],
  );

  function toggleFavorite(placeId: string) {
    if (!isSignedIn) {
      const next = new Set(guestFavoriteIds);
      if (next.has(placeId)) next.delete(placeId);
      else next.add(placeId);
      setGuestFavoriteIds(saveGuestFavoriteIds(next));
      trackAnalyticsFeature('save_favorite');
      return;
    }
    const mutation = favoriteIds.has(placeId) ? removeFavorite : saveFavorite;
    mutation.mutate({ placeId }, {
      onSuccess: () => {
        trackAnalyticsFeature('save_favorite');
        return cache.invalidateQueries({ queryKey: getListFavoritesQueryKey() });
      },
    });
  }

  function openSavedHotels() {
    setHotelSavedOnly(true);
    setHotelResultLimit(24);
  }

  function openSavedRestaurants() {
    setFoodSavedOnly(true);
    setFoodResultLimit(12);
  }

  function openSavedMarkets() {
    setStreetSavedOnly(true);
    setStreetResultLimit(24);
  }

  function openSavedAttractions() {
    setPopularPlaceSavedOnly(true);
    setPopularPlaceResultLimit(24);
  }

  function selectHotelSearch(suggestion: DirectorySearchSuggestion) {
    setHotelSearchInput(suggestion.name);
    setHotelSearch(suggestion.name);
    setSelectedHotelSearchId(suggestion.id);
    setHotelResultLimit(24);
  }

  function submitHotelSearch(value: string, firstSuggestion?: DirectorySearchSuggestion) {
    if (value.trim()) trackAnalyticsFeature('directory_search');
    setHotelSearchInput(value);
    setHotelSearch(value);
    setSelectedHotelSearchId(firstSuggestion?.id ?? null);
    setHotelResultLimit(24);
  }

  function selectFoodSearch(suggestion: DirectorySearchSuggestion) {
    setFoodSearchInput(suggestion.name);
    setFoodSearch(suggestion.name);
    setSelectedFoodSearchId(suggestion.id);
    setFoodResultLimit(12);
  }

  function submitFoodSearch(value: string, firstSuggestion?: DirectorySearchSuggestion) {
    if (value.trim()) trackAnalyticsFeature('directory_search');
    setFoodSearchInput(value);
    setFoodSearch(value);
    setSelectedFoodSearchId(firstSuggestion?.id ?? null);
    setFoodResultLimit(12);
  }

  function selectStreetSearch(suggestion: DirectorySearchSuggestion) {
    setStreetSearchInput(suggestion.name);
    setStreetSearch(suggestion.name);
    setSelectedStreetSearchId(suggestion.id);
    setStreetResultLimit(24);
  }

  function submitStreetSearch(value: string, firstSuggestion?: DirectorySearchSuggestion) {
    if (value.trim()) trackAnalyticsFeature('directory_search');
    setStreetSearchInput(value);
    setStreetSearch(value);
    setSelectedStreetSearchId(firstSuggestion?.id ?? null);
    setStreetResultLimit(24);
  }

  function selectPopularPlaceSearch(suggestion: DirectorySearchSuggestion) {
    setPopularPlaceSearchInput(suggestion.name);
    setPopularPlaceSearch(suggestion.name);
    setSelectedPopularPlaceSearchId(suggestion.id);
    setPopularPlaceResultLimit(24);
  }

  function submitPopularPlaceSearch(value: string, firstSuggestion?: DirectorySearchSuggestion) {
    if (value.trim()) trackAnalyticsFeature('directory_search');
    setPopularPlaceSearchInput(value);
    setPopularPlaceSearch(value);
    setSelectedPopularPlaceSearchId(firstSuggestion?.id ?? null);
    setPopularPlaceResultLimit(24);
  }

  function findHotel(listing: HotelDirectoryListing) {
    openGoogleMapsLocation({
      name: listing.name,
      address: listing.address ?? listing.location,
      ...(hasMappedBangkokPosition(listing.position) ? { position: listing.position } : {}),
      searchQuery: [listing.name, listing.address ?? listing.location, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
    });
  }

  function findVideoHotel(videoHotel: HotelVideoListing) {
    const listing = videoHotel.directoryId
      ? hotelListings.find((hotel) => hotel.id === videoHotel.directoryId)
      : undefined;
    if (listing) findHotel(listing);
    else {
      openGoogleMapsLocation({
        name: videoHotel.name,
        address: [videoHotel.location, videoHotel.areaName].filter(Boolean).join(', '),
        searchQuery: [videoHotel.name, videoHotel.location, videoHotel.areaName, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
      });
    }
  }

  function findFoodPlace(entry: GuideEntry) {
    const metadata = entry.directoryMetadata;
    const latitude = Number(metadata?.latitude);
    const longitude = Number(metadata?.longitude);
    const metadataPosition: [number, number] | undefined = Number.isFinite(latitude) && Number.isFinite(longitude)
      ? [latitude, longitude]
      : undefined;
    const candidatePosition = entry.position ?? metadataPosition;
    const position = candidatePosition && isPointInBangkok(candidatePosition) ? candidatePosition : undefined;
    const area = metadata?.areaDistrict ?? (entry.locationLabel === 'Area / district' ? entry.location : undefined);
    const exactAddress = entry.locationIsExact ? entry.location : undefined;
    const locationQuery = exactAddress ?? area ?? (entry.locationLabel === 'Location not provided' ? undefined : entry.location);
    openGoogleMapsLocation({
      name: entry.name,
      address: entry.location,
      searchQuery: [entry.name, locationQuery, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
      ...(position ? { position } : {}),
    });
  }

  function findStreet(entry: GuideEntry) {
    const position = entry.position ?? guideCoordinates[entry.id];
    openGoogleMapsLocation({
      name: entry.name,
      address: entry.location,
      ...(hasMappedBangkokPosition(position) ? { position } : {}),
      searchQuery: [entry.name, entry.location, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
    });
  }

  function findPopularPlace(entry: GuideEntry) {
    const position = entry.position ?? guideCoordinates[entry.id];
    openGoogleMapsLocation({
      name: entry.name,
      address: entry.location,
      ...(hasMappedBangkokPosition(position) ? { position } : {}),
      searchQuery: [entry.name, entry.location, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
    });
  }

  function clearPopularPlaceFilters() {
    setSelectedPopularPlacePart('all');
    setDraftPopularPlacePart('all');
    setPopularPlaceAreaFilter('all');
    setDraftPopularPlaceAreaFilter('all');
  }

  function applyPopularPlaceFilters() {
    setSelectedPopularPlacePart(draftPopularPlacePart);
    setPopularPlaceAreaFilter(draftPopularPlaceAreaFilter);
    setPopularPlaceResultLimit(24);
    setPopularPlaceFiltersOpen(false);
  }

  function clearStreetFilters() {
    setSelectedStreetPart('all');
    setDraftStreetPart('all');
    setStreetAreaFilter('all');
    setDraftStreetAreaFilter('all');
  }

  function applyStreetFilters() {
    setSelectedStreetPart(draftStreetPart);
    setStreetAreaFilter(draftStreetAreaFilter);
    setStreetResultLimit(24);
    setStreetFiltersOpen(false);
  }

  function clearHotelFilters() {
    setHotelAreaFilter('all');
    setDraftHotelAreaFilter('all');
    setHotelMinimumRating('all');
    setDraftHotelMinimumRating('all');
    setHotelMinimumPrice('');
    setDraftHotelMinimumPrice('');
    setHotelMaximumPrice('');
    setDraftHotelMaximumPrice('');
  }

  function applyHotelFilters() {
    setHotelAreaFilter(draftHotelAreaFilter);
    setHotelMinimumRating(draftHotelMinimumRating);
    setHotelMinimumPrice(draftHotelMinimumPrice);
    setHotelMaximumPrice(draftHotelMaximumPrice);
    setHotelResultLimit(24);
    setHotelFiltersOpen(false);
  }

  function showCreatedHotel(hotel: { hotelId: string; name: string }) {
    setCreateHotelOpen(false);
    setHotelSavedOnly(false);
    clearHotelFilters();
    setHotelFiltersOpen(false);
    setNearbyCategory(null);
    setNearbyPosition(null);
    setNearbyError('');
    setHotelSearchInput(hotel.name);
    setHotelSearch(hotel.name);
    setSelectedHotelSearchId(hotel.hotelId);
    setHotelResultLimit(24);
  }

  function showNearbySort(itemType: 'hotels' | 'food' | 'streets' | 'places') {
    if (nearbyCategory === itemType) {
      setNearbyCategory(null);
      setNearbyPosition(null);
      setNearbyError('');
      return;
    }
    if (!navigator.geolocation) {
      setNearbyError('Location is not available in this browser.');
      return;
    }
    const mapsTab = window.open('about:blank', '_blank');
    if (!mapsTab) {
      setNearbyError('Allow pop-ups to open nearby results in Google Maps.');
      return;
    }
    mapsTab.opener = null;
    const searchTerm = {
      hotels: 'hotels',
      food: 'restaurants',
      streets: 'markets',
      places: 'tourist attractions',
    }[itemType];
    trackAnalyticsFeature('nearby_places');
    setNearbyLoading(true);
    setNearbyError('Opening Google Maps with your current location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position: [number, number] = [coords.latitude, coords.longitude];
        setNearbyPosition(position);
        setNearbyCategory(itemType);
        setNearbyLoading(false);
        setNearbyError('');
        const mapsUrl = googleMapsLocationUrl({
          name: searchTerm,
          searchQuery: `${searchTerm} near ${coords.latitude},${coords.longitude}`,
        });
        if (!mapsTab.closed) mapsTab.location.replace(mapsUrl);
      },
      (error) => {
        if (!mapsTab.closed) mapsTab.close();
        setNearbyError(error.code === error.PERMISSION_DENIED
          ? `Allow location access to find nearby ${searchTerm} in Google Maps.`
          : 'Could not get your location. Please try again.');
        setNearbyLoading(false);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  }

  function clearFoodFilters() {
    setFoodAreaFilter('all');
    setDraftFoodAreaFilter('all');
    setFoodPreferenceFilter('all');
    setDraftFoodPreferenceFilter('all');
    setFoodResultLimit(120);
  }

  function applyFoodFilters() {
    setFoodAreaFilter(draftFoodAreaFilter);
    setFoodPreferenceFilter(draftFoodPreferenceFilter);
    setFoodResultLimit(12);
    setFoodFiltersOpen(false);
  }

  function showNearbyStreets() {
    showNearbySort('streets');
  }

  function showNearbyHotels() {
    showNearbySort('hotels');
  }

  function showNearbyFood() {
    showNearbySort('food');
  }

  return (
    <AppShell
      eyebrow=""
      title={displayCategoryName(category)}
      intro={categoryIntro[category]}
      beforeHeading={(category === 'Places to see' || category === 'Streets & neighborhoods') ? (
        <nav className="guide-category-switch" aria-label="Switch between attractions and markets">
          <Link
            href="/guide/attractions"
            className={category === 'Places to see' ? 'is-active' : undefined}
            aria-current={category === 'Places to see' ? 'page' : undefined}
            data-testid="link-switch-attractions"
          >
            Attractions
          </Link>
          <Link
            href="/guide/markets"
            className={category === 'Streets & neighborhoods' ? 'is-active' : undefined}
            aria-current={category === 'Streets & neighborhoods' ? 'page' : undefined}
            data-testid="link-switch-markets"
          >
            Markets
          </Link>
        </nav>
      ) : undefined}
      className={category === 'Metro & transit' ? 'planner-shell--metro' : undefined}
    >
      {category === 'Streets & neighborhoods' && (
        <Link href="/guide/areas" className="area-directory-entry" data-testid="link-area-guide-directory">
          <span className="area-directory-entry__index">FIELD NOTES / BANGKOK</span>
          <span><strong>Explore area guides</strong><small>Local orientation, transport tips and nearby mapped places</small></span>
          <span className="area-directory-entry__arrow" aria-hidden="true"><ArrowUpRight size={19} /></span>
        </Link>
      )}
      {reviewSummaries.isError && <p className="rating-load-note" role="status">Traveler ratings are temporarily unavailable.</p>}
      {category === 'Hotels' ? <>
        {limitsEnabled && !premiumUnlocked && <p className="premium-free-limit-note" role="status">
          {`The first ${freeLimits?.hotels ?? 100} hotels are free. Other hotel listings are Premium.`}
        </p>}
        <section
          className={`hotel-search-panel${hotelFiltersOpen ? ' hotel-search-panel--filters-open' : ''}`}
          aria-label="Hotel search"
        >
          <div className="hotel-search-panel__tabs">
            <div className="hotel-search-panel__view-tabs" role="group" aria-label="Filter hotel listings">
              <button
                type="button"
                className={`hotel-search-panel__view-tab${hotelSavedOnly ? '' : ' is-active'}`}
                aria-pressed={!hotelSavedOnly}
                onClick={() => { setHotelSavedOnly(false); setHotelResultLimit(24); }}
              >
                <Building2 size={15} />All hotels
              </button>
              <button
                type="button"
                className={`hotel-search-panel__view-tab${hotelSavedOnly ? ' is-active' : ''}`}
                aria-pressed={hotelSavedOnly}
                onClick={openSavedHotels}
              >
                <Bookmark size={15} />Saved hotels
              </button>
            </div>
            <span className="hotel-search-panel__destination"><MapPin size={15} />Bangkok, Thailand</span>
            {canManageHotels && <button
              type="button"
              className="hotel-card-create-trigger"
              onClick={() => setCreateHotelOpen(true)}
              aria-label="Create a new hotel card"
              data-testid="button-create-hotel-card"
            >
              <Plus size={17} aria-hidden="true" />
              <span>Add hotel</span>
            </button>}
          </div>
          <div className="hotel-search-panel__form eat-directory-toolbar">
            <DirectoryAutocomplete
              value={hotelSearchInput}
              onChange={(value) => {
                setHotelSearchInput(value);
                if (!value.trim()) {
                  setHotelSearch('');
                  setSelectedHotelSearchId(null);
                }
              }}
              onSelect={selectHotelSearch}
              onSubmitSearch={submitHotelSearch}
              suggestions={hotelSearchSuggestions}
              placeholder="Search hotel, area or locality"
              ariaLabel="Search by hotel name, area or locality"
              testId="input-hotel-search"
              buttonTestId="button-hotel-search"
              fieldClassName="hotel-search-panel__field eat-directory-search"
            />
            <button
              className={`street-nearby-button eat-directory-filter__trigger${nearbyActive ? ' is-active' : ''}`}
              type="button"
              onClick={showNearbyHotels}
              disabled={nearbyLoading}
              aria-pressed={nearbyActive}
              data-testid="button-hotels-nearby"
            >
              {nearbyLoading ? <LoaderCircle size={16} className="spin" /> : <LocateFixed size={16} />}
              {nearbyLoading ? 'Finding your location…' : nearbyActive ? 'Clear nearby sort' : 'Nearby me'}
            </button>
            <div className="eat-directory-filter">
              <button
                className="eat-directory-filter__trigger"
                type="button"
                aria-expanded={hotelFiltersOpen}
                aria-controls="hotel-filter-panel"
                onClick={() => setHotelFiltersOpen((open) => !open)}
                data-testid="button-hotel-filters"
              >
                <SlidersHorizontal size={16} />Filter places
              </button>
              {hotelFiltersOpen && <div className="hotel-filter-panel eat-directory-filter__panel" id="hotel-filter-panel" aria-label="Hotel filters">
                <label className="hotel-filter-panel__field">
                  <span>Area or locality</span>
                  <select value={draftHotelAreaFilter} onChange={(event) => setDraftHotelAreaFilter(event.target.value)} aria-label="Filter hotels by area">
                    <option value="all">All areas</option>
                    {hotelAreaOptions.map((area) => <option value={area} key={area}>{area}</option>)}
                  </select>
                </label>
                <label className="hotel-filter-panel__field">
                  <span>Minimum guest rating</span>
                  <select value={draftHotelMinimumRating} onChange={(event) => setDraftHotelMinimumRating(event.target.value)} aria-label="Filter hotels by minimum rating">
                    <option value="all">Any rating</option>
                    <option value="7">7+ / 10</option>
                    <option value="8">8+ / 10</option>
                    <option value="9">9+ / 10</option>
                  </select>
                </label>
                <div className="hotel-filter-panel__price">
                  <span>
                    Nightly price range{localCurrency.isReady
                      ? ` (${localCurrency.currencySymbol} ${localCurrency.currencyCode})`
                      : ''}
                  </span>
                  <div>
                    <label>
                      <span className="sr-only">Minimum nightly price</span>
                      <input type="number" min="0" step="any" value={draftHotelMinimumPrice} onChange={(event) => setDraftHotelMinimumPrice(event.target.value)} placeholder="Min" aria-label={`Minimum nightly price in ${localCurrency.currencyCode}`} disabled={!hotelPriceConversionReady} />
                    </label>
                    <span aria-hidden="true">–</span>
                    <label>
                      <span className="sr-only">Maximum nightly price</span>
                      <input type="number" min="0" step="any" value={draftHotelMaximumPrice} onChange={(event) => setDraftHotelMaximumPrice(event.target.value)} placeholder="Max" aria-label={`Maximum nightly price in ${localCurrency.currencyCode}`} disabled={!hotelPriceConversionReady} />
                    </label>
                  </div>
                  <small>
                    {hotelPriceConversionReady
                      ? 'Converted prices are approximate.'
                      : localCurrency.isReady
                        ? 'Exchange rates for local prices are temporarily unavailable.'
                        : localCurrency.isError
                          ? 'Local currency is temporarily unavailable.'
                          : 'Detecting your local currency…'}
                  </small>
                </div>
                <div className="eat-directory-filter__actions">
                  <button type="button" className="eat-directory-filter__apply" onClick={applyHotelFilters}>Apply</button>
                  <button type="button" className="eat-directory-filter__clear" onClick={clearHotelFilters}>Clear filters</button>
                </div>
              </div>}
            </div>
          </div>
        </section>
        {createHotelOpen && canManageHotels && <HotelCardCreateDialog
          actions={hotelCardActions}
          onClose={() => setCreateHotelOpen(false)}
          onCreated={showCreatedHotel}
        />}
        {nearbyError && <p className="street-nearby-message" role="status">{nearbyError}</p>}
        {nearbyActive && nearbyPosition && <p className="street-nearby-message" role="status">Sorted by straight-line distance from your device location. Listings without mapped coordinates appear last with distance unavailable.</p>}
        {showVideoHotelDirectory && <HotelVideoDirectory
          hotels={visibleVideoHotelListings}
          onUnlock={setLockedPremiumItem}
          onSaveHotel={toggleFavorite}
          onFindHotel={findVideoHotel}
          canManageHotels={canManageHotels}
          adminActions={hotelCardActions}
        />}
        {displayedHotelListings.length ? <>
          <section className="hotel-directory-list" aria-label="Bangkok hotel search results">
          {displayedHotelListings.slice(0, hotelResultLimit).map((listing, index) => {
            if (limitsEnabled && !premiumUnlocked && !freeHotelIds.has(listing.id)) {
              return <PremiumLockedCard
                key={listing.id}
                title={listing.name}
                subtitle={listing.address ?? listing.location}
                imageUrl={listing.imageUrl ?? listing.guideEntry?.imageUrl}
                imageAlt={listing.imageAlt ?? listing.guideEntry?.imageAlt}
                feature="Hotels"
                onUnlock={setLockedPremiumItem}
                hideWhenImageUnavailable
                imageLoading={index < 2 ? 'eager' : 'lazy'}
              />;
            }
            if (listing.guideEntry) {
              return <GuideCard
                key={listing.id}
                entry={{
                  ...listing.guideEntry,
                  location: listing.address ?? listing.location,
                  ...(listing.position ? { position: listing.position } : {}),
                  nightlyPrice: listing.nightlyPrice,
                  singleBed: listing.singleBed,
                  doubleBed: listing.doubleBed,
                  imageUrl: listing.imageUrl ?? listing.guideEntry.imageUrl,
                  ...((listing.imageAlt ?? listing.guideEntry.imageAlt) ? { imageAlt: listing.imageAlt ?? listing.guideEntry.imageAlt } : {}),
                  link: listing.website ?? listing.guideEntry.link,
                }}
                index={index}
                saved={favoriteIds.has(listing.id)}
                ratingSummary={summariesByPlace.get(listing.id) ?? null}
                onToggleSaved={() => toggleFavorite(listing.id)}
                onFindHotel={() => findHotel(listing)}
                distanceLabel={nearbyActive && nearbyPosition ? nearbyDistanceLabel(nearbyPosition, listing.position) : undefined}
                detailHref={getGuideDetailPath(listing.guideEntry)}
                hotelDetailsHref={`/guide/hotels/${encodeURIComponent(listing.id)}`}
                hotelRateSnapshot={listing.rateSnapshot}
                hideHotelWithoutPhoto
                 hotelAdminControls={canManageHotels ? <HotelCardAdminControls
                   hotelId={listing.id}
                   canManage
                   variant="directory"
                   data={hotelDirectoryAdminData(listing)}
                   actions={hotelCardActions}
                 /> : undefined}
              />;
            }
            return <HotelListingCard
              key={listing.id}
              listing={listing}
              index={index}
              saved={favoriteIds.has(listing.id)}
              onToggleSaved={() => toggleFavorite(listing.id)}
              onFindHotel={findHotel}
              distanceLabel={nearbyActive && nearbyPosition ? nearbyDistanceLabel(nearbyPosition, listing.position) : undefined}
              adminControls={canManageHotels ? <HotelCardAdminControls
                hotelId={listing.id}
                canManage
                variant="directory"
                data={hotelDirectoryAdminData(listing)}
                actions={hotelCardActions}
              /> : undefined}
            />;
          })}
          </section>
          {displayedHotelListings.length > hotelResultLimit && <button className="hotel-show-more" type="button" onClick={() => setHotelResultLimit((limit) => limit + 12)} data-testid="button-show-more-hotels">Show more hotels</button>}
        </> : !showVideoHotelDirectory ? (
          <div className="hotel-directory-empty">
            <strong>{hotelSavedOnly
              ? favoriteQuery.isLoading ? 'Loading saved hotels…' : favoriteQuery.isError ? 'Saved hotels are unavailable right now.' : 'No saved hotels yet.'
              : hotelLoading ? 'Checking hotel details…' : hotelSearch || hotelFiltersActive ? 'No hotels match these search and filter options.' : 'No hotels match this search.'}</strong>
            <p>
              {hotelSavedOnly ? 'Use Save on a hotel card to keep it in this list.' : 'Try another hotel name or area.'}
            </p>
          </div>
        ) : null}
      </> : category === 'Food & drink' ? <>
        {limitsEnabled && !premiumUnlocked && <p className="premium-free-limit-note" role="status">
          {`The first ${freeLimits?.eat ?? 50} restaurant listings are free. Other listings are Premium.`}
        </p>}
        <div className="guide-directory-view-tabs">
          <div className="hotel-search-panel__view-tabs" role="group" aria-label="Filter restaurant listings">
            <button
              type="button"
              className={`hotel-search-panel__view-tab${foodSavedOnly ? '' : ' is-active'}`}
              aria-pressed={!foodSavedOnly}
              onClick={() => { setFoodSavedOnly(false); setFoodResultLimit(12); }}
            >
              <Utensils size={15} />All restaurants
            </button>
            <button
              type="button"
              className={`hotel-search-panel__view-tab${foodSavedOnly ? ' is-active' : ''}`}
              aria-pressed={foodSavedOnly}
              onClick={openSavedRestaurants}
            >
              <Bookmark size={15} />Saved restaurants
            </button>
          </div>
        </div>
        <div className="eat-directory-toolbar">
          <DirectoryAutocomplete
            value={foodSearchInput}
            onChange={(value) => {
              setFoodSearchInput(value);
              if (!value.trim()) {
                setFoodSearch('');
                setSelectedFoodSearchId(null);
              }
            }}
            onSelect={selectFoodSearch}
            onSubmitSearch={submitFoodSearch}
            suggestions={foodSearchSuggestions}
            placeholder="Search by name, category, area or food"
            ariaLabel="Search restaurant listings by name, category, area or food preference"
            testId="input-eat-search"
            buttonTestId="button-eat-search"
            fieldClassName="eat-directory-search"
          />
          <button
            className={`street-nearby-button eat-directory-filter__trigger${nearbyActive ? ' is-active' : ''}`}
            type="button"
            onClick={showNearbyFood}
            disabled={nearbyLoading}
            aria-pressed={nearbyActive}
            data-testid="button-eat-nearby"
          >
            {nearbyLoading ? <LoaderCircle size={16} className="spin" /> : <LocateFixed size={16} />}
            {nearbyLoading ? 'Finding your location…' : nearbyActive ? 'Clear nearby sort' : 'Nearby me'}
          </button>
          <div className="eat-directory-filter">
            <button
              type="button"
              className="eat-directory-filter__trigger"
              aria-expanded={foodFiltersOpen}
              aria-controls="eat-directory-filter-panel"
              onClick={() => setFoodFiltersOpen((open) => !open)}
              data-testid="button-eat-filters"
            >
              <SlidersHorizontal size={16} />
              Filter places
            </button>
            {foodFiltersOpen && <div className="eat-directory-filter__panel" id="eat-directory-filter-panel">
              <label>
                Location
                <select value={draftFoodAreaFilter} onChange={(event) => setDraftFoodAreaFilter(event.target.value)} data-testid="select-eat-location">
                  <option value="all">All areas</option>
                  {foodFilterOptions.areas.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label>
                Food preference
                <select value={draftFoodPreferenceFilter} onChange={(event) => setDraftFoodPreferenceFilter(event.target.value)} data-testid="select-eat-preference">
                  <option value="all">All food preferences</option>
                  {foodFilterOptions.preferences.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <div className="eat-directory-filter__actions">
                <button type="button" className="eat-directory-filter__apply" onClick={applyFoodFilters}>Apply</button>
                <button type="button" className="eat-directory-filter__clear" onClick={clearFoodFilters}>Clear filters</button>
              </div>
            </div>}
          </div>
        </div>
        {nearbyError && <p className="street-nearby-message" role="status">{nearbyError}</p>}
        {nearbyActive && nearbyPosition && <p className="street-nearby-message" role="status">Sorted by straight-line distance from your device location. Listings without mapped coordinates appear last with distance unavailable.</p>}
        {filteredFoodListings.length ? <>
          <section className="guide-grid guide-grid--horizontal" aria-label="Bangkok establishment directory from the spreadsheet and map listings">
            {filteredFoodListings.slice(0, foodResultLimit).map((entry, index) => {
              const photoPlan = foodCardPhotoPlans.get(entry.id);
              if (limitsEnabled && !premiumUnlocked && !freeFoodIds.has(entry.id)) {
                return <PremiumLockedCard
                  key={entry.id}
                  title={entry.name}
                  subtitle={entry.location}
                  imageUrl={entry.imageUrl ?? photoPlan?.fallbackPhoto?.url}
                  imageAlt={entry.imageAlt ?? photoPlan?.fallbackPhoto?.alt}
                  feature="Restaurants"
                  onUnlock={setLockedPremiumItem}
                />;
              }
              return (
                <GuideCard
                  key={entry.id}
                  entry={entry}
                  index={index}
                  detailHref={getGuideDetailPath(entry)}
                  saved={favoriteIds.has(entry.id)}
                  ratingSummary={summariesByPlace.get(entry.id) ?? null}
                  onToggleSaved={() => toggleFavorite(entry.id)}
                  onFindFood={findFoodPlace}
                  distanceLabel={nearbyActive && nearbyPosition ? nearbyDistanceLabel(nearbyPosition, entry.position) : undefined}
                  foodFallbackPhoto={photoPlan?.fallbackPhoto ?? null}
                  hideFoodSourcePhoto={photoPlan?.hideSourcePhoto}
                />
              );
            })}
          </section>
          {filteredFoodListings.length > foodResultLimit && <button className="hotel-show-more" type="button" onClick={() => setFoodResultLimit((limit) => limit + 12)}>Show more</button>}
        </> : <div className="hotel-directory-empty">
              <strong>
                {foodSavedOnly
                  ? favoriteQuery.isLoading
                    ? 'Loading saved restaurants…'
                    : favoriteQuery.isError
                      ? 'Saved restaurants are unavailable right now.'
                      : 'No saved restaurants match these filters.'
                  : 'No places match these filters.'}
              </strong>
              {foodSavedOnly && !favoriteQuery.isLoading && !favoriteQuery.isError
                ? <p>Use Save on a restaurant card to add it to this list.</p>
                : null}
              <button type="button" className="eat-directory-filter__clear" onClick={clearFoodFilters}>Clear filters</button>
            </div>}
      </> : category === 'Metro & transit' ? <>
        <Suspense fallback={<p role="status">Loading Metro map…</p>}>
          <MetroMapPlanner />
        </Suspense>
      </> : category === 'Streets & neighborhoods' ? <>
        {limitsEnabled && !premiumUnlocked && <p className="premium-free-limit-note" role="status">
          {`The first ${freeLimits?.markets ?? 50} markets are free. Other listings are Premium.`}
        </p>}
        <div className="guide-directory-view-tabs">
          <div className="hotel-search-panel__view-tabs" role="group" aria-label="Filter market listings">
            <button
              type="button"
              className={`hotel-search-panel__view-tab${streetSavedOnly ? '' : ' is-active'}`}
              aria-pressed={!streetSavedOnly}
              onClick={() => { setStreetSavedOnly(false); setStreetResultLimit(24); }}
            >
              <MapPin size={15} />All markets
            </button>
            <button
              type="button"
              className={`hotel-search-panel__view-tab${streetSavedOnly ? ' is-active' : ''}`}
              aria-pressed={streetSavedOnly}
              onClick={openSavedMarkets}
            >
              <Bookmark size={15} />Saved markets
            </button>
          </div>
        </div>
        <section className="eat-directory-toolbar" aria-label="Find Bangkok markets and streets">
          <DirectoryAutocomplete
            value={streetSearchInput}
            onChange={(value) => {
              setStreetSearchInput(value);
              if (!value.trim()) {
                setStreetSearch('');
                setSelectedStreetSearchId(null);
              }
            }}
            onSelect={selectStreetSearch}
            onSubmitSearch={submitStreetSearch}
            suggestions={streetSearchSuggestions}
            placeholder="Search markets, streets or areas"
            ariaLabel="Search markets, streets, areas or highlights"
            testId="input-street-search"
            buttonTestId="button-street-search"
            fieldClassName="eat-directory-search"
          />
          <button
            className={`street-nearby-button eat-directory-filter__trigger${nearbyActive ? ' is-active' : ''}`}
            type="button"
            onClick={showNearbyStreets}
            disabled={nearbyLoading}
            aria-pressed={nearbyActive}
            data-testid="button-streets-nearby"
          >
            {nearbyLoading ? <LoaderCircle size={16} className="spin" /> : <LocateFixed size={16} />}
            {nearbyLoading ? 'Finding your location…' : nearbyActive ? 'Clear nearby sort' : 'Nearby me'}
          </button>
          <div className="eat-directory-filter">
            <button
              type="button"
              className="eat-directory-filter__trigger"
              aria-expanded={streetFiltersOpen}
              aria-controls="street-filter-panel"
              onClick={() => setStreetFiltersOpen((open) => !open)}
              data-testid="button-street-filters"
            >
              <SlidersHorizontal size={16} />Filter places
            </button>
            {streetFiltersOpen && <div className="eat-directory-filter__panel" id="street-filter-panel">
              <label>
                Category
                <select value={draftStreetPart} onChange={(event) => setDraftStreetPart(event.target.value)} data-testid="select-street-category">
                  <option value="all">All categories</option>
                  {streetParts.map((part) => <option key={part.id} value={part.id}>{part.label}</option>)}
                </select>
              </label>
              <label>
                Location
                <select value={draftStreetAreaFilter} onChange={(event) => setDraftStreetAreaFilter(event.target.value)} data-testid="select-street-location">
                  <option value="all">All locations</option>
                  {streetAreaOptions.map((area) => <option key={area} value={area}>{area}</option>)}
                </select>
              </label>
              <div className="eat-directory-filter__actions">
                <button type="button" className="eat-directory-filter__apply" onClick={applyStreetFilters}>Apply</button>
                <button type="button" className="eat-directory-filter__clear" onClick={clearStreetFilters}>Clear filters</button>
              </div>
            </div>}
          </div>
        </section>
        {nearbyError && <p className="street-nearby-message" role="status">{nearbyError}</p>}
        {nearbyActive && nearbyPosition && <p className="street-nearby-message" role="status">Sorted by straight-line distance from your device location. Listings without mapped coordinates appear last with distance unavailable.</p>}
        {streetListings.length ? <section className="guide-grid guide-grid--horizontal" aria-label="Popular Bangkok streets">
          {streetListings.slice(0, streetResultLimit).map((entry, index) => {
            if (limitsEnabled && !premiumUnlocked && !freeMarketIds.has(entry.id)) {
              return <PremiumLockedCard
                key={entry.id}
                title={entry.name}
                subtitle={entry.location}
                imageUrl={entry.imageUrl}
                imageAlt={entry.imageAlt}
                feature="Markets"
                onUnlock={setLockedPremiumItem}
              />;
            }
            return <GuideCard
              key={entry.id}
              entry={entry}
              index={index}
              detailHref={getGuideDetailPath(entry)}
              saved={favoriteIds.has(entry.id)}
              ratingSummary={summariesByPlace.get(entry.id) ?? null}
              onToggleSaved={() => toggleFavorite(entry.id)}
              onFindStreet={() => findStreet(entry)}
              distanceLabel={nearbyActive && nearbyPosition ? nearbyDistanceLabel(nearbyPosition, entry.position) : undefined}
            />;
          })}
        </section> : <div className="hotel-directory-empty">
          <strong>
            {streetSavedOnly
              ? favoriteQuery.isLoading
                ? 'Loading saved markets…'
                : favoriteQuery.isError
                  ? 'Saved markets are unavailable right now.'
                  : 'No saved markets match these filters.'
              : 'No streets match that filter.'}
          </strong>
          <p>
            {streetSavedOnly && !favoriteQuery.isLoading && !favoriteQuery.isError
              ? 'Use Save on a market card to add it to this list.'
              : 'Try another street name, area or highlight.'}
          </p>
        </div>}
        {streetListings.length > streetResultLimit && <button className="hotel-show-more" type="button" onClick={() => setStreetResultLimit((limit) => limit + 24)}>Show more streets</button>}
      </> : category === 'Places to see' ? <>
        {limitsEnabled && !premiumUnlocked && <p className="premium-free-limit-note" role="status">
          {`The first ${freeLimits?.attractions ?? 10} attractions are free. Other listings are Premium.`}
        </p>}
        <div className="guide-directory-view-tabs">
          <div className="hotel-search-panel__view-tabs" role="group" aria-label="Filter attraction listings">
            <button
              type="button"
              className={`hotel-search-panel__view-tab${popularPlaceSavedOnly ? '' : ' is-active'}`}
              aria-pressed={!popularPlaceSavedOnly}
              onClick={() => { setPopularPlaceSavedOnly(false); setPopularPlaceResultLimit(24); }}
            >
              <Landmark size={15} />All attractions
            </button>
            <button
              type="button"
              className={`hotel-search-panel__view-tab${popularPlaceSavedOnly ? ' is-active' : ''}`}
              aria-pressed={popularPlaceSavedOnly}
              onClick={openSavedAttractions}
            >
              <Bookmark size={15} />Saved attractions
            </button>
          </div>
        </div>
        <section className="eat-directory-toolbar" aria-label="Find a Bangkok popular place">
          <DirectoryAutocomplete
            value={popularPlaceSearchInput}
            onChange={(value) => {
              setPopularPlaceSearchInput(value);
              if (!value.trim()) {
                setPopularPlaceSearch('');
                setSelectedPopularPlaceSearchId(null);
              }
            }}
            onSelect={selectPopularPlaceSearch}
            onSubmitSearch={submitPopularPlaceSearch}
            suggestions={popularPlaceSearchSuggestions}
            placeholder="Search places by name, area or what they are known for"
            ariaLabel="Search popular places by name, area or highlights"
            testId="input-popular-place-search"
            buttonTestId="button-popular-place-search"
            fieldClassName="eat-directory-search"
          />
          <button
            className={`street-nearby-button eat-directory-filter__trigger${nearbyActive ? ' is-active' : ''}`}
            type="button"
            onClick={() => showNearbySort('places')}
            disabled={nearbyLoading}
            aria-pressed={nearbyActive}
            data-testid="button-popular-places-nearby"
          >
            {nearbyLoading ? <LoaderCircle size={16} className="spin" /> : <LocateFixed size={16} />}
            {nearbyLoading ? 'Finding your location…' : nearbyActive ? 'Clear nearby sort' : 'Nearby me'}
          </button>
          <div className="eat-directory-filter">
            <button
              type="button"
              className="eat-directory-filter__trigger"
              aria-expanded={popularPlaceFiltersOpen}
              aria-controls="popular-place-filter-panel"
              onClick={() => setPopularPlaceFiltersOpen((open) => !open)}
              data-testid="button-popular-place-filters"
            >
              <SlidersHorizontal size={16} />Filter places
            </button>
            {popularPlaceFiltersOpen && <div className="eat-directory-filter__panel" id="popular-place-filter-panel">
              <label>
                Category
                <select value={draftPopularPlacePart} onChange={(event) => setDraftPopularPlacePart(event.target.value)} data-testid="select-popular-place-category">
                  <option value="all">All categories</option>
                  {popularPlaceParts.map((part) => <option key={part.id} value={part.id}>{part.label}</option>)}
                </select>
              </label>
              <label>
                Location
                <select value={draftPopularPlaceAreaFilter} onChange={(event) => setDraftPopularPlaceAreaFilter(event.target.value)} data-testid="select-popular-place-location">
                  <option value="all">All locations</option>
                  {popularPlaceAreaOptions.map((area) => <option key={area} value={area}>{area}</option>)}
                </select>
              </label>
              <div className="eat-directory-filter__actions">
                <button type="button" className="eat-directory-filter__apply" onClick={applyPopularPlaceFilters}>Apply</button>
                <button type="button" className="eat-directory-filter__clear" onClick={clearPopularPlaceFilters}>Clear filters</button>
              </div>
            </div>}
          </div>
        </section>
        {nearbyError && <p className="street-nearby-message" role="status">{nearbyError}</p>}
        {nearbyActive && nearbyPosition && <p className="street-nearby-message" role="status">Sorted by straight-line distance from your device location. Listings without mapped coordinates appear last with distance unavailable.</p>}
        {popularPlaceListings.length ? <section className="guide-grid guide-grid--horizontal guide-grid--popular-places" aria-label="Popular places in Bangkok">
          {popularPlaceListings.slice(0, popularPlaceResultLimit).map((entry, index) => {
            if (limitsEnabled && !premiumUnlocked && !freeAttractionIds.has(entry.id)) {
              return <PremiumLockedCard
                key={entry.id}
                title={entry.name}
                subtitle={entry.location}
                imageUrl={entry.imageUrl}
                imageAlt={entry.imageAlt}
                feature="Attractions"
                onUnlock={setLockedPremiumItem}
              />;
            }
            return <GuideCard
              key={entry.id}
              entry={entry}
              index={index}
              detailHref={getGuideDetailPath(entry)}
              saved={favoriteIds.has(entry.id)}
              ratingSummary={summariesByPlace.get(entry.id) ?? null}
              onToggleSaved={() => toggleFavorite(entry.id)}
              onFindPlace={() => findPopularPlace(entry)}
              distanceLabel={nearbyActive && nearbyPosition ? nearbyDistanceLabel(nearbyPosition, entry.position) : undefined}
            />;
          })}
        </section> : <div className="hotel-directory-empty">
          <strong>
            {popularPlaceSavedOnly
              ? favoriteQuery.isLoading
                ? 'Loading saved attractions…'
                : favoriteQuery.isError
                  ? 'Saved attractions are unavailable right now.'
                  : 'No saved attractions match these filters.'
              : 'No places match that search or category.'}
          </strong>
          <p>
            {popularPlaceSavedOnly && !favoriteQuery.isLoading && !favoriteQuery.isError
              ? 'Use Save on an attraction card to add it to this list.'
              : 'Try another place name or category.'}
          </p>
        </div>}
        {popularPlaceListings.length > popularPlaceResultLimit && <button className="hotel-show-more" type="button" onClick={() => setPopularPlaceResultLimit((limit) => limit + 24)}>Show more places</button>}
      </> : <section className="guide-grid" aria-label={`${category} recommendations`}>
        {shuffledEntries.map((entry, index) => (
          <GuideCard
            key={entry.id}
            entry={entry}
            index={index}
            detailHref={getGuideDetailPath(entry)}
            saved={favoriteIds.has(entry.id)}
            ratingSummary={summariesByPlace.get(entry.id) ?? null}
            onToggleSaved={() => toggleFavorite(entry.id)}
          />
        ))}
      </section>}
      <SeoFaqSection path={faqPath} />
      <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
    </AppShell>
  );
}
