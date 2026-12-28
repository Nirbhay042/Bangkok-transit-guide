import { useEffect, useState } from 'react';
import { ArrowUpRight, Bookmark, Building2, MapPin, Navigation } from 'lucide-react';
import { Link } from 'wouter';
import type { ReactNode } from 'react';
import type { HotelDirectoryListing } from '../data/hotel-directory';
import { buildAgodaHotelDetailsUrl } from '../lib/agoda-hotel-links';
import { HotelRateSnapshotPanel } from './HotelRateSnapshot';
import { LocalHotelPrice } from './LocalHotelPrice';
import { PremiumLockOverlay } from './PremiumUnlock';

type Props = {
  listing: HotelDirectoryListing;
  index: number;
  saved: boolean;
  onToggleSaved: () => void;
  onFindHotel: (listing: HotelDirectoryListing) => void;
  distanceLabel?: string;
  adminControls?: ReactNode;
  locked?: boolean;
};

function isSourceOnlyDescription(value: string) {
  return /^(?:Agoda listing\.?|.+ listed on OpenStreetMap\.?)$/i.test(value.trim());
}

export function HotelListingCard({ listing, index, saved, onToggleSaved, onFindHotel, distanceLabel, adminControls, locked = false }: Props) {
  const [imageUnavailable, setImageUnavailable] = useState(false);
  useEffect(() => setImageUnavailable(false), [listing.imageUrl]);
  if (!listing.imageUrl?.trim() || imageUnavailable) return null;

  return (
    <article className={`guide-card hotel-directory-card hotel-directory-card--osm${adminControls ? ' hotel-card-admin-enabled' : ''}${locked ? ' hotel-directory-card--premium-locked' : ''}`} style={{ position: 'relative', animationDelay: `${(index % 6) * 45}ms` }} data-testid={`card-hotel-${listing.id}`}>
      {adminControls}
      <div className="hotel-directory-card__content">
        <div className="premium-lock-source" aria-hidden={locked || undefined} inert={locked || undefined}>
        <div className="card-top">
          <span className="category-label"><Building2 size={13} />Hotels</span>
          {listing.propertyType && <span className="price-tag">{listing.propertyType}</span>}
        </div>
        <button className={`save-place-button ${saved ? 'saved' : ''}`} onClick={onToggleSaved} aria-label={saved ? `Remove ${listing.name} from saved places` : `Save ${listing.name}`} data-testid={`button-save-${listing.id}`}>
          <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}
        </button>
        <h3><Link href={`/guide/hotels/${encodeURIComponent(listing.id)}`} aria-label={`View hotel details: ${listing.name}`} data-testid={`link-hotel-details-${listing.id}`}>{listing.name}</Link></h3>
        <div className="card-location hotel-directory-card__location"><MapPin size={14} /><span><small>{listing.address ? 'Address' : listing.rateSnapshot?.area ? 'Area' : 'Location'}</small><strong>{listing.address ?? listing.location}</strong></span></div>
        {distanceLabel && <p className="street-distance-label"><MapPin size={13} />{distanceLabel}</p>}
        {listing.rateSnapshot && <HotelRateSnapshotPanel snapshot={listing.rateSnapshot} compact />}
        {!listing.rateSnapshot && <div className="hotel-directory-card__facts hotel-directory-card__facts--price-only">
          <span><small>Price per night</small><strong><LocalHotelPrice value={listing.nightlyPrice} /></strong></span>
        </div>}
        {listing.about.trim() && !isSourceOnlyDescription(listing.about) && <>
          <span className="mini-label hotel-directory-card__about-label">About this stay</span>
          <p className="card-detail">{listing.about}</p>
        </>}
        {!listing.rateSnapshot && <p className="card-advice">No nightly rate is listed. Confirm dates, availability and charges before booking.</p>}
        <div className="hotel-directory-card__actions">
          <a
            className="button-primary hotel-directory-card__find hotel-booking-link"
            href={listing.bookingUrl?.trim() || buildAgodaHotelDetailsUrl(listing.name)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              if (!listing.bookingUrl?.trim()) {
                event.currentTarget.href = buildAgodaHotelDetailsUrl(listing.name, new Date());
              }
            }}
            data-testid={`link-book-agoda-${listing.id}`}
          >
            Book my hotel <ArrowUpRight size={14} />
          </a>
          {listing.website && <a className="card-link" href={listing.website} target="_blank" rel="noopener noreferrer">Hotel website <ArrowUpRight size={13} /></a>}
          <Link className="hotel-detail-link" href={`/guide/hotels/${encodeURIComponent(listing.id)}`} data-testid={`link-hotel-details-button-${listing.id}`}>View hotel details <ArrowUpRight size={14} /></Link>
          <button type="button" className="button-primary hotel-directory-card__find" onClick={() => onFindHotel(listing)} aria-label={`Open ${listing.name} in Google Maps`} data-testid={`button-find-hotel-${listing.id}`}>
            <Navigation size={14} />Open in Google Maps
          </button>
        </div>
        </div>
        {locked && <PremiumLockOverlay title={listing.name} feature="Hotels" />}
      </div>
      <aside className="hotel-directory-card__media">
        {listing.imageUrl && <img
          src={listing.imageUrl}
          alt={listing.imageAlt ?? `Photo of ${listing.name}`}
          loading={index < 2 ? 'eager' : 'lazy'}
          fetchPriority={index === 0 ? 'high' : 'auto'}
          decoding="async"
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth < 700 || image.naturalHeight < 450) setImageUnavailable(true);
          }}
          onError={() => setImageUnavailable(true)}
        />}
      </aside>
    </article>
  );
}
