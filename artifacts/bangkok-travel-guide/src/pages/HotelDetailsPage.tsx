import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Building2, MapPin, Navigation } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useGetCurrentPremiumPass,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { PremiumLockedCard, PremiumUnlockDialog, type LockedPremiumItem } from '../components/PremiumUnlock';
import { buildHotelDirectory, hasHotelRateSnapshot, type HotelDirectoryListing } from '../data/hotel-directory';
import { useAuth } from '../lib/auth-client';
import { fetchBangkokHotels, getCachedBangkokHotels } from '../lib/overpass-hotels';
import { queueHotelDestination } from '../lib/hotel-map-handoff';
import { HotelRateSnapshotPanel } from '../components/HotelRateSnapshot';
import { LocalHotelPrice } from '../components/LocalHotelPrice';
import { formatSnapshotPrice } from '../data/hotel-rate-snapshot';

function websiteHost(website: string) {
  try {
    const normalized = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    return new URL(normalized).hostname.replace(/^www\./, '');
  } catch {
    return website;
  }
}

function websiteHref(website: string) {
  try {
    const normalized = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    const url = new URL(normalized);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export default function HotelDetailsPage({ hotelId }: { hotelId: string }) {
  const [, navigate] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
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
  const [listings, setListings] = useState<HotelDirectoryListing[]>(() => {
    const cached = getCachedBangkokHotels();
    return buildHotelDirectory(cached?.places ?? []);
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [handoffError, setHandoffError] = useState(false);
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);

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

  const listing = listings.find((hotel) => hotel.id === hotelId);
  const freeLimit = accessPolicy.data?.freeLimits.hotels ?? 100;
  const freeHotelIds = useMemo(() => new Set(listings
    .filter(hasHotelRateSnapshot)
    .sort((left, right) => left.name.localeCompare(right.name, 'en') || left.id.localeCompare(right.id))
    .slice(0, freeLimit)
    .map((hotel) => hotel.id)), [freeLimit, listings]);
  const premiumEntitlementLoading = !isLoaded
    || accessPolicy.isPending
    || (isSignedIn && currentPremiumPass.isPending);
  const premiumUnlocked = !(accessPolicy.data?.enabled ?? true)
    || currentPremiumPass.data?.adminAccess === true
    || currentPremiumPass.data?.pass?.hasPremiumAccess === true;
  const listingLocked = Boolean(listing
    && !premiumUnlocked
    && !freeHotelIds.has(listing.id));
  const intro = listing?.location ?? 'Search hotels by name, area or address';
  const bookingUrl = listing?.website ? websiteHref(listing.website) : undefined;

  function findHotel() {
    if (!listing) return;
    setHandoffError(false);
    const saved = queueHotelDestination({
      id: listing.id,
      name: listing.name,
      address: listing.address ?? listing.location,
      ...(listing.position ? { position: listing.position } : {}),
      ...(listing.imageUrl ? { imageUrl: listing.imageUrl } : {}),
      ...(listing.imageCredit ? { imageCredit: listing.imageCredit } : {}),
      ...(listing.imageSource ? { imageSource: listing.imageSource } : {}),
      ...(listing.imageLicense ? { imageLicense: listing.imageLicense } : {}),
      ...(listing.imageLicenseUrl ? { imageLicenseUrl: listing.imageLicenseUrl } : {}),
      description: listing.about,
    });
    if (saved) navigate('/guide');
    else setHandoffError(true);
  }

  return (
    <AppShell
      eyebrow="Hotel details"
      title={listing?.name ?? 'Hotel details'}
      intro={intro}
    >
      <section className="hotel-detail-page" data-testid={`page-hotel-details-${hotelId}`}>
        <Link className="hotel-detail-back" href="/guide/hotels" data-testid="link-back-hotels">
          <ArrowLeft size={16} />Hotels
        </Link>
        {!listing ? (
          <div className="hotel-detail-status" role={loadError ? 'alert' : 'status'}>
            {loading ? 'Loading hotel details…' : loadError ? 'Hotel details are temporarily unavailable' : 'Hotel not found'}
          </div>
        ) : premiumEntitlementLoading ? (
          <div className="hotel-detail-status" role="status">Checking hotel access…</div>
        ) : listingLocked ? (
          <PremiumLockedCard
            title={listing.name}
            subtitle={listing.location}
            imageUrl={listing.imageUrl}
            imageAlt={listing.imageAlt}
            feature="Hotels"
            onUnlock={setLockedPremiumItem}
          />
        ) : (
          <>
            <div className="hotel-detail-layout">
              <div className="hotel-detail-photo">
                {listing.imageUrl
                  ? <img
                      src={listing.imageUrl}
                      alt={listing.imageAlt ?? `Photo of ${listing.name}`}
                      decoding="async"
                      onLoad={(event) => {
                        const image = event.currentTarget;
                        if (image.naturalWidth < 700 || image.naturalHeight < 450) image.style.display = 'none';
                      }}
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  : <div className="hotel-directory-card__photo-placeholder"><Building2 size={42} /><span>Hotel photo not listed</span></div>}
              </div>
              <div className="hotel-detail-overview">
                <span className="category-label"><Building2 size={15} />Hotels</span>
                {listing.stars && <p className="hotel-detail-rating">{listing.stars} stars listed by the source</p>}
                <div className="hotel-detail-location"><MapPin size={18} /><div><small>{listing.address ? 'Address' : listing.rateSnapshot?.area ? 'Area' : 'Location'}</small><strong>{listing.address ?? listing.location}</strong></div></div>
                <p className="hotel-detail-about">{listing.about}</p>
              </div>
            </div>

            {listing.rateSnapshot && <HotelRateSnapshotPanel snapshot={listing.rateSnapshot} />}
            {!listing.rateSnapshot && <>
              <div className="hotel-detail-facts hotel-detail-facts--price-only" aria-label="Hotel rate details">
                <div><small>Price per night</small><strong><LocalHotelPrice value={listing.nightlyPrice} /></strong></div>
              </div>
              <p className="hotel-detail-rate-note">Current room prices aren't listed here. Check the hotel's website for your dates.</p>
            </>}

            <div className="hotel-detail-source">
              <span>Listing source</span>
              {listing.sourceUrl
                ? <a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer">{listing.sourceName}<ArrowUpRight size={14} /></a>
                : <strong>{listing.sourceName}</strong>}
            </div>
            {listing.rateSnapshot && <div className="hotel-detail-source">
              <span>Rate source</span>
              <strong>
                {formatSnapshotPrice(listing.rateSnapshot.currentPrice, listing.rateSnapshot.currency)
                  ? 'Agoda price snapshot'
                  : listing.rateSnapshot.publicPriceEstimate
                    ? `${listing.rateSnapshot.publicPriceEstimate.sourceName} public estimate`
                    : listing.rateSnapshot.priceBenchmark
                      ? 'Indicative market benchmark, not a hotel rate'
                    : 'No reliable public rate found'}
              </strong>
            </div>}

            <div className="hotel-detail-actions">
              {bookingUrl && (
                <a className="button-primary" href={bookingUrl} data-testid={`link-hotel-booking-${listing.id}`}>
                  <span>Book my hotel</span>
                  <span>{listing.guideEntry?.officialSource ?? websiteHost(bookingUrl)}</span>
                  <ArrowUpRight size={16} />
                </a>
              )}
              <button type="button" className="button-secondary" onClick={findHotel} data-testid={`button-find-hotel-${listing.id}`}>
                <Navigation size={16} />Find my hotel
              </button>
              {handoffError && <p className="form-error" role="alert">Could not open this hotel on the dashboard map. Please try again.</p>}
            </div>
          </>
        )}
        <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
      </section>
    </AppShell>
  );
}
