import { MapPin, Star } from 'lucide-react';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import {
  cleanSnapshotRating,
  formatHotelPriceInThb,
  formatHotelSourceAmount,
  formatSnapshotPrice,
  getHotelPriceFxRateToThb,
  HOTEL_PRICE_FX,
  hotelPriceFxUrl,
  parseHotelPrice,
} from '../data/hotel-rate-snapshot';

export function HotelRateSnapshotPanel({ snapshot, compact = false }: { snapshot: HotelRateSnapshot; compact?: boolean }) {
  const currency = snapshot.currency || 'INR';
  const originalAmount = parseHotelPrice(snapshot.currentPrice);
  const price = formatSnapshotPrice(snapshot.currentPrice, currency);
  const originalPrice = formatSnapshotPrice(snapshot.originalPrice, currency);
  const rating = cleanSnapshotRating(snapshot.rating);
  const estimate = !price ? snapshot.publicPriceEstimate : undefined;
  const benchmark = !price && !estimate ? snapshot.priceBenchmark : undefined;
  const estimatedPrice = estimate
    ? formatHotelPriceInThb(estimate.sourceAmount, estimate.sourceCurrency)
    : '';
  const estimateFxRate = estimate ? getHotelPriceFxRateToThb(estimate.sourceCurrency) : null;
  const benchmarkPrice = benchmark ? formatHotelPriceInThb(benchmark.amountInr, 'INR') : '';
  const benchmarkFxRate = benchmark ? getHotelPriceFxRateToThb('INR') : null;
  const snapshotFxRate = getHotelPriceFxRateToThb(currency);
  const sourcePrice = estimate
    ? formatHotelSourceAmount(estimate.sourceAmount, estimate.sourceCurrency)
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
              {!compact && originalPrice && originalPrice !== price && <del>{originalPrice}</del>}
            </strong>
            <span>per night{compact ? '' : ' · converted to THB'}</span>
            {!compact && snapshot.discount && <span className="hotel-rate-snapshot__discount">Discount shown: {snapshot.discount}</span>}
            {!compact && originalAmount !== null && snapshotFxRate !== null && (
              <details className="hotel-rate-snapshot__fx-disclosure">
                <summary>Original amount &amp; conversion</summary>
                <p>Original listing: {formatHotelSourceAmount(originalAmount, currency)} per night, captured {snapshot.capturedAt}.</p>
                <p>Converted at 1 {currency} = ฿{snapshotFxRate.toLocaleString('en-US', { maximumFractionDigits: 6 })}; {HOTEL_PRICE_FX.sourceName} rate checked {HOTEL_PRICE_FX.checkedAt}.</p>
                <a href={hotelPriceFxUrl(currency)} target="_blank" rel="noreferrer">View exchange rate</a>
              </details>
            )}
          </div>
        )}
        {estimate && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Estimated nightly price</small>
            <strong>{estimatedPrice}</strong>
            <span>Estimate only · not a live or date-specific quote</span>
            {!compact && <details>
              <summary>Rate source and date</summary>
              <p>{estimate.sourceName} listed {sourcePrice} per night; checked {estimate.checkedAt}. {estimate.basis}</p>
              {estimateFxRate !== null && <p>Displayed in THB using 1 {estimate.sourceCurrency} = ฿{estimateFxRate.toLocaleString('en-US', { maximumFractionDigits: 6 })}; {HOTEL_PRICE_FX.sourceName} rate checked {HOTEL_PRICE_FX.checkedAt}.</p>}
              <a href={estimate.sourceUrl} target="_blank" rel="noreferrer">Open rate source</a>
              {estimateFxRate !== null && <a href={hotelPriceFxUrl(estimate.sourceCurrency)} target="_blank" rel="noreferrer">Exchange-rate source</a>}
            </details>}
          </div>
        )}
        {benchmark && (
          <div className="hotel-rate-snapshot__item hotel-rate-snapshot__estimate">
            <small>Indicative market benchmark · not hotel rate</small>
            <strong>Approx. {benchmarkPrice}</strong>
            <span>Area/market comparison only · not a live or property-specific quote</span>
            {!compact && <details>
              <summary>Benchmark basis and date</summary>
              <p>{benchmark.basis}</p>
              <p>{benchmark.sourceName}; snapshot date: {benchmark.capturedAt}. Source benchmark: {formatHotelSourceAmount(benchmark.amountInr, 'INR')}.</p>
              {benchmarkFxRate !== null && <p>Displayed in THB using 1 INR = ฿{benchmarkFxRate.toLocaleString('en-US', { maximumFractionDigits: 6 })}; {HOTEL_PRICE_FX.sourceName} rate checked {HOTEL_PRICE_FX.checkedAt}.</p>}
              {benchmarkFxRate !== null && <a href={hotelPriceFxUrl('INR')} target="_blank" rel="noreferrer">Exchange-rate source</a>}
            </details>}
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
