import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Building2, MapPin, Navigation } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { AppShell } from '../components/AppShell';
import { buildHotelDirectory, type HotelDirectoryListing } from '../data/hotel-directory';
import { fetchBangkokHotels, getCachedBangkokHotels } from '../lib/overpass-hotels';
import { queueHotelDestination } from '../lib/hotel-map-handoff';
import { HotelRateSnapshotPanel } from '../components/HotelRateSnapshot';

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
  const [listings, setListings] = useState<HotelDirectoryListing[]>(() => {
    const cached = getCachedBangkokHotels();
    return buildHotelDirectory(cached?.places ?? []);
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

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
  const intro = listing?.location ?? 'Search hotels by name, area or address';
  const bookingUrl = listing?.website ? websiteHref(listing.website) : undefined;

  function findHotel() {
    if (!listing?.position) return;
    const saved = queueHotelDestination({
      id: listing.id,
      name: listing.name,
      address: listing.address ?? listing.location,
      position: listing.position,
      ...(listing.imageUrl ? { imageUrl: listing.imageUrl } : {}),
      ...(listing.imageCredit ? { imageCredit: listing.imageCredit } : {}),
      ...(listing.imageSource ? { imageSource: listing.imageSource } : {}),
      ...(listing.imageLicense ? { imageLicense: listing.imageLicense } : {}),
      ...(listing.imageLicenseUrl ? { imageLicenseUrl: listing.imageLicenseUrl } : {}),
      description: listing.about,
    });
    if (saved) navigate('/dashboard');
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
        ) : (
          <>
            <div className="hotel-detail-layout">
              <div className="hotel-detail-photo">
                {listing.imageUrl
                  ? <img
                      className={listing.imageCredit === 'Agoda video snapshot' ? 'hotel-snapshot-image' : undefined}
                      src={listing.imageUrl}
                      alt={listing.imageAlt ?? `Photo of ${listing.name}`}
                      decoding="async"
                    />
                  : <div className="hotel-directory-card__photo-placeholder"><Building2 size={42} /><span>Hotel photo not listed</span></div>}
                {listing.imageCredit && <small>
                  Photo: {listing.imageCredit}
                  {listing.imageLicense && listing.imageLicenseUrl && <> · <a href={listing.imageLicenseUrl} target="_blank" rel="noopener noreferrer">{listing.imageLicense}</a></>}
                  {listing.imageSource && <> · <a href={listing.imageSource} target="_blank" rel="noopener noreferrer">Source</a></>}
                </small>}
              </div>
              <div className="hotel-detail-overview">
                <span className="category-label"><Building2 size={15} />Hotels</span>
                {listing.stars && <p className="hotel-detail-rating">{listing.stars} stars listed by the source</p>}
                <div className="hotel-detail-location"><MapPin size={18} /><div><small>{listing.address ? 'Address' : listing.rateSnapshot?.area ? 'Area shown in video' : 'Location not shown in video'}</small><strong>{listing.address ?? listing.location}</strong></div></div>
                <div className="hotel-detail-location"><MapPin size={18} /><div><small>Address</small><strong>{listing.address ?? 'Not listed'}</strong></div></div>
                <p className="hotel-detail-about">{listing.about}</p>
              </div>
            </div>

            {listing.rateSnapshot && <HotelRateSnapshotPanel snapshot={listing.rateSnapshot} />}
            <div className="hotel-detail-facts" aria-label="Hotel rates and room details">
              {!listing.rateSnapshot && <div><small>Price per night</small><strong>{listing.nightlyPrice}</strong></div>}
              <div><small>Single bed</small><strong>{listing.singleBed}</strong></div>
              <div><small>Double bed</small><strong>{listing.doubleBed}</strong></div>
            </div>
            {!listing.rateSnapshot && <p className="hotel-detail-rate-note">Current room prices and bed options aren't listed here. Check the hotel's website for your dates.</p>}

            <div className="hotel-detail-source">
              <span>Listing source</span>
              {listing.sourceUrl
                ? <a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer">{listing.sourceName}<ArrowUpRight size={14} /></a>
                : <strong>{listing.sourceName}</strong>}
            </div>
            {listing.rateSnapshot && <div className="hotel-detail-source"><span>Rate source</span><strong>Agoda video snapshot · {listing.rateSnapshot.capturedAt}</strong></div>}

            <div className="hotel-detail-actions">
              {bookingUrl && (
                <a className="button-primary" href={bookingUrl} data-testid={`link-hotel-booking-${listing.id}`}>
                  <span>Book my hotel</span>
                  <span>{listing.guideEntry?.officialSource ?? websiteHost(bookingUrl)}</span>
                  <ArrowUpRight size={16} />
                </a>
              )}
              <button type="button" className="button-secondary" onClick={findHotel} disabled={!listing.position} data-testid={`button-find-hotel-${listing.id}`}>
                <Navigation size={16} />Find my hotel
              </button>
            </div>
          </>
        )}
      </section>
    </AppShell>
  );
}
