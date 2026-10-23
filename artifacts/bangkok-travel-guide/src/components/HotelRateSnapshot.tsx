import { MapPin, Star } from 'lucide-react';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import { cleanSnapshotRating, formatSnapshotPrice } from '../data/hotel-rate-snapshot';

export function HotelRateSnapshotPanel({ snapshot, compact = false }: { snapshot: HotelRateSnapshot; compact?: boolean }) {
  const price = formatSnapshotPrice(snapshot.currentPrice);
  const originalPrice = formatSnapshotPrice(snapshot.originalPrice);
  const rating = cleanSnapshotRating(snapshot.rating);

  return (
    <section className={`hotel-rate-snapshot${compact ? ' hotel-rate-snapshot--compact' : ''}`} aria-label="Agoda rate snapshot">
      <div className="hotel-rate-snapshot__grid">
        <div className="hotel-rate-snapshot__item">
          <small>Agoda guest rating</small>
          {rating ? <strong><Star size={15} fill="currentColor" />{rating}</strong> : <strong>Not shown</strong>}
          {snapshot.reviewCount && <span>{snapshot.reviewCount} reviews</span>}
        </div>
        <div className="hotel-rate-snapshot__item">
          <small>Price shown · {snapshot.guests} guests</small>
          {price ? (
            <strong>
              {price}
              {originalPrice && originalPrice !== price && <del>{originalPrice}</del>}
            </strong>
          ) : <strong>Not readable</strong>}
          <span>per night</span>
          {snapshot.discount && <span className="hotel-rate-snapshot__discount">Discount shown: {snapshot.discount}</span>}
        </div>
      </div>
      {snapshot.transit && <div className="hotel-rate-snapshot__transit"><MapPin size={14} /><span>Nearby transit in Agoda: {snapshot.transit}</span></div>}
    </section>
  );
}
