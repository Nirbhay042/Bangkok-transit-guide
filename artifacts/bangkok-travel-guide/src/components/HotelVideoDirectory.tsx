import { useMemo, useState } from 'react';
import { ArrowUpRight, Bookmark, MapPinned } from 'lucide-react';
import { Link } from 'wouter';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { useLocalCurrency } from '../lib/currencyDisplay';
import { buildAgodaHotelDetailsUrl } from '../lib/agoda-hotel-links';
import { PremiumLockedCard, type LockedPremiumItem } from './PremiumUnlock';

export type HotelVideoListing = {
  id: string;
  directoryId?: string;
  name: string;
  imageUrl: string;
  starClass: string;
  areaName: string;
  location: string;
  transit: string;
  nearby: string[];
  finalPriceAmount: number | null;
  originalPriceAmount: number | null;
  tripSavingsAmount: number | null;
  couponAppliedAmount: number | null;
  finalPrice: string;
  originalPrice: string;
  discountPercent: string;
  tripSavings: string;
  couponApplied: string;
  perks: string[];
  promoLabels: string[];
  soldOutText: string;
  bookingActivity: string;
  locked?: boolean;
  saved?: boolean;
};

type Props = {
  hotels: HotelVideoListing[];
  onUnlock: (item: LockedPremiumItem) => void;
  onSaveHotel?: (directoryId: string) => void;
  onFindHotel?: (directoryId: string) => void;
};

function priceWithSuffix(
  value: string,
  amount: number | null,
  format: (amount: number | null | undefined, sourceCurrency: string) => string | null,
  unavailableText: string,
) {
  if (amount === null) return '';
  const formatted = format(amount, 'INR');
  if (!formatted) return unavailableText;
  const suffix = value.match(/^[^\d]*[\d,]+(?:\.\d+)?(.*)$/)?.[1]?.trim();
  return suffix ? `${formatted} ${suffix}` : formatted;
}

function isLocalImageUrl(value: string) {
  return (
    value.startsWith('/') && !value.startsWith('//')
    || value.startsWith('./')
    || value.startsWith('../')
    || (!value.includes(':') && !value.startsWith('//') && value.length > 0)
  );
}

export default function HotelVideoDirectory({ hotels, onUnlock, onSaveHotel, onFindHotel }: Props) {
  const { locale } = useLanguage();
  const text = (source: string) => getStaticTranslation(locale, source);
  const currency = useLocalCurrency();
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const minimumValue = minimum.trim() ? Number(minimum) : null;
  const maximumValue = maximum.trim() ? Number(maximum) : null;
  const budgetActive = minimum.trim() !== '' || maximum.trim() !== '';
  const localPrices = useMemo(() => new Map(
    hotels.map((hotel) => [
      hotel.id,
      hotel.finalPriceAmount === null ? null : currency.convert(hotel.finalPriceAmount, 'INR'),
    ]),
  ), [currency.convert, hotels]);
  const canFilterByLocalPrice = currency.convert(1, 'INR') !== null;

  const visibleHotels = useMemo(() => hotels.filter((hotel) => {
    const price = localPrices.get(hotel.id) ?? null;
    if (price === null) return !budgetActive;
    if (minimumValue !== null && price < minimumValue) return false;
    if (maximumValue !== null && price > maximumValue) return false;
    return true;
  }), [hotels, budgetActive, minimumValue, maximumValue, localPrices]);

  const resetBudget = () => {
    setMinimum('');
    setMaximum('');
  };

  return (
    <section className="hotel-video-directory" aria-label={text('Hotel listings')} data-testid="hotel-video-directory">
      <div className="hotel-video-directory__main">
        <div className="hotel-video-results">
          <aside className="hotel-video-budget" aria-label={text('Nightly budget filter')}>
            <div className="hotel-video-budget__eyebrow">{text('Price filter')}</div>
            <h3>{text('Nightly budget')} ({currency.currencyCode})</h3>
            <p>{text('Set a nightly price range for these listings.')}</p>
            <div className="hotel-video-budget__fields">
              <label>
                <span>{text('From')} ({currency.currencyCode})</span>
                <span className="hotel-video-budget__input-wrap">
                  <span aria-hidden="true">{currency.currencySymbol}</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder={text('Any')}
                    value={minimum}
                    disabled={!canFilterByLocalPrice}
                    onChange={(event) => setMinimum(event.currentTarget.value)}
                    aria-label={`${text('From')} ${currency.currencyCode} ${text('Nightly budget')}`}
                    data-testid="input-hotel-video-budget-min"
                  />
                </span>
              </label>
              <label>
                <span>{text('To')} ({currency.currencyCode})</span>
                <span className="hotel-video-budget__input-wrap">
                  <span aria-hidden="true">{currency.currencySymbol}</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder={text('Any')}
                    value={maximum}
                    disabled={!canFilterByLocalPrice}
                    onChange={(event) => setMaximum(event.currentTarget.value)}
                    aria-label={`${text('To')} ${currency.currencyCode} ${text('Nightly budget')}`}
                    data-testid="input-hotel-video-budget-max"
                  />
                </span>
              </label>
            </div>
          </aside>

          <div className="hotel-video-results__content">
        <div className="hotel-video-results__header">
          <p className="hotel-video-results__count" role="status" aria-live="polite" data-testid="text-hotel-video-result-count">
            <strong>{visibleHotels.length}</strong> {text(visibleHotels.length === 1 ? 'hotel shown' : 'hotels shown')}
          </p>
          {budgetActive && (
            <button type="button" className="hotel-video-results__reset" onClick={resetBudget} data-testid="button-reset-hotel-video-budget">
              {text('Reset budget')}
            </button>
          )}
        </div>

        {visibleHotels.length > 0 ? (
          <div className="hotel-video-cards" data-testid="list-hotel-video-results">
            {visibleHotels.map((hotel, index) => hotel.locked ? (
              <PremiumLockedCard
                key={hotel.id}
                title={hotel.name}
                subtitle={hotel.location}
                imageUrl={hotel.imageUrl}
                imageAlt={`${text('Property photo')}: ${hotel.name}`}
                feature="Hotels"
                onUnlock={onUnlock}
              />
            ) : (
              <article className="hotel-video-card" key={hotel.id} data-testid={`card-hotel-video-${hotel.id}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                <div className="hotel-video-card__photo">
                  {isLocalImageUrl(hotel.imageUrl) ? (
                    <img
                      src={hotel.imageUrl}
                      alt={`${text('Property photo')}: ${hotel.name}`}
                      loading={index < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      data-testid={`img-hotel-video-${hotel.id}`}
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                        event.currentTarget.parentElement?.classList.add('is-unavailable');
                      }}
                    />
                  ) : (
                    <div className="hotel-video-card__photo-fallback" role="img" aria-label={`Photo unavailable for ${hotel.name}`} data-testid={`img-hotel-video-${hotel.id}`}>
                      <span>{text('Photo unavailable')}</span>
                    </div>
                  )}
                  <span className="hotel-video-card__photo-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                </div>

                <div className="hotel-video-card__body">
                  <div className="hotel-video-card__heading">
                    <div>
                      {hotel.starClass.trim() && <p className="hotel-video-card__star-class" data-testid={`text-hotel-video-stars-${hotel.id}`}>{hotel.starClass}</p>}
                      <h3 data-testid={`text-hotel-video-name-${hotel.id}`}>{hotel.name}</h3>
                    </div>
                    {hotel.discountPercent.trim() && <span className="hotel-video-card__discount" data-testid={`text-hotel-video-discount-${hotel.id}`}>{hotel.discountPercent}</span>}
                  </div>

                  {(hotel.location.trim() || hotel.transit.trim()) && (
                    <div className="hotel-video-card__place">
                      {hotel.location.trim() && <p data-testid={`text-hotel-video-location-${hotel.id}`}><span>{text('Area')}</span>{hotel.location}</p>}
                      {hotel.transit.trim() && <p data-testid={`text-hotel-video-transit-${hotel.id}`}><span>{text('Transit')}</span>{hotel.transit}</p>}
                      {hotel.nearby.map((place, placeIndex) => <p key={`${hotel.id}-nearby-${placeIndex}`} data-testid={`text-hotel-video-nearby-${hotel.id}-${placeIndex}`}><span>{text('Nearby')}</span>{place}</p>)}
                    </div>
                  )}

                  {(hotel.finalPrice.trim() || hotel.originalPrice.trim() || hotel.tripSavings.trim() || hotel.couponApplied.trim()) && (
                    <div className="hotel-video-card__price-panel" data-testid={`panel-hotel-video-price-${hotel.id}`}>
                      {hotel.finalPrice.trim() && (
                        <p className="hotel-video-card__final-price">
                          <span>{text('Price shown per night')}</span>
                          <strong data-testid={`text-hotel-video-price-${hotel.id}`}>
                            {currency.format(hotel.finalPriceAmount, 'INR') ?? text('Price unavailable in local currency')}
                          </strong>
                        </p>
                      )}
                      <div className="hotel-video-card__price-details">
                        {hotel.originalPrice.trim() && <p><span>{text('Was')}</span><s data-testid={`text-hotel-video-original-price-${hotel.id}`}>{priceWithSuffix(hotel.originalPrice, hotel.originalPriceAmount, currency.format, text('Price unavailable in local currency'))}</s></p>}
                        {hotel.tripSavings.trim() && <p className="hotel-video-card__savings" data-testid={`text-hotel-video-savings-${hotel.id}`}>{priceWithSuffix(hotel.tripSavings, hotel.tripSavingsAmount, currency.format, text('Price unavailable in local currency'))}</p>}
                        {hotel.couponApplied.trim() && <p className="hotel-video-card__coupon" data-testid={`text-hotel-video-coupon-${hotel.id}`}><span>{text('Coupon shown')}</span>{priceWithSuffix(hotel.couponApplied, hotel.couponAppliedAmount, currency.format, text('Price unavailable in local currency'))}</p>}
                      </div>
                    </div>
                  )}

                  {hotel.perks.some((perk) => perk.trim()) && (
                    <ul className="hotel-video-card__perks" aria-label={`Included perks for ${hotel.name}`} data-testid={`list-hotel-video-perks-${hotel.id}`}>
                      {hotel.perks.filter((perk) => perk.trim()).map((perk, perkIndex) => (
                        <li key={`${hotel.id}-perk-${perkIndex}`} data-testid={`text-hotel-video-perk-${hotel.id}-${perkIndex}`}>{perk}</li>
                      ))}
                    </ul>
                  )}

                  {hotel.promoLabels.some((label) => label.trim()) && (
                    <div className="hotel-video-card__promos" aria-label={`Promotions shown for ${hotel.name}`} data-testid={`list-hotel-video-promos-${hotel.id}`}>
                      {hotel.promoLabels.filter((label) => label.trim()).map((label, labelIndex) => (
                        <span key={`${hotel.id}-promo-${labelIndex}`} data-testid={`text-hotel-video-promo-${hotel.id}-${labelIndex}`}>{label}</span>
                      ))}
                    </div>
                  )}

                  {(hotel.bookingActivity.trim() || hotel.soldOutText.trim()) && (
                    <div className="hotel-video-card__recording-notes">
                      {hotel.bookingActivity.trim() && (
                        <p data-testid={`text-hotel-video-activity-${hotel.id}`}><span>{text('Booking activity')}</span>{hotel.bookingActivity}</p>
                      )}
                      {hotel.soldOutText.trim() && (
                        <p className="hotel-video-card__availability" data-testid={`text-hotel-video-availability-${hotel.id}`}><span>{text('Availability')}</span>{text('Listed as sold out')}</p>
                      )}
                    </div>
                  )}

                  <div className="hotel-video-card__actions">
                    <a
                      className="hotel-video-card__action hotel-video-card__action--booking"
                      href={buildAgodaHotelDetailsUrl(hotel.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        event.currentTarget.href = buildAgodaHotelDetailsUrl(hotel.name, new Date());
                      }}
                      data-testid={`link-book-agoda-${hotel.id}`}
                    >
                      {text('Book my hotel')} <ArrowUpRight size={14} />
                    </a>
                    {hotel.directoryId && <>
                      {onSaveHotel && (
                        <button type="button" className="hotel-video-card__action" onClick={() => onSaveHotel(hotel.directoryId!)} aria-pressed={Boolean(hotel.saved)} data-testid={`button-hotel-video-save-${hotel.id}`}>
                          <Bookmark size={15} fill={hotel.saved ? 'currentColor' : 'none'} />
                          {text(hotel.saved ? 'Saved' : 'Save')}
                        </button>
                      )}
                      {onFindHotel && (
                        <button type="button" className="hotel-video-card__action" onClick={() => onFindHotel(hotel.directoryId!)} data-testid={`button-hotel-video-map-${hotel.id}`}>
                          <MapPinned size={15} />{text('Find on map')}
                        </button>
                      )}
                      <Link href={`/guide/hotels/${encodeURIComponent(hotel.directoryId)}`} className="hotel-video-card__action hotel-video-card__action--details" data-testid={`link-hotel-video-details-${hotel.id}`}>
                        {text('Details')}
                      </Link>
                    </>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="hotel-video-empty" role="status" data-testid="empty-hotel-video-results">
            <span className="hotel-video-empty__mark" aria-hidden="true">—</span>
            <h3>{hotels.length ? text('No hotels in this budget') : text('No hotels match this search')}</h3>
            <p>{hotels.length ? text('Adjust or reset your nightly range to see more prices.') : text('Try another hotel name or area.')}</p>
            {hotels.length > 0 && budgetActive && (
              <button type="button" onClick={resetBudget} data-testid="button-reset-hotel-video-budget-empty">{text('Reset budget')}</button>
            )}
          </div>
        )}

        <p className="hotel-video-rate-note" data-testid="text-hotel-video-rate-basis">
          {text('Prices are per night before taxes and fees. Converted amounts are estimates; prices, availability and booking activity can change. Check with the provider.')}
        </p>
          </div>
        </div>
      </div>
    </section>
  );
}
