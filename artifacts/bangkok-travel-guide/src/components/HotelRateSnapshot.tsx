import { MapPin, Star } from 'lucide-react';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import { cleanSnapshotRating, formatSnapshotPrice } from '../data/hotel-rate-snapshot';

export function HotelRateSnapshotPanel({ snapshot, compact = false }: { snapshot: HotelRateSnapshot; compact?: boolean }) {
  const price = formatSnapshotPrice(snapshot.currentPrice);
  const originalPrice = formatSnapshotPrice(snapshot.originalPrice);
  const rating = cleanSnapshotRating(snapshot.rating);
  const estimate = !price ? snapshot.publicPriceEstimate : undefined;
  const benchmark = !price && !estimate ? snapshot.priceBenchmark : undefined;
  const estimatedPrice = estimate
    ? `₹${new Intl.NumberFormat('en-IN').format(estimate.amountInr)}`
    : '';
  const sourcePrice = estimate
    ? `${estimate.sourceCurrency} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(estimate.sourceAmount)}`
    : '';

  return (
    <section className={`hotel-rate-snapshot${compact ? ' hotel-rate-snapshot--compact' : ''}`} aria-label={price ? 'Agoda rate snapshot' : 'Hotel rate information'}>
      <div className="hotel-rate-snapshot__grid">
        <div className="hotel-rate-snapshot__item">
          <small>Agoda guest rating</small>
          {rating ? <strong><Star size={15} fill="currentColor" />{rating}</strong> : <strong>Not shown</strong>}
          {snapshot.reviewCount && <span>{snapshot.reviewCount} reviews</span>}
        </div>
        {price && (
          <div className="hotel-rate-snapshot__item">
            <small>Price shown · {snapshot.guests} guests</small>
            <strong>
              {price}
              {originalPrice && originalPrice !== price && <del>{originalPrice}</del>}
            </strong>
            <span>per night</span>
            {snapshot.discount && <span className="hotel-rate-snapshot__discount">Discount shown: {snapshot.discount}</span>}
          </div>
        )}
        {estimate && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Estimated nightly price · public listing</small>
            <strong>{estimatedPrice}</strong>
            <span>Estimate only · not a live or date-specific quote</span>
            <details>
              <summary>Rate source and date</summary>
              <p>{estimate.sourceName} listed {sourcePrice} per night. {estimate.basis}</p>
              {estimate.fxRateToInr && estimate.fxRateDate && (
                <p>Converted using 1 {estimate.sourceCurrency} = ₹{estimate.fxRateToInr.toLocaleString('en-IN')} on {estimate.fxRateDate}.</p>
              )}
              <a href={estimate.sourceUrl} target="_blank" rel="noreferrer">Open rate source</a>
              {estimate.fxRateSourceUrl && <a href={estimate.fxRateSourceUrl} target="_blank" rel="noreferrer">Exchange-rate source</a>}
            </details>
          </div>
        )}
        {benchmark && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Indicative market benchmark · not hotel rate</small>
            <strong>Approx. ₹{new Intl.NumberFormat('en-IN').format(benchmark.amountInr)}</strong>
            <span>Area/market comparison only · not a live or property-specific quote</span>
            <details>
              <summary>Benchmark basis and date</summary>
              <p>{benchmark.basis}</p>
              <p>{benchmark.sourceName}; snapshot date: {benchmark.capturedAt}.</p>
            </details>
          </div>
        )}
        {!price && !estimate && !benchmark && (
          <div className="hotel-rate-snapshot__item">
            <small>Price per night</small>
            <strong>Not listed</strong>
            <span>No reliable public rate was found.</span>
          </div>
        )}
      </div>
      {snapshot.transit && <div className="hotel-rate-snapshot__transit"><MapPin size={14} /><span>Nearby transit in Agoda: {snapshot.transit}</span></div>}
    </section>
  );
}
