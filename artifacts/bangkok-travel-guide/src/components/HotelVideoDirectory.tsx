import { useEffect, useState } from 'react';
import { ArrowUpRight, Bookmark, MapPinned, X } from 'lucide-react';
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
  onSaveHotel: (placeId: string) => void;
  onFindHotel: (hotel: HotelVideoListing) => void;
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
  const [unavailableImageIds, setUnavailableImageIds] = useState<Set<string>>(() => new Set());
  const [detailsHotel, setDetailsHotel] = useState<HotelVideoListing | null>(null);
  const visibleHotels = hotels.filter((hotel) =>
    isLocalImageUrl(hotel.imageUrl) && !unavailableImageIds.has(hotel.id),
  );
  useEffect(() => {
    if (!detailsHotel) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailsHotel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailsHotel]);

  return (
    <section className="hotel-video-directory" aria-label={text('Hotel listings')} data-testid="hotel-video-directory">
      <div className="hotel-video-directory__main">
        <div className="hotel-video-results">
          <div className="hotel-video-results__header">
            <p className="hotel-video-results__count" role="status" aria-live="polite" data-testid="text-hotel-video-result-count">
              <strong>{visibleHotels.length}</strong> {text(visibleHotels.length === 1 ? 'hotel shown' : 'hotels shown')}
            </p>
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
                hideWhenImageUnavailable
                imageLoading={index < 2 ? 'eager' : 'lazy'}
                onImageUnavailable={() => {
                  setUnavailableImageIds((current) => new Set(current).add(hotel.id));
                }}
              />
            ) : (
              <article className="hotel-video-card" key={hotel.id} data-testid={`card-hotel-video-${hotel.id}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                <div className="hotel-video-card__photo">
                  {isLocalImageUrl(hotel.imageUrl) ? (
                    <>
                      <img
                        className="hotel-video-card__photo-blur"
                        src={hotel.imageUrl}
                        alt=""
                        aria-hidden="true"
                        loading={index < 2 ? 'eager' : 'lazy'}
                        decoding="async"
                      />
                      <img
                        className="hotel-video-card__photo-image"
                        src={hotel.imageUrl}
                        alt={`${text('Property photo')}: ${hotel.name}`}
                        loading={index < 2 ? 'eager' : 'lazy'}
                        decoding="async"
                        data-testid={`img-hotel-video-${hotel.id}`}
                        onError={() => {
                          setUnavailableImageIds((current) => {
                            const next = new Set(current);
                            next.add(hotel.id);
                            return next;
                          });
                        }}
                      />
                    </>
                  ) : (
                    <div className="hotel-video-card__photo-fallback" role="img" aria-label={`Photo unavailable for ${hotel.name}`} data-testid={`img-hotel-video-${hotel.id}`}>
                      <span>{text('Photo unavailable')}</span>
                    </div>
                  )}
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
                    <button
                      type="button"
                      className="hotel-video-card__action"
                      onClick={() => onSaveHotel(hotel.directoryId ?? hotel.id)}
                      aria-pressed={Boolean(hotel.saved)}
                      data-testid={`button-hotel-video-save-${hotel.id}`}
                    >
                      <Bookmark size={15} fill={hotel.saved ? 'currentColor' : 'none'} />
                      {text(hotel.saved ? 'Saved' : 'Save')}
                    </button>
                    <button
                      type="button"
                      className="hotel-video-card__action"
                      onClick={() => onFindHotel(hotel)}
                      aria-label={`Open ${hotel.name} in Google Maps`}
                      data-testid={`button-hotel-video-map-${hotel.id}`}
                    >
                      <MapPinned size={15} />{text('Open in Google Maps')}
                    </button>
                    {hotel.directoryId ? (
                      <Link href={`/guide/hotels/${encodeURIComponent(hotel.directoryId)}`} className="hotel-video-card__action hotel-video-card__action--details" data-testid={`link-hotel-video-details-${hotel.id}`}>
                        {text('Details')}
                      </Link>
                    ) : (
                      <button type="button" className="hotel-video-card__action hotel-video-card__action--details" onClick={() => setDetailsHotel(hotel)} data-testid={`button-hotel-video-details-${hotel.id}`}>
                        {text('Details')}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="hotel-video-empty" role="status" data-testid="empty-hotel-video-results">
            <span className="hotel-video-empty__mark" aria-hidden="true">—</span>
            <h3>{text('No hotels match this search')}</h3>
            <p>{text('Try another hotel name or area.')}</p>
          </div>
        )}

        <p className="hotel-video-rate-note" data-testid="text-hotel-video-rate-basis">
          {text('Prices are per night before taxes and fees. Converted amounts are estimates; prices, availability and booking activity can change. Check with the provider.')}
        </p>
        </div>
      </div>
      {detailsHotel && (
        <div
          className="hotel-video-details-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailsHotel(null);
          }}
        >
          <section
            className="hotel-video-details-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`hotel-video-details-title-${detailsHotel.id}`}
            data-testid={`dialog-hotel-video-details-${detailsHotel.id}`}
          >
            <button type="button" className="hotel-video-details-dialog__close" onClick={() => setDetailsHotel(null)} aria-label={text('Close')}>
              <X size={20} />
            </button>
            {detailsHotel.starClass.trim() && <p className="hotel-video-card__star-class">{detailsHotel.starClass}</p>}
            <h2 id={`hotel-video-details-title-${detailsHotel.id}`}>{detailsHotel.name}</h2>
            <div className="hotel-video-details-dialog__facts">
              {detailsHotel.location.trim() && <p><span>{text('Area')}</span>{detailsHotel.location}</p>}
              {detailsHotel.transit.trim() && <p><span>{text('Transit')}</span>{detailsHotel.transit}</p>}
              {detailsHotel.nearby.map((place, index) => <p key={`${detailsHotel.id}-detail-nearby-${index}`}><span>{text('Nearby')}</span>{place}</p>)}
            </div>
            {detailsHotel.finalPrice.trim() && (
              <p className="hotel-video-details-dialog__price">
                <span>{text('Price shown per night')}</span>
                <strong>{currency.format(detailsHotel.finalPriceAmount, 'INR') ?? text('Price unavailable in local currency')}</strong>
              </p>
            )}
            {detailsHotel.perks.some((perk) => perk.trim()) && (
              <ul className="hotel-video-details-dialog__tags">
                {detailsHotel.perks.filter((perk) => perk.trim()).map((perk, index) => <li key={`${detailsHotel.id}-detail-perk-${index}`}>{perk}</li>)}
              </ul>
            )}
            {detailsHotel.promoLabels.some((label) => label.trim()) && (
              <ul className="hotel-video-details-dialog__tags">
                {detailsHotel.promoLabels.filter((label) => label.trim()).map((label, index) => <li key={`${detailsHotel.id}-detail-promo-${index}`}>{label}</li>)}
              </ul>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
