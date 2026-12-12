import { MapPin, Star } from 'lucide-react';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import {
  cleanSnapshotRating,
  parseHotelPrice,
} from '../data/hotel-rate-snapshot';
import { useLocalCurrency } from '../lib/currencyDisplay';

export function HotelRateSnapshotPanel({ snapshot, compact = false }: { snapshot: HotelRateSnapshot; compact?: boolean }) {
  const currency = snapshot.currency || 'INR';
  const originalAmount = parseHotelPrice(snapshot.currentPrice);
  const localCurrency = useLocalCurrency();
  const price = originalAmount === null ? null : localCurrency.format(originalAmount, currency);
  const originalAmountValue = parseHotelPrice(snapshot.originalPrice);
  const originalPrice = originalAmountValue === null
    ? null
    : localCurrency.format(originalAmountValue, currency);
  const rating = cleanSnapshotRating(snapshot.rating);
  const estimate = !price ? snapshot.publicPriceEstimate : undefined;
  const benchmark = !price && !estimate ? snapshot.priceBenchmark : undefined;
  const estimatedPrice = estimate
    ? localCurrency.format(estimate.sourceAmount, estimate.sourceCurrency)
    : null;
  const benchmarkPrice = benchmark ? localCurrency.format(benchmark.amountInr, 'INR') : null;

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
              {!compact && originalPrice && originalPrice !== price && <del>{originalPrice}</del>}
            </strong>
            <span>per night{compact ? '' : ` · local estimate in ${localCurrency.currencyCode}`}</span>
            {!compact && snapshot.discount && <span className="hotel-rate-snapshot__discount">Discount shown: {snapshot.discount}</span>}
            {!compact && originalAmount !== null && (
              <details className="hotel-rate-snapshot__fx-disclosure">
                <summary>Price and conversion notes</summary>
                <p>Price source captured {snapshot.capturedAt}. The displayed local-currency value is an approximate conversion.</p>
                {localCurrency.usdRateDate && <p>Reference exchange rates dated {localCurrency.usdRateDate}.</p>}
              </details>
            )}
          </div>
        )}
        {estimate && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Estimated nightly price</small>
            <strong>{estimatedPrice ?? 'Price unavailable in local currency'}</strong>
            <span>Estimate only · not a live or date-specific quote</span>
            {!compact && <details>
              <summary>Rate source and date</summary>
              <p>{estimate.sourceName} rate checked {estimate.checkedAt}. {estimate.basis}</p>
              {localCurrency.usdRateDate && <p>Approximate conversion uses reference rates dated {localCurrency.usdRateDate}.</p>}
              <a href={estimate.sourceUrl} target="_blank" rel="noreferrer">Open rate source</a>
            </details>}
          </div>
        )}
        {benchmark && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Indicative market benchmark · not hotel rate</small>
            <strong>{benchmarkPrice ?? 'Price unavailable in local currency'}</strong>
            <span>Area/market comparison only · not a live or property-specific quote</span>
            {!compact && <details>
              <summary>Benchmark basis and date</summary>
              <p>{benchmark.basis}</p>
              <p>{benchmark.sourceName}; benchmark date: {benchmark.capturedAt}.</p>
              {localCurrency.usdRateDate && <p>Approximate conversion uses reference rates dated {localCurrency.usdRateDate}.</p>}
            </details>}
          </div>
        )}
        {!price && !estimate && !benchmark && (
          <div className="hotel-rate-snapshot__item">
            <small>Price per night</small>
            <strong>{originalAmount !== null ? 'Price unavailable in local currency' : 'Not listed'}</strong>
            <span>{originalAmount !== null ? 'A current conversion rate is not available.' : 'No reliable public rate was found.'}</span>
          </div>
        )}
      </div>
      {snapshot.transit && <div className="hotel-rate-snapshot__transit"><MapPin size={14} /><span>Nearby transit in Agoda: {snapshot.transit}</span></div>}
    </section>
  );
}
