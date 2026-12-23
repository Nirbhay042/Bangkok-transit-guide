import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, Bookmark, Building2, MapPin, Navigation } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  getListFavoritesQueryKey,
  getListPublicHotelCardOverridesQueryKey,
  useGetCurrentPremiumPass,
  useGetSubscriptionAccessPolicy,
  useListFavorites,
  useListPublicHotelCardOverrides,
  useRemoveFavorite,
  useSaveFavorite,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { PremiumLockedCard, PremiumUnlockDialog, type LockedPremiumItem } from '../components/PremiumUnlock';
import { buildHotelDirectory, hasHotelRateSnapshot, type HotelDirectoryListing } from '../data/hotel-directory';
import { hotelVideoListings } from '../data/hotel-video-listings';
import { isPointInBangkok } from '../data/bangkok-map';
import type { HotelVideoListing } from '../components/HotelVideoDirectory';
import { useAuth } from '../lib/auth-client';
import { buildAgodaHotelDetailsUrl } from '../lib/agoda-hotel-links';
import { useLocalCurrency } from '../lib/currencyDisplay';
import { readGuestFavoriteIds, saveGuestFavoriteIds } from '../lib/guestFavorites';
import { fetchBangkokHotels, getCachedBangkokHotels } from '../lib/overpass-hotels';
import { googleMapsLocationUrl } from '../lib/google-maps-url';
import { LocalHotelPrice } from '../components/LocalHotelPrice';
import {
  applyHotelDirectoryOverride,
  applyHotelVideoOverride,
  isCustomHotelCardId,
  makeCustomHotelVideoListing,
  makeHotelCardOverrideMap,
} from '../lib/hotel-card-overrides';

export default function HotelDetailsPage({ hotelId }: { hotelId: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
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
  const favoriteQuery = useListFavorites({
    query: { enabled: isSignedIn === true, queryKey: getListFavoritesQueryKey() },
    request: { credentials: 'include' },
  });
  const hotelOverridesQuery = useListPublicHotelCardOverrides({
    query: {
      queryKey: getListPublicHotelCardOverridesQueryKey(),
      staleTime: 60_000,
    },
  });
  const hotelOverrideMap = useMemo(
    () => makeHotelCardOverrideMap(hotelOverridesQuery.data?.items),
    [hotelOverridesQuery.data?.items],
  );
  const saveFavorite = useSaveFavorite({ request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  const currency = useLocalCurrency();
  const [listings, setListings] = useState<HotelDirectoryListing[]>(() => {
    const cached = getCachedBangkokHotels();
    return buildHotelDirectory(cached?.places ?? []);
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);
  const [guestFavoriteIds, setGuestFavoriteIds] = useState<string[]>(readGuestFavoriteIds);

  useEffect(() => {
    const controller = new AbortController();
    const cached = getCachedBangkokHotels();
    if (cached) {
      setListings(buildHotelDirectory(cached.places));
      setLoading(false);
    }
    fetchBangkokHotels({ signal: controller.signal })
      .then((places) => {
        setListings(buildHotelDirectory(places));
        setLoadError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const visibleListings = useMemo(
    () => listings
      .filter((hotel) => !hotelOverrideMap.get(hotel.id)?.isHidden)
      .map((hotel) => applyHotelDirectoryOverride(hotel, hotelOverrideMap.get(hotel.id)?.overrides)),
    [hotelOverrideMap, listings],
  );
  const listing = visibleListings.find((hotel) => hotel.id === hotelId);
  const videoHotelBase = hotelVideoListings.find((hotel) => hotel.id === hotelId || hotel.directoryId === hotelId);
  const savedHotelOverride = hotelOverrideMap.get(hotelId);
  const videoHotel = videoHotelBase
    ? !hotelOverrideMap.get(videoHotelBase.directoryId ?? videoHotelBase.id)?.isHidden
      ? applyHotelVideoOverride(
          videoHotelBase,
          hotelOverrideMap.get(videoHotelBase.directoryId ?? videoHotelBase.id)?.overrides,
        )
      : undefined
    : isCustomHotelCardId(hotelId) && savedHotelOverride && !savedHotelOverride.isHidden
      ? makeCustomHotelVideoListing(hotelId, savedHotelOverride.overrides)
      : undefined;
  const hotelName = listing?.name ?? videoHotel?.name;
  const favoritePlaceId = listing?.id ?? videoHotel?.directoryId ?? videoHotel?.id;
  const favoriteIds = new Set(isSignedIn
    ? (favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)
    : guestFavoriteIds);
  const isSaved = favoritePlaceId ? favoriteIds.has(favoritePlaceId) : false;
  const photoUrl = videoHotel?.imageUrl ?? listing?.imageUrl;
  const photoAlt = listing?.imageAlt ?? videoHotel?.imageAlt ?? (hotelName ? `Photo of ${hotelName}` : undefined);
  const freeLimit = accessPolicy.data?.freeLimits.hotels ?? 100;
  const freeHotelIds = useMemo(() => new Set(visibleListings
    .filter(hasHotelRateSnapshot)
    .sort((left, right) => left.name.localeCompare(right.name, 'en') || left.id.localeCompare(right.id))
    .slice(0, freeLimit)
    .map((hotel) => hotel.id)), [freeLimit, visibleListings]);
  const premiumEntitlementLoading = !isLoaded
    || accessPolicy.isPending
    || (isSignedIn && currentPremiumPass.isPending)
    || (!listing && Boolean(videoHotel) && loading);
  const premiumUnlocked = !(accessPolicy.data?.enabled ?? true)
    || currentPremiumPass.data?.adminAccess === true
    || currentPremiumPass.data?.pass?.hasPremiumAccess === true;
  const accessPlaceId = listing?.id ?? videoHotel?.directoryId;
  const listingLocked = Boolean((listing || videoHotel)
    && !premiumUnlocked
    && (!accessPlaceId || !freeHotelIds.has(accessPlaceId)));
  const intro = listing?.location ?? videoHotel?.location ?? 'Search hotels by name, area or address';
  const bookingUrl = hotelName
    ? listing?.bookingUrl?.trim() || videoHotel?.bookingUrl?.trim() || buildAgodaHotelDetailsUrl(hotelName)
    : undefined;
  const mapUrl = hotelName
    ? googleMapsLocationUrl({
        name: hotelName,
        address: listing?.address ?? listing?.location ?? videoHotel?.location,
        ...(listing?.position && isPointInBangkok(listing.position) ? { position: listing.position } : {}),
        searchQuery: [hotelName, listing?.address ?? listing?.location ?? videoHotel?.location, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
      })
    : undefined;
  const formatVideoPrice = (amount: number | null) => amount === null
    ? ''
    : currency.format(amount, 'INR') ?? 'Price unavailable in local currency';

  function toggleFavorite() {
    if (!favoritePlaceId) return;
    if (!isSignedIn) {
      const next = new Set(guestFavoriteIds);
      if (next.has(favoritePlaceId)) next.delete(favoritePlaceId);
      else next.add(favoritePlaceId);
      setGuestFavoriteIds(saveGuestFavoriteIds(next));
      return;
    }
    const mutation = favoriteIds.has(favoritePlaceId) ? removeFavorite : saveFavorite;
    mutation.mutate({ placeId: favoritePlaceId }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListFavoritesQueryKey() }),
    });
  }

  return (
    <AppShell
      eyebrow=""
      title={hotelName ?? 'Hotel details'}
      intro={intro}
      className="hotel-detail-shell"
      beforeHeading={
        <Link className="hotel-detail-back hotel-detail-back--before-heading" href="/guide/hotels" data-testid="link-back-hotels">
          <ArrowLeft size={16} />Hotels
        </Link>
      }
    >
      <section className="hotel-detail-page" data-testid={`page-hotel-details-${hotelId}`}>
        {!listing && !videoHotel ? (
          <div className="hotel-detail-status" role={loadError ? 'alert' : 'status'}>
            {loading ? 'Loading hotel details…' : loadError ? 'Hotel details are temporarily unavailable' : 'Hotel not found'}
          </div>
        ) : premiumEntitlementLoading ? (
          <div className="hotel-detail-status" role="status">Checking hotel access…</div>
        ) : listingLocked ? (
          <PremiumLockedCard
            title={hotelName ?? 'Hotel'}
            subtitle={listing?.location ?? videoHotel?.location ?? ''}
            imageUrl={photoUrl}
            imageAlt={photoAlt}
            feature="Hotels"
            onUnlock={setLockedPremiumItem}
          />
        ) : (
          <>
            <div className="hotel-detail-layout">
              <div className="hotel-detail-photo">
                {photoUrl
                  ? <img
                      src={photoUrl}
                      alt={photoAlt ?? `Photo of ${hotelName ?? 'hotel'}`}
                      loading="eager"
                      decoding="async"
                      onLoad={(event) => {
                        event.currentTarget.style.display = '';
                      }}
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  : <div className="hotel-directory-card__photo-placeholder"><Building2 size={42} /><span>Hotel photo not listed</span></div>}
              </div>
              <div className="hotel-detail-overview">
                <span className="category-label"><Building2 size={15} />Hotels</span>
                {(videoHotel?.starClass || listing?.stars) && (
                  <p className="hotel-detail-rating">{videoHotel?.starClass ?? `${listing?.stars} stars`}</p>
                )}
                <div className="hotel-detail-location">
                  <MapPin size={18} />
                  <div>
                    <small>{listing?.address ? 'Address' : videoHotel ? 'Area' : listing?.rateSnapshot?.area ? 'Area' : 'Location'}</small>
                    <strong>{listing?.address ?? listing?.location ?? videoHotel?.location}</strong>
                  </div>
                </div>
                {listing?.about && <p className="hotel-detail-about">{listing.about}</p>}
              </div>
            </div>

            {videoHotel && (
              <section className="hotel-detail-card-info" aria-label={`Hotel card details for ${videoHotel.name}`} data-testid={`panel-hotel-card-details-${videoHotel.id}`}>
                <div className="hotel-detail-card-info__heading">
                  <div>
                    <span>Hotel card details</span>
                    <h2>{videoHotel.name}</h2>
                  </div>
                  {videoHotel.discountPercent.trim() && <strong className="hotel-detail-card-info__discount">{videoHotel.discountPercent}</strong>}
                </div>
                <div className="hotel-detail-card-info__facts">
                  {videoHotel.location.trim() && <p><span>Area</span>{videoHotel.location}</p>}
                  {videoHotel.transit.trim() && <p><span>Transit</span>{videoHotel.transit}</p>}
                  {videoHotel.nearby.map((place, index) => <p key={`${videoHotel.id}-detail-nearby-${index}`}><span>Nearby</span>{place}</p>)}
                </div>
                {videoHotel.description?.trim() && <p className="hotel-detail-card-info__description">{videoHotel.description}</p>}
                {(videoHotel.finalPrice.trim() || videoHotel.originalPrice.trim() || videoHotel.tripSavings.trim() || videoHotel.couponApplied.trim()) && (
                  <div className="hotel-detail-card-info__offers">
                    {videoHotel.finalPrice.trim() && <p className="hotel-detail-card-info__main-price"><span>Price shown per night</span><strong>{formatVideoPrice(videoHotel.finalPriceAmount) || 'Price unavailable in local currency'}</strong></p>}
                    {videoHotel.originalPrice.trim() && <p><span>Was</span><strong>{formatVideoPrice(videoHotel.originalPriceAmount) || 'Price unavailable in local currency'}</strong></p>}
                    {videoHotel.discountPercent.trim() && <p><span>Discount shown</span><strong>{videoHotel.discountPercent}</strong></p>}
                    {videoHotel.tripSavings.trim() && <p><span>Instant discount</span><strong>{formatVideoPrice(videoHotel.tripSavingsAmount) || 'Price unavailable in local currency'}</strong></p>}
                    {videoHotel.couponApplied.trim() && <p><span>Coupon shown</span><strong>{formatVideoPrice(videoHotel.couponAppliedAmount) || 'Price unavailable in local currency'}</strong></p>}
                  </div>
                )}
                {videoHotel.perks.some((perk) => perk.trim()) && (
                  <div className="hotel-detail-card-info__group">
                    <h3>Hotel benefits</h3>
                    <ul>{videoHotel.perks.filter((perk) => perk.trim()).map((perk, index) => <li key={`${videoHotel.id}-detail-perk-${index}`}>{perk}</li>)}</ul>
                  </div>
                )}
                {videoHotel.promoLabels.some((label) => label.trim()) && (
                  <div className="hotel-detail-card-info__group">
                    <h3>Offers and labels</h3>
                    <ul>{videoHotel.promoLabels.filter((label) => label.trim()).map((label, index) => <li key={`${videoHotel.id}-detail-promo-${index}`}>{label}</li>)}</ul>
                  </div>
                )}
                {(videoHotel.bookingActivity.trim() || videoHotel.soldOutText.trim()) && (
                  <div className="hotel-detail-card-info__activity">
                    {videoHotel.bookingActivity.trim() && <p><span>Booking activity</span>{videoHotel.bookingActivity}</p>}
                    {videoHotel.soldOutText.trim() && <p><span>Availability</span>{videoHotel.soldOutText}</p>}
                  </div>
                )}
                <p className="hotel-detail-rate-note">Prices are per night before taxes and fees. Converted amounts are approximate; prices, availability and booking activity can change. Check current availability for your dates.</p>
              </section>
            )}

            {listing && !listing.rateSnapshot && <>
              <div className="hotel-detail-facts hotel-detail-facts--price-only" aria-label="Hotel rate details">
                <div><small>Price per night</small><strong><LocalHotelPrice value={listing.nightlyPrice} /></strong></div>
              </div>
              <p className="hotel-detail-rate-note">Current room prices aren't listed here. Confirm dates, availability and charges before booking.</p>
            </>}

            <div className="hotel-detail-actions">
              {bookingUrl && (
                <a
                  className="button-primary"
                  href={bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    if (!listing?.bookingUrl?.trim() && !videoHotel?.bookingUrl?.trim()) {
                      event.currentTarget.href = buildAgodaHotelDetailsUrl(hotelName ?? '', new Date());
                    }
                  }}
                  data-testid={`link-hotel-booking-${listing?.id ?? videoHotel?.id}`}
                >
                  <span>Book my hotel</span><ArrowUpRight size={16} />
                </a>
              )}
              {mapUrl && <a className="button-secondary" href={mapUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${hotelName ?? 'hotel'} in Google Maps`} data-testid={`link-find-hotel-${listing?.id ?? videoHotel?.id}`}>
                <Navigation size={16} />Open in Google Maps
              </a>}
              {favoritePlaceId && <button
                type="button"
                className="button-secondary"
                onClick={toggleFavorite}
                disabled={saveFavorite.isPending || removeFavorite.isPending}
                aria-pressed={isSaved}
                data-testid={`button-save-hotel-details-${favoritePlaceId}`}
              >
                <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />{isSaved ? 'Saved' : 'Save'}
              </button>}
            </div>
            {(saveFavorite.isError || removeFavorite.isError) && <p className="hotel-detail-status" role="alert">Could not update this saved hotel. Please try again.</p>}
          </>
        )}
        <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
      </section>
    </AppShell>
  );
}
