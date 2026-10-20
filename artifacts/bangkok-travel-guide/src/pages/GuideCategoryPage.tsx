import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, LoaderCircle, MapPin, Search } from 'lucide-react';
import {
  getListFavoritesQueryKey,
  getListReviewSummariesQueryKey,
  useListFavorites,
  useListReviewSummaries,
  useRemoveFavorite,
  useSaveFavorite,
} from '@workspace/api-client-react';
import { AppShell, LoadingPanel, SignInNudge } from '../components/AppShell';
import { GuideCard } from '../components/GuideCard';
import { HotelListingCard } from '../components/HotelListingCard';
import { MetroTimetablePanel } from '../components/MetroTimetablePanel';
import { buildHotelDirectory, hasHotelVideoSnapshot, type HotelDirectoryListing } from '../data/hotel-directory';
import { buildFoodDirectory } from '../data/food-directory';
import type { BangkokMapPlace } from '../data/bangkok-map';
import { guideEntries, type GuideCategory } from '../data/guide';
import { fetchBangkokHotels, fetchBangkokMapPlaces, getCachedBangkokHotels, getCachedBangkokMapPlaces } from '../lib/overpass-hotels';
import { queueHotelDestination } from '../lib/hotel-map-handoff';

const categoryIntro: Record<GuideCategory, string> = {
  Hotels: 'Search Bangkok stays by name or area. The video-sourced Agoda prices are dated snapshots, not live availability.',
  'Food & drink': 'Find restaurants, street food and cafés across Bangkok.',
  'Metro & transit': 'Check rail lines, stations and transfer information.',
  'Streets & neighborhoods': 'Compare Bangkok neighborhoods and nearby sights.',
  'Places to see': 'Browse temples, markets and Bangkok landmarks.',
};

export default function GuideCategoryPage({ category }: { category: GuideCategory }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const cache = useQueryClient();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);
  const [osmHotels, setOsmHotels] = useState<BangkokMapPlace[]>([]);
  const [osmFoodPlaces, setOsmFoodPlaces] = useState<BangkokMapPlace[]>([]);
  const [hotelLoading, setHotelLoading] = useState(false);
  const [hotelLoadError, setHotelLoadError] = useState(false);
  const [hotelRetry, setHotelRetry] = useState(0);
  const [foodLoading, setFoodLoading] = useState(false);
  const [foodLoadError, setFoodLoadError] = useState(false);
  const [foodRetry, setFoodRetry] = useState(0);
  const [hotelSearch, setHotelSearch] = useState('');
  const [hotelSearchInput, setHotelSearchInput] = useState('');
  const [hotelResultLimit, setHotelResultLimit] = useState(60);
  const [foodResultLimit, setFoodResultLimit] = useState(60);
  const [hotelHandoffError, setHotelHandoffError] = useState(false);
  const favoriteQuery = useListFavorites({
    query: { enabled: hasTravelerAccess, queryKey: getListFavoritesQueryKey() },
    request: { credentials: 'include' },
  });
  const reviewSummaries = useListReviewSummaries({
    query: { enabled: hasTravelerAccess, queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const saveFavorite = useSaveFavorite({ request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  useEffect(() => {
    if (category !== 'Hotels' || !hasTravelerAccess) return;
    const controller = new AbortController();
    const cached = getCachedBangkokHotels();
    if (cached) setOsmHotels(cached.places);
    setHotelLoading(true);
    setHotelLoadError(false);
    fetchBangkokHotels({ force: hotelRetry > 0, signal: controller.signal })
      .then((places) => setOsmHotels(places))
      .catch(() => {
        if (!controller.signal.aborted) setHotelLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setHotelLoading(false);
      });
    return () => controller.abort();
  }, [category, hasTravelerAccess, hotelRetry]);
  useEffect(() => {
    if (category !== 'Food & drink' || !hasTravelerAccess) return;
    const controller = new AbortController();
    const cached = getCachedBangkokMapPlaces();
    if (cached) setOsmFoodPlaces(cached.places.filter((place) => place.category === 'Restaurants'));
    setFoodLoading(true);
    setFoodLoadError(false);
    fetchBangkokMapPlaces({ force: foodRetry > 0, requireFoodAddressPrecision: true, signal: controller.signal })
      .then((places) => setOsmFoodPlaces(places.filter((place) => place.category === 'Restaurants')))
      .catch(() => {
        if (!controller.signal.aborted) setFoodLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setFoodLoading(false);
      });
    return () => controller.abort();
  }, [category, hasTravelerAccess, foodRetry]);
  const entries = useMemo(
    () => guideEntries.filter((entry) => entry.category === category),
    [category],
  );
  const hotelListings = useMemo(
    () => buildHotelDirectory(osmHotels).filter(hasHotelVideoSnapshot),
    [osmHotels],
  );
  const filteredHotelListings = useMemo(() => {
    const query = hotelSearch.trim().toLocaleLowerCase();
    if (!query) return hotelListings;
    return hotelListings.filter((hotel) => [
      hotel.name,
      hotel.location,
      hotel.address ?? '',
      hotel.about,
      hotel.propertyType ?? '',
      hotel.website ?? '',
      hotel.sourceName,
    ].some((value) => value.toLocaleLowerCase().includes(query)));
  }, [hotelListings, hotelSearch]);
  const foodListings = useMemo(() => buildFoodDirectory(osmFoodPlaces), [osmFoodPlaces]);
  const favoriteIds = useMemo(
    () => new Set((favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)),
    [favoriteQuery.data?.favorites],
  );
  const summariesByPlace = useMemo(
    () => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])),
    [reviewSummaries.data?.summaries],
  );

  if (!isLoaded) {
    return <div className="page-shell"><LoadingPanel /></div>;
  }

  if (!isSignedIn) {
    return (
      <AppShell eyebrow="Bangkok guide feature" title={category} intro="Sign in to open this section of the guide.">
        <SignInNudge>{`Sign in to see the detailed ${category.toLowerCase()} guide.`}</SignInNudge>
      </AppShell>
    );
  }

  function toggleFavorite(placeId: string) {
    const mutation = favoriteIds.has(placeId) ? removeFavorite : saveFavorite;
    mutation.mutate({ placeId }, {
      onSuccess: () => cache.invalidateQueries({ queryKey: getListFavoritesQueryKey() }),
    });
  }

  function findHotel(listing: HotelDirectoryListing) {
    if (!listing.position) return;
    const saved = queueHotelDestination({
      id: listing.id,
      name: listing.name,
      address: listing.address ?? listing.location,
      position: listing.position,
      ...(listing.imageUrl ? { imageUrl: listing.imageUrl } : {}),
      description: listing.about,
    });
    if (!saved) {
      setHotelHandoffError(true);
      return;
    }
    setHotelHandoffError(false);
    navigate('/dashboard');
  }

  return (
    <AppShell eyebrow="Bangkok field guide" title={category} intro={categoryIntro[category]}>
      {favoriteQuery.isError && <p className="form-error" role="alert">Saved places are temporarily unavailable. You can still browse this guide.</p>}
      {reviewSummaries.isError && <p className="rating-load-note" role="status">Traveler ratings are temporarily unavailable.</p>}
      {category === 'Hotels' ? <>
        <section className="hotel-search-panel" aria-label="Hotel search">
          <div className="hotel-search-panel__tabs">
            <span className="hotel-search-panel__active-tab"><Building2 size={15} />Hotels</span>
            <span className="hotel-search-panel__destination"><MapPin size={15} />Bangkok, Thailand</span>
          </div>
          <form className="hotel-search-panel__form" onSubmit={(event) => { event.preventDefault(); setHotelSearch(hotelSearchInput.trim()); setHotelResultLimit(60); }}>
            <label className="hotel-search-panel__field">
              <Search size={20} aria-hidden="true" />
              <input value={hotelSearchInput} onChange={(event) => setHotelSearchInput(event.target.value)} placeholder="Search hotels by name, area or address" aria-label="Search hotels by name, area or address" data-testid="input-hotel-search" />
            </label>
            <button className="hotel-search-panel__submit" type="submit"><Search size={15} />SEARCH</button>
          </form>
        </section>
        <div className="hotel-directory-status" aria-live="polite">
          <span>
            {filteredHotelListings.length} Agoda hotel listings from your video snapshots.
            {' '}A matched street address is shown when available; otherwise, the area from the video is shown. Missing details are marked. Prices and ratings are dated snapshots, not live.
          </span>
          {hotelLoading && <span><LoaderCircle size={15} className="spin" />Refreshing hotel map locations</span>}
          {hotelLoadError && <span>Could not refresh map addresses. Video hotel listings remain available.</span>}
          {hotelLoadError && <button type="button" onClick={() => setHotelRetry((retry) => retry + 1)}>Retry hotel search</button>}
        </div>
        {hotelHandoffError && <p className="form-error" role="alert">Could not open this hotel on the dashboard map. Please try again.</p>}
        {filteredHotelListings.length ? <>
          <section className="hotel-directory-list" aria-label="Bangkok hotel search results">
          {filteredHotelListings.slice(0, hotelResultLimit).map((listing, index) => listing.guideEntry ? (
            <GuideCard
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
              hotelDetailsHref={`/guide/hotels/${encodeURIComponent(listing.id)}`}
              hotelSourceName={listing.sourceName}
              hotelSourceUrl={listing.sourceUrl}
                hotelRateSnapshot={listing.rateSnapshot}
            />
          ) : (
            <HotelListingCard
              key={listing.id}
              listing={listing}
              index={index}
              saved={favoriteIds.has(listing.id)}
              onToggleSaved={() => toggleFavorite(listing.id)}
              onFindHotel={findHotel}
            />
          ))}
          </section>
          {filteredHotelListings.length > hotelResultLimit && <button className="hotel-show-more" type="button" onClick={() => setHotelResultLimit((limit) => limit + 60)} data-testid="button-show-more-hotels">Show more hotels</button>}
        </> : (
          <div className="hotel-directory-empty">
            <strong>{hotelLoading ? 'Checking hotel details…' : 'No Agoda hotel listings match this search.'}</strong>
            <p>
              Try another hotel name or area.
            </p>
          </div>
        )}
      </> : category === 'Food & drink' ? <>
        <div className="hotel-directory-status" aria-live="polite">
          <span>
            {!foodLoading && `Showing ${foodListings.length} Bangkok food places.`}
            {' '}Exact-address listings use a matched photo. Selected guide places show a clearly labeled area and their matched guide photo. OpenStreetMap coverage may be incomplete.
          </span>
          {foodLoading && <span><LoaderCircle size={15} className="spin" />Loading Bangkok food places…</span>}
          {foodLoadError && foodListings.length > 0 && <span>Could not refresh OpenStreetMap. Saved or featured places remain available.</span>}
          {foodLoadError && <button type="button" onClick={() => setFoodRetry((retry) => retry + 1)}>Retry</button>}
        </div>
        {foodListings.length ? <>
          <section className="guide-grid" aria-label="Bangkok food places with exact addresses and photos">
            {foodListings.slice(0, foodResultLimit).map((entry, index) => (
              <GuideCard
                key={entry.id}
                entry={entry}
                index={index}
                saved={favoriteIds.has(entry.id)}
                ratingSummary={summariesByPlace.get(entry.id) ?? null}
                onToggleSaved={() => toggleFavorite(entry.id)}
              />
            ))}
          </section>
          {foodListings.length > foodResultLimit && <button className="hotel-show-more" type="button" onClick={() => setFoodResultLimit((limit) => limit + 60)}>Show more food places</button>}
        </> : !foodLoading && <div className="hotel-directory-empty">
              <strong>No Bangkok food places with a verified photo are available.</strong>
              {foodLoadError && <p>Could not refresh OpenStreetMap. Please try again.</p>}
            </div>}
      </> : category === 'Metro & transit' ? <>
        <MetroTimetablePanel />
        <section className="guide-grid" aria-label={`${category} recommendations`}>
          {entries.map((entry, index) => (
            <GuideCard
              key={entry.id}
              entry={entry}
              index={index}
              saved={favoriteIds.has(entry.id)}
              ratingSummary={summariesByPlace.get(entry.id) ?? null}
              onToggleSaved={() => toggleFavorite(entry.id)}
            />
          ))}
        </section>
      </> : <section className="guide-grid" aria-label={`${category} recommendations`}>
        {entries.map((entry, index) => (
          <GuideCard
            key={entry.id}
            entry={entry}
            index={index}
            saved={favoriteIds.has(entry.id)}
            ratingSummary={summariesByPlace.get(entry.id) ?? null}
            onToggleSaved={() => toggleFavorite(entry.id)}
          />
        ))}
      </section>}
    </AppShell>
  );
}
