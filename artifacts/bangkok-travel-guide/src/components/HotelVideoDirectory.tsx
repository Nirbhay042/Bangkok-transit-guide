import { useMemo, useState } from 'react';
import { Bookmark, MapPinned } from 'lucide-react';
import { Link } from 'wouter';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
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

function parsePrice(value: string) {
  const normalized = value.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  return normalized ? Number(normalized[0]) : null;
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
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const minimumValue = minimum.trim() ? Number(minimum) : null;
  const maximumValue = maximum.trim() ? Number(maximum) : null;
  const budgetActive = minimum.trim() !== '' || maximum.trim() !== '';

  const visibleHotels = useMemo(() => hotels.filter((hotel) => {
    const price = parsePrice(hotel.finalPrice);
    if (price === null) return !budgetActive;
    if (minimumValue !== null && price < minimumValue) return false;
    if (maximumValue !== null && price > maximumValue) return false;
    return true;
  }), [hotels, budgetActive, minimumValue, maximumValue]);

  const resetBudget = () => {
    setMinimum('');
    setMaximum('');
  };

  return (
    <section className="hotel-video-directory" aria-label={text('Hotels shown in your video')} data-testid="hotel-video-directory">
      <div className="hotel-video-directory__main">
        <header className="hotel-video-directory__intro">
          <p>{text('VIDEO LIST · PRICE SNAPSHOT')}</p>
          <h2>{text('Hotels shown in your video')}</h2>
          <span>{text('Prices, offers and availability are shown as they appeared in the recording.')}</span>
        </header>

        <div className="hotel-video-results">
          <aside className="hotel-video-budget" aria-label={text('Nightly budget filter')}>
            <div className="hotel-video-budget__eyebrow">{text('PLAN YOUR STAY')}</div>
            <h3>{text('Nightly budget')}</h3>
            <p>{text('Filter video-listed hotels by their shown nightly price.')}</p>
            <div className="hotel-video-budget__fields">
              <label>
                <span>{text('From')}</span>
                <span className="hotel-video-budget__input-wrap">
                  <span aria-hidden="true">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder={text('Any')}
                    value={minimum}
                    onChange={(event) => setMinimum(event.currentTarget.value)}
                    aria-label={text('Minimum nightly budget in Indian rupees')}
                    data-testid="input-hotel-video-budget-min"
                  />
                </span>
              </label>
              <label>
                <span>{text('To')}</span>
                <span className="hotel-video-budget__input-wrap">
                  <span aria-hidden="true">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder={text('Any')}
                    value={maximum}
                    onChange={(event) => setMaximum(event.currentTarget.value)}
                    aria-label={text('Maximum nightly budget in Indian rupees')}
                    data-testid="input-hotel-video-budget-max"
                  />
                </span>
              </label>
            </div>
            <p className="hotel-video-budget__currency">{text('Budgets are in Indian rupees (INR).')}</p>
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
                      <span>{text('PROPERTY PHOTO')}</span>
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
                      {hotel.location.trim() && <p data-testid={`text-hotel-video-location-${hotel.id}`}><span>{text('AREA')}</span>{hotel.location}</p>}
                      {hotel.transit.trim() && <p data-testid={`text-hotel-video-transit-${hotel.id}`}><span>{text('TRANSIT')}</span>{hotel.transit}</p>}
                      {hotel.nearby.map((place, placeIndex) => <p key={`${hotel.id}-nearby-${placeIndex}`} data-testid={`text-hotel-video-nearby-${hotel.id}-${placeIndex}`}><span>{text('NEARBY')}</span>{place}</p>)}
                    </div>
                  )}

                  {(hotel.finalPrice.trim() || hotel.originalPrice.trim() || hotel.tripSavings.trim() || hotel.couponApplied.trim()) && (
                    <div className="hotel-video-card__price-panel" data-testid={`panel-hotel-video-price-${hotel.id}`}>
                      {hotel.finalPrice.trim() && (
                        <p className="hotel-video-card__final-price">
                          <span>{text('SHOWN NIGHTLY PRICE')}</span>
                          <strong data-testid={`text-hotel-video-price-${hotel.id}`}>{hotel.finalPrice}</strong>
                        </p>
                      )}
                      <div className="hotel-video-card__price-details">
                        {hotel.originalPrice.trim() && <p><span>{text('Was')}</span><s data-testid={`text-hotel-video-original-price-${hotel.id}`}>{hotel.originalPrice}</s></p>}
                        {hotel.tripSavings.trim() && <p className="hotel-video-card__savings" data-testid={`text-hotel-video-savings-${hotel.id}`}>{hotel.tripSavings}</p>}
                        {hotel.couponApplied.trim() && <p className="hotel-video-card__coupon" data-testid={`text-hotel-video-coupon-${hotel.id}`}><span>{text('Coupon shown')}</span>{hotel.couponApplied}</p>}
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
                        <p data-testid={`text-hotel-video-activity-${hotel.id}`}><span>{text('BOOKING ACTIVITY · SHOWN IN RECORDING')}</span>{hotel.bookingActivity}</p>
                      )}
                      {hotel.soldOutText.trim() && (
                        <p className="hotel-video-card__availability" data-testid={`text-hotel-video-availability-${hotel.id}`}><span>{text('AVAILABILITY · SHOWN IN RECORDING')}</span>{text(hotel.soldOutText)}</p>
                      )}
                    </div>
                  )}

                  {hotel.directoryId && (
                    <div className="hotel-video-card__actions">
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
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="hotel-video-empty" role="status" data-testid="empty-hotel-video-results">
            <span className="hotel-video-empty__mark" aria-hidden="true">—</span>
            <h3>{hotels.length ? text('No hotels in this budget') : text('No video hotels match this search')}</h3>
            <p>{hotels.length ? text('Adjust or reset your nightly range to see more recorded prices.') : text('Try another hotel name or area.')}</p>
            {hotels.length > 0 && budgetActive && (
              <button type="button" onClick={resetBudget} data-testid="button-reset-hotel-video-budget-empty">{text('Reset budget')}</button>
            )}
          </div>
        )}

        <p className="hotel-video-rate-note" data-testid="text-hotel-video-rate-basis">
          {text('Prices are a video snapshot; stay dates are not shown. Per night, before taxes and fees. Verify with the provider.')}
        </p>
          </div>
        </div>
      </div>
    </section>
  );
}
