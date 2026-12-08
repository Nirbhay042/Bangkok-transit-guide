import { useMemo, useState } from 'react';

export type HotelVideoListing = {
  id: string;
  name: string;
  imageUrl: string;
  starClass: string;
  location: string;
  transit: string;
  finalPrice: string;
  originalPrice: string;
  discountPercent: string;
  tripSavings: string;
  perks: string[];
  promoLabels: string[];
  soldOutText: string;
  bookingActivity: string;
};

type Props = {
  hotels: HotelVideoListing[];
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

export default function HotelVideoDirectory({ hotels }: Props) {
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
    <section className="hotel-video-directory" aria-label="Hotels featured in Bangkok travel videos" data-testid="hotel-video-directory">
      <aside className="hotel-video-budget" aria-label="Budget filter">
        <div className="hotel-video-budget__eyebrow">PLAN YOUR STAY</div>
        <h2>Nightly budget</h2>
        <p>Filter the video-sourced stays by their shown price.</p>
        <div className="hotel-video-budget__fields">
          <label>
            <span>From</span>
            <span className="hotel-video-budget__input-wrap">
              <span aria-hidden="true">₹</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="Any"
                value={minimum}
                onChange={(event) => setMinimum(event.currentTarget.value)}
                aria-label="Minimum nightly budget in Indian rupees"
                data-testid="input-hotel-video-budget-min"
              />
            </span>
          </label>
          <label>
            <span>To</span>
            <span className="hotel-video-budget__input-wrap">
              <span aria-hidden="true">₹</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="Any"
                value={maximum}
                onChange={(event) => setMaximum(event.currentTarget.value)}
                aria-label="Maximum nightly budget in Indian rupees"
                data-testid="input-hotel-video-budget-max"
              />
            </span>
          </label>
        </div>
        <p className="hotel-video-budget__currency">All budgets in Indian rupees (INR).</p>
      </aside>

      <div className="hotel-video-results">
        <div className="hotel-video-results__header">
          <p className="hotel-video-results__count" role="status" aria-live="polite" data-testid="text-hotel-video-result-count">
            <strong>{visibleHotels.length}</strong> {visibleHotels.length === 1 ? 'stay' : 'stays'} shown
          </p>
          {budgetActive && (
            <button type="button" className="hotel-video-results__reset" onClick={resetBudget} data-testid="button-reset-hotel-video-budget">
              Reset budget
            </button>
          )}
        </div>

        {visibleHotels.length > 0 ? (
          <div className="hotel-video-cards" data-testid="list-hotel-video-results">
            {visibleHotels.map((hotel, index) => (
              <article className="hotel-video-card" key={hotel.id} data-testid={`card-hotel-video-${hotel.id}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                <div className="hotel-video-card__photo">
                  {isLocalImageUrl(hotel.imageUrl) ? (
                    <img
                      src={hotel.imageUrl}
                      alt={`${hotel.name} property photo`}
                      loading={index < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      data-testid={`img-hotel-video-${hotel.id}`}
                      onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
                    />
                  ) : (
                    <div className="hotel-video-card__photo-fallback" role="img" aria-label={`Photo unavailable for ${hotel.name}`} data-testid={`img-hotel-video-${hotel.id}`}>
                      <span>PROPERTY PHOTO</span>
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
                      {hotel.location.trim() && <p data-testid={`text-hotel-video-location-${hotel.id}`}><span>AREA</span>{hotel.location}</p>}
                      {hotel.transit.trim() && <p data-testid={`text-hotel-video-transit-${hotel.id}`}><span>TRANSIT</span>{hotel.transit}</p>}
                    </div>
                  )}

                  {(hotel.finalPrice.trim() || hotel.originalPrice.trim() || hotel.tripSavings.trim()) && (
                    <div className="hotel-video-card__price-panel" data-testid={`panel-hotel-video-price-${hotel.id}`}>
                      {hotel.finalPrice.trim() && (
                        <p className="hotel-video-card__final-price">
                          <span>SHOWN NIGHTLY PRICE</span>
                          <strong data-testid={`text-hotel-video-price-${hotel.id}`}>{hotel.finalPrice}</strong>
                        </p>
                      )}
                      <div className="hotel-video-card__price-details">
                        {hotel.originalPrice.trim() && <p><span>Was</span><s data-testid={`text-hotel-video-original-price-${hotel.id}`}>{hotel.originalPrice}</s></p>}
                        {hotel.tripSavings.trim() && <p className="hotel-video-card__savings" data-testid={`text-hotel-video-savings-${hotel.id}`}>{hotel.tripSavings}</p>}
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
                        <p data-testid={`text-hotel-video-activity-${hotel.id}`}><span>BOOKING ACTIVITY · SHOWN IN RECORDING</span>{hotel.bookingActivity}</p>
                      )}
                      {hotel.soldOutText.trim() && (
                        <p className="hotel-video-card__availability" data-testid={`text-hotel-video-availability-${hotel.id}`}><span>AVAILABILITY · SHOWN IN RECORDING</span>{hotel.soldOutText}</p>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="hotel-video-empty" role="status" data-testid="empty-hotel-video-results">
            <span className="hotel-video-empty__mark" aria-hidden="true">—</span>
            <h3>{hotels.length ? 'No stays in this budget' : 'No video-sourced stays yet'}</h3>
            <p>{hotels.length ? 'Adjust or reset your nightly range to see more recorded prices.' : 'Hotel listings will appear here when video details are available.'}</p>
            {hotels.length > 0 && budgetActive && (
              <button type="button" onClick={resetBudget} data-testid="button-reset-hotel-video-budget-empty">Reset budget</button>
            )}
          </div>
        )}

        <p className="hotel-video-rate-note" data-testid="text-hotel-video-rate-basis">
          Prices are a video snapshot; stay dates are not shown. Per night, before taxes and fees. Verify with the provider.
        </p>
      </div>
    </section>
  );
}
