import { ArrowUpRight, Bookmark, Building2, MapPin, Navigation } from 'lucide-react';
import { Link } from 'wouter';
import type { HotelDirectoryListing } from '../data/hotel-directory';
import { HotelRateSnapshotPanel } from './HotelRateSnapshot';

type Props = {
  listing: HotelDirectoryListing;
  index: number;
  saved: boolean;
  onToggleSaved: () => void;
  onFindHotel: (listing: HotelDirectoryListing) => void;
};

export function HotelListingCard({ listing, index, saved, onToggleSaved, onFindHotel }: Props) {
  return (
    <article className="guide-card hotel-directory-card hotel-directory-card--osm" style={{ animationDelay: `${(index % 6) * 45}ms` }} data-testid={`card-hotel-${listing.id}`}>
      <div className="hotel-directory-card__content">
        <div className="card-top">
          <span className="category-label"><Building2 size={13} />Hotels</span>
          {listing.propertyType && <span className="price-tag">{listing.propertyType}</span>}
        </div>
        <button className={`save-place-button ${saved ? 'saved' : ''}`} onClick={onToggleSaved} aria-label={saved ? `Remove ${listing.name} from saved places` : `Save ${listing.name}`} data-testid={`button-save-${listing.id}`}>
          <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}
        </button>
        <h3><Link href={`/guide/hotels/${encodeURIComponent(listing.id)}`} aria-label={`View hotel details: ${listing.name}`} data-testid={`link-hotel-details-${listing.id}`}>{listing.name}</Link></h3>
        <div className="card-location hotel-directory-card__location"><MapPin size={14} /><span><small>{listing.address ? 'Address' : listing.rateSnapshot?.area ? 'Area shown in video' : 'Location not shown in video'}</small><strong>{listing.address ?? listing.location}</strong></span></div>
        {listing.rateSnapshot && <HotelRateSnapshotPanel snapshot={listing.rateSnapshot} compact />}
        <div className={`hotel-directory-card__facts${listing.rateSnapshot ? ' hotel-directory-card__facts--beds-only' : ''}`}>
          {!listing.rateSnapshot && <span><small>Price per night</small><strong>{listing.nightlyPrice}</strong></span>}
          <span><small>Single bed</small><strong>{listing.singleBed}</strong></span>
          <span><small>Double bed</small><strong>{listing.doubleBed}</strong></span>
        </div>
        <span className="mini-label hotel-directory-card__about-label">ABOUT</span>
        <p className="card-detail">{listing.about}</p>
        {!listing.rateSnapshot && <p className="card-advice">Current room prices and bed options aren't listed here. Check the hotel's website for your dates.</p>}
        <p className="hotel-directory-card__source"><span>Listing source</span>{listing.sourceUrl ? <a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer">{listing.sourceName}<ArrowUpRight size={12} /></a> : <strong>{listing.sourceName}</strong>}</p>
        <div className="hotel-directory-card__actions">
          {listing.website && <a className="card-link" href={listing.website} target="_blank" rel="noopener noreferrer">Hotel website <ArrowUpRight size={13} /></a>}
          <Link className="hotel-detail-link" href={`/guide/hotels/${encodeURIComponent(listing.id)}`} data-testid={`link-hotel-details-button-${listing.id}`}>View hotel details <ArrowUpRight size={14} /></Link>
          <button type="button" className="button-primary hotel-directory-card__find" onClick={() => onFindHotel(listing)} disabled={!listing.position} data-testid={`button-find-hotel-${listing.id}`}>
            <Navigation size={14} />Find my hotel
          </button>
        </div>
      </div>
      <aside className="hotel-directory-card__media">
        {listing.imageUrl
          ? <img
              className={listing.imageCredit === 'Agoda video snapshot' ? 'hotel-snapshot-image' : undefined}
              src={listing.imageUrl}
              alt={listing.imageAlt ?? `Photo of ${listing.name}`}
              loading="lazy"
              decoding="async"
            />
          : <div className="hotel-directory-card__photo-placeholder"><Building2 size={34} /><span>Hotel photo not listed</span></div>}
        {listing.imageCredit && <small className="hotel-directory-card__credit">
          Photo: {listing.imageCredit}
          {listing.imageLicense && listing.imageLicenseUrl && <> · <a href={listing.imageLicenseUrl} target="_blank" rel="noopener noreferrer">{listing.imageLicense}</a></>}
          {listing.imageSource && <> · <a href={listing.imageSource} target="_blank" rel="noopener noreferrer">Source</a></>}
        </small>}
      </aside>
    </article>
  );
}
