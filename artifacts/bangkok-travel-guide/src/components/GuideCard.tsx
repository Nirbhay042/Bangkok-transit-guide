import type { FormEvent } from 'react';
import {
  ArrowUpRight,
  BedDouble,
  Bookmark,
  Camera,
  MessageCircle,
  MapPin,
  Plane,
  TrainFront,
  Utensils,
  Waves,
  Landmark,
  Star,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { useLanguage } from '../i18n/LanguageProvider';
import { useAuth } from '../lib/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListReviewsQueryKey,
  getListReviewSummariesQueryKey,
  getGetPointsQueryKey,
  useCreateReview,
  useDeleteReview,
  useListReviews,
  useRequestReviewPhotoUpload,
  useSummarizePlaceReviews,
} from '@workspace/api-client-react';
import type { GuideEntry } from '../data/guide';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import { buildAgodaHotelDetailsUrl } from '../lib/agoda-hotel-links';
import { getCategoryPhotoFallback, type CategoryPhotoFallback } from '../data/category-photo-fallbacks';
import { SignInNudge } from './AppShell';
import { ReportControl } from './ReportControl';
import { HotelRateSnapshotPanel } from './HotelRateSnapshot';
import { LocalHotelPrice } from './LocalHotelPrice';
import { StoredPhoto } from './StoredPhoto';

const categoryIcons = {
  Hotels: BedDouble,
  'Food & drink': Utensils,
  'Metro & transit': TrainFront,
  'Streets & neighborhoods': MapPin,
  'Places to see': Landmark,
};

export function GuideCard({ entry, index, saved, ratingSummary, onToggleSaved, onFindHotel, onFindStreet, onFindPlace, onFindFood, distanceLabel, hotelDetailsHref, detailHref, hotelRateSnapshot, foodFallbackPhoto, hideFoodSourcePhoto, hideHotelWithoutPhoto }: { entry: GuideEntry; index: number; saved?: boolean; ratingSummary?: { total: number; averageRating: number | null } | null; onToggleSaved?: () => void; onFindHotel?: (entry: GuideEntry) => void; onFindStreet?: (entry: GuideEntry) => void; onFindPlace?: (entry: GuideEntry) => void; onFindFood?: (entry: GuideEntry) => void; distanceLabel?: string; hotelDetailsHref?: string; detailHref?: string; hotelRateSnapshot?: HotelRateSnapshot; foodFallbackPhoto?: CategoryPhotoFallback | null; hideFoodSourcePhoto?: boolean; hideHotelWithoutPhoto?: boolean }) {
  const { locale } = useLanguage();
  const Icon = categoryIcons[entry.category];
  const categoryDisplayLabel = entry.category === 'Food & drink'
    ? 'Restaurants'
    : entry.category === 'Streets & neighborhoods'
      ? 'Markets'
      : entry.category === 'Places to see'
        ? 'Attractions'
        : entry.category === 'Metro & transit'
          ? 'Metro'
          : entry.category;
  const isHotel = entry.category === 'Hotels';
  const isFoodCard = entry.category === 'Food & drink';
  const isStreetCard = entry.category === 'Streets & neighborhoods';
  const isHorizontalPhotoCard = isHotel || isFoodCard || entry.category === 'Streets & neighborhoods' || entry.category === 'Places to see' || Boolean(entry.directoryMetadata);
  const isCompactPlacePhoto = entry.category === 'Places to see' && entry.compactPlacePhoto;
  const hideTravelerNotes = entry.category === 'Streets & neighborhoods'
    || entry.category === 'Places to see';
  const { isSignedIn, user } = useAuth();
  const cache = useQueryClient();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [foodRatingOpen, setFoodRatingOpen] = useState(false);
  const [foodRating, setFoodRating] = useState<number | null>(null);
  const [foodRatingMessage, setFoodRatingMessage] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [rating, setRating] = useState(5);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [unavailablePhotoUrls, setUnavailablePhotoUrls] = useState<Set<string>>(() => new Set());
  const params = { placeId: entry.id, limit: 12 };
  const reviews = useListReviews(params, { query: { enabled: reviewsOpen, queryKey: getListReviewsQueryKey(params) }, request: { credentials: 'include' } });
  const createReview = useCreateReview({ request: { credentials: 'include' } });
  const deleteReview = useDeleteReview({ request: { credentials: 'include' } });
  const photoUpload = useRequestReviewPhotoUpload({ request: { credentials: 'include' } });
  const summaryMutation = useSummarizePlaceReviews({ request: { credentials: 'include' } });
  const galleryImages = hideFoodSourcePhoto
    ? []
    : entry.galleryImages?.length
      ? entry.galleryImages
      : entry.imageUrl
        ? [{ url: entry.imageUrl, alt: entry.imageAlt ?? entry.name, credit: entry.imageCredit ?? '', source: entry.imageSource ?? entry.link ?? '' }]
        : [];
  const useHotelCardSizing = !isHotel
    && (entry.category === 'Streets & neighborhoods' || entry.category === 'Places to see');
  const isPopularPlaceCard = entry.category === 'Places to see';
  const prioritizeDirectoryPhoto = (isHotel || isFoodCard) && index < 2;
  const displayedPhotoIndex = Math.min(activePhotoIndex, Math.max(galleryImages.length - 1, 0));
  const displayedPhoto = galleryImages[displayedPhotoIndex];
  const selectedPhoto = displayedPhoto && !unavailablePhotoUrls.has(displayedPhoto.url) ? displayedPhoto : undefined;
  const representativePhoto = selectedPhoto
    ? undefined
    : foodFallbackPhoto !== undefined
      ? foodFallbackPhoto && !unavailablePhotoUrls.has(foodFallbackPhoto.url) ? foodFallbackPhoto : undefined
      : getCategoryPhotoFallback(entry.category, entry.id, entry.name, unavailablePhotoUrls);
  const photoToRender = selectedPhoto ?? representativePhoto;
  const hasCardPhoto = Boolean(photoToRender);
  const photoGalleryClass = isHotel
    ? 'guide-card-gallery hotel-directory-card__gallery'
    : isHorizontalPhotoCard
      ? 'guide-card-gallery guide-card--horizontal__gallery'
      : galleryImages.length > 1
        ? 'guide-card-gallery'
        : undefined;

  async function uploadPhoto(file?: File) {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) {
      setUploadMessage('Choose a JPG, PNG or WebP photo under 10 MB.');
      return;
    }
    setUploading(true); setUploadMessage('');
    try {
      const signed = await photoUpload.mutateAsync({ data: { fileName: file.name, contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp', size: file.size } });
      const response = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, credentials: 'include', body: file });
      if (!response.ok) throw new Error('Upload failed');
      setPhotoPath(signed.objectPath);
      setUploadMessage('Photo added to your note.');
    } catch {
      setUploadMessage('Photo upload did not finish. You can still post without it.');
    } finally { setUploading(false); }
  }

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reviewBody.trim().length < 10) return;
    createReview.mutate({ data: { placeId: entry.id, rating, body: reviewBody.trim(), photoPath } }, {
      onSuccess: () => { cache.invalidateQueries({ queryKey: getListReviewsQueryKey(params) }); cache.invalidateQueries({ queryKey: getListReviewSummariesQueryKey() }); cache.invalidateQueries({ queryKey: getGetPointsQueryKey() }); setReviewBody(''); setPhotoPath(null); setUploadMessage('Your note is live. Thank you for helping the next traveler.'); },
    });
  }
  function submitFoodRating() {
    if (foodRating === null) return;
    createReview.mutate({ data: { placeId: entry.id, rating: foodRating, body: '' } }, {
      onSuccess: () => {
        cache.invalidateQueries({ queryKey: getListReviewsQueryKey(params) });
        cache.invalidateQueries({ queryKey: getListReviewSummariesQueryKey() });
        setFoodRatingOpen(false);
        setFoodRating(null);
        setFoodRatingMessage('Your rating is saved. Thank you.');
      },
    });
  }
  function markPhotoUnavailable(url: string) {
    setUnavailablePhotoUrls((current) => {
      if (current.has(url)) return current;
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }
  function validatePhotoResolution(image: HTMLImageElement, url: string) {
    if (
      (entry.category === 'Streets & neighborhoods' || entry.category === 'Food & drink')
      && !(entry.category === 'Food & drink' && entry.directoryMetadata?.exactRestaurantPhoto)
      && (image.naturalWidth < 700 || image.naturalHeight < 450)
    ) {
      markPhotoUnavailable(url);
    }
  }
  const photoGallery = photoToRender && (
    <div className={photoGalleryClass}>
      <figure className="guide-card-photo">
        <img
          src={photoToRender.url}
          alt={photoToRender.alt}
          loading={prioritizeDirectoryPhoto ? 'eager' : 'lazy'}
          fetchPriority={prioritizeDirectoryPhoto && index === 0 ? 'high' : 'auto'}
          decoding="async"
          onError={() => markPhotoUnavailable(photoToRender.url)}
          onLoad={(event) => validatePhotoResolution(event.currentTarget, photoToRender.url)}
          data-testid={`image-guide-${entry.id}`}
        />
        {selectedPhoto && galleryImages.length > 1 && <span className="guide-photo-position" aria-live="polite">{displayedPhotoIndex + 1} / {galleryImages.length}</span>}
      </figure>
      {galleryImages.length > 1 && <div className="guide-photo-thumbnails" role="group" aria-label={`Photos of ${entry.name}`}>
        {galleryImages.map((photo, photoIndex) => <button key={photo.source} type="button" className={`guide-photo-thumb${displayedPhotoIndex === photoIndex ? ' is-active' : ''}`} aria-label={`Show photo ${photoIndex + 1} of ${galleryImages.length} of ${entry.name}`} aria-pressed={displayedPhotoIndex === photoIndex} onClick={() => setActivePhotoIndex(photoIndex)} data-testid={`button-photo-${entry.id}-${photoIndex + 1}`}><img src={photo.url} alt="" loading="lazy" decoding="async" onError={() => markPhotoUnavailable(photo.url)} onLoad={(event) => validatePhotoResolution(event.currentTarget, photo.url)} /></button>)}
      </div>}
    </div>
  );
  if (isHotel && hideHotelWithoutPhoto && !hasCardPhoto) return null;
  const reviewPanelId = `place-reviews-${entry.id}`;
  const reviewToggle = <button
    type="button"
    className="card-reviews-toggle"
    onClick={() => setReviewsOpen((value) => !value)}
    aria-expanded={reviewsOpen}
    aria-controls={reviewPanelId}
    data-testid={`button-review-toggle-${entry.id}`}
  >
    <MessageCircle size={14} />
    Traveler notes{reviews.data?.total ? ` · ${reviews.data.total}` : ''}
    <span>{reviewsOpen ? 'Close' : 'Read or add'}</span>
  </button>;
  const reviewPanel = <div className="place-reviews" id={reviewPanelId}>
    <div className="reviews-heading"><span className="mini-label">REAL TRAVELER NOTES</span>{reviews.data?.averageRating && <span className="review-average"><Star size={12} fill="currentColor" />{reviews.data.averageRating.toFixed(1)}</span>}</div>
    {summaryMutation.data?.summary && <div className="review-summary"><Sparkles size={14} /><p>{summaryMutation.data.summary}</p></div>}
    {reviews.isLoading ? <div className="review-placeholder"><i /><i /><i /></div> : reviews.isError ? <p className="review-status">Traveler notes are not available right now.</p> : reviews.data?.reviews.map((review) => <article className="review-entry" key={review.id}>
      <div className="review-author"><span className="avatar-initial">{review.authorName.slice(0, 1)}</span><b translate="no">{review.authorName}</b><span className="review-stars"><Star size={11} fill="currentColor" />{review.rating}</span><time>{new Date(review.createdAt).toLocaleDateString(locale, { month: 'short', year: 'numeric' })}</time><ReportControl targetType="review" targetId={review.id} testId={`review-${review.id}`} />{review.userId === user?.id && <button aria-label="Delete your note" className="review-delete" onClick={() => deleteReview.mutate({ id: review.id }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getListReviewsQueryKey(params) }); cache.invalidateQueries({ queryKey: getListReviewSummariesQueryKey() }); } })}><Trash2 size={12} /></button>}</div>
      <p translate="no">{review.body}</p>{review.photoPath && <ReviewPhoto objectPath={review.photoPath} />}
    </article>)}
    {(reviews.data?.reviews.length ?? 0) > 1 && <button className="text-button summarize-button" disabled={summaryMutation.isPending} onClick={() => summaryMutation.mutate({ data: { placeId: entry.id } })}><Sparkles size={13} />{summaryMutation.isPending ? 'Summarizing…' : 'Summarize traveler notes'}</button>}
    {!isSignedIn ? <SignInNudge>Sign in to leave a traveler note.</SignInNudge> : <form className="review-form" onSubmit={submitReview}>
      <div className="rating-picker" aria-label="Your rating">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} onClick={() => setRating(value)} aria-label={`${value} out of 5`}><Star size={15} fill={rating >= value ? 'currentColor' : 'none'} /></button>)}</div>
      <textarea value={reviewBody} minLength={10} maxLength={3000} rows={3} onChange={(event) => setReviewBody(event.target.value)} placeholder="A specific note about your visit helps the next person." />
      <div className="review-form-actions"><label className="upload-label"><Camera size={14} />{uploading ? 'Uploading…' : 'Add a photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadPhoto(event.target.files?.[0])} disabled={uploading} /></label><button className="button-secondary" disabled={createReview.isPending || reviewBody.trim().length < 10}>{createReview.isPending ? 'Posting…' : 'Post note'}</button></div>
      {uploadMessage && <small className="upload-message">{uploadMessage}</small>}{createReview.isError && <small className="form-error">Your note could not be posted. Please try again.</small>}
    </form>}
  </div>;
  const foodRatingAction = isFoodCard && <div className="food-rating-card-action">
    <button
      type="button"
      className="food-rating-toggle"
      onClick={() => {
        const nextOpen = !foodRatingOpen;
        setFoodRatingOpen(nextOpen);
        setFoodRatingMessage('');
        if (nextOpen) createReview.reset();
      }}
      disabled={createReview.isPending}
      aria-expanded={foodRatingOpen}
      aria-controls={`food-rating-${entry.id}`}
      data-testid={`button-food-rating-toggle-${entry.id}`}
    >
      <Star size={15} />
      Rate this place
      <span>{foodRatingOpen ? 'Close' : 'Add rating'}</span>
    </button>
    {foodRatingOpen && <div className="food-rating-panel" id={`food-rating-${entry.id}`}>
      {!isSignedIn ? <SignInNudge>Sign in to rate this place.</SignInNudge> : <>
        <div className="rating-picker" role="group" aria-label={`Rate ${entry.name}`}>
          {[1, 2, 3, 4, 5].map((value) => <button
            type="button"
            key={value}
            onClick={() => setFoodRating(value)}
            aria-label={`${value} out of 5 stars`}
            aria-pressed={foodRating === value}
            data-testid={`button-food-rating-${entry.id}-${value}`}
          ><Star size={18} fill={foodRating !== null && foodRating >= value ? 'currentColor' : 'none'} /></button>)}
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={submitFoodRating}
          disabled={foodRating === null || createReview.isPending}
          data-testid={`button-food-rating-submit-${entry.id}`}
        >{createReview.isPending ? 'Saving…' : 'Submit rating'}</button>
        {createReview.isError && <small className="form-error" role="alert">Your rating could not be saved. Please try again.</small>}
      </>}
    </div>}
    {foodRatingMessage && <small className="food-rating-message" role="status">{foodRatingMessage}</small>}
  </div>;
  const cardContent = (
    <>
      <div className="card-top"><span className="category-label"><Icon size={13} strokeWidth={1.8} />{categoryDisplayLabel}</span>{entry.directoryMetadata && entry.directoryMetadata.mainCategory !== 'Restaurants' && <span className="directory-type-badge">{entry.directoryMetadata.mainCategory}</span>}{!isHotel && entry.price && <span className="price-tag">{entry.price}</span>}</div>
      {onToggleSaved && <button className={`save-place-button ${saved ? 'saved' : ''}`} onClick={onToggleSaved} aria-label={saved ? `Remove ${entry.name} from saved places` : `Save ${entry.name}`} data-testid={`button-save-${entry.id}`}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>}
      <h3 translate="no">{isPopularPlaceCard
        ? entry.name
        : isHotel && hotelDetailsHref
          ? <Link href={hotelDetailsHref} aria-label={`View hotel details: ${entry.name}`} data-testid={`link-hotel-details-${entry.id}`}>{entry.name}</Link>
          : detailHref
            ? <Link href={detailHref} aria-label={`Read the guide to ${entry.name}`} data-testid={`link-guide-details-${entry.id}`}>{entry.name}</Link>
            : entry.name}</h3>
      {isHotel ? <div className="card-location hotel-directory-card__location"><MapPin size={14} /><span><small>Location</small><strong>{entry.location}</strong></span></div> : entry.locationLabel ? <div className="card-location card-location--labeled"><small>{entry.locationLabel}</small><strong translate="no">{entry.location}</strong></div> : entry.locationIsExact !== undefined ? <div className="card-location card-location--labeled"><small>{entry.locationIsExact ? 'Address' : 'Area only'}</small><strong translate="no">{entry.location}</strong></div> : <div className="card-location" translate="no">{entry.location}</div>}
      {distanceLabel && <p className="street-distance-label"><MapPin size={13} />{distanceLabel}</p>}
      {isHotel && hotelRateSnapshot && <HotelRateSnapshotPanel snapshot={hotelRateSnapshot} compact />}
      {isHotel && !hotelRateSnapshot && <div className="hotel-directory-card__facts hotel-directory-card__facts--price-only">
        <span><small>Price per night</small><strong><LocalHotelPrice value={entry.nightlyPrice ?? entry.price ?? 'Not listed'} /></strong></span>
      </div>}
      {ratingSummary?.total ? <div className="card-rating-summary" aria-label={`${ratingSummary.averageRating?.toFixed(1) ?? 'Rated'} from ${ratingSummary.total} traveler ${ratingSummary.total === 1 ? 'review' : 'reviews'}`}><Star size={13} fill="currentColor" /><strong>{ratingSummary.averageRating?.toFixed(1) ?? 'Rated'}</strong><span>{ratingSummary.total} traveler {ratingSummary.total === 1 ? 'review' : 'reviews'}</span></div> : null}
      {isHotel && <span className="mini-label hotel-directory-card__about-label">About this stay</span>}
      {entry.detail && <p className="card-detail">{entry.detail}</p>}
      {entry.advice && <p className="card-advice">{entry.advice}</p>}
      {entry.category === 'Places to see' && (entry.station || entry.nearestAirport) && <div className="popular-place-access">
        {entry.station && <div className="popular-place-access__item">
          <TrainFront size={15} aria-hidden="true" />
          <span><small>Nearest rail station</small><strong>{entry.station}</strong>{entry.stationDistanceKm !== undefined && <small>About {entry.stationDistanceKm.toFixed(1)} km straight-line</small>}</span>
        </div>}
        {entry.nearestAirport && <div className="popular-place-access__item">
          <Plane size={15} aria-hidden="true" />
          <span><small>Nearest airport</small><strong>{entry.nearestAirport}</strong>{entry.airportDistanceKm !== undefined && <small>About {entry.airportDistanceKm.toFixed(1)} km straight-line</small>}</span>
        </div>}
      </div>}
      {entry.directoryMetadata && <div className="establishment-directory-meta">
        {entry.directoryMetadata.subcategory && <p><strong>Type:</strong> {entry.directoryMetadata.subcategory}</p>}
        {entry.directoryMetadata.areaDistrict && entry.locationLabel !== 'Area / district' && <p><strong>Area:</strong> {entry.directoryMetadata.areaDistrict}</p>}
        {entry.directoryMetadata.foodPreference && <p><strong>Food preference:</strong> {entry.directoryMetadata.foodPreference}</p>}
        {entry.directoryMetadata.openingHours && <p><strong>Hours:</strong> {entry.directoryMetadata.openingHours}</p>}
        {entry.directoryMetadata.rating && <p><strong>{entry.directoryMetadata.ratingSource ? `${entry.directoryMetadata.ratingSource} rating:` : 'Listing rating:'}</strong> {entry.directoryMetadata.rating}{entry.directoryMetadata.reviewCount ? ` (${entry.directoryMetadata.reviewCount} reviews)` : ''}</p>}
        {!isFoodCard && (entry.directoryMetadata.serialNumber !== undefined
          || entry.directoryMetadata.servicesNotes
          || entry.directoryMetadata.phoneNumber
          || entry.directoryMetadata.postalCode
          || (entry.directoryMetadata.latitude !== undefined && entry.directoryMetadata.longitude !== undefined)
          || entry.directoryMetadata.officialWebsite
           || (!isHotel && entry.directoryMetadata.listingUrl)
           || (!isHotel && entry.directoryMetadata.dataSource)
           || (!isHotel && entry.directoryMetadata.verificationDate)
           || (!isHotel && entry.directoryMetadata.verificationNote)) && <details className="establishment-directory-meta__more">
          <summary>Contact and listing details</summary>
          <div className="establishment-directory-meta__extra">
            {entry.directoryMetadata.serialNumber !== undefined && <p><strong>Listing number:</strong> {entry.directoryMetadata.serialNumber}</p>}
            {entry.directoryMetadata.servicesNotes && <p><strong>Notes:</strong> {entry.directoryMetadata.servicesNotes}</p>}
            {entry.directoryMetadata.phoneNumber && <p><strong>Phone:</strong> <a href={`tel:${entry.directoryMetadata.phoneNumber}`}>{entry.directoryMetadata.phoneNumber}</a></p>}
            {entry.directoryMetadata.postalCode && <p><strong>Postal code:</strong> {entry.directoryMetadata.postalCode}</p>}
            {entry.directoryMetadata.latitude !== undefined && entry.directoryMetadata.longitude !== undefined && <p><strong>Coordinates:</strong> {entry.directoryMetadata.latitude}, {entry.directoryMetadata.longitude}</p>}
            {(entry.directoryMetadata.officialWebsite || (!isHotel && entry.directoryMetadata.listingUrl)) && <div className="establishment-directory-meta__links">
              {entry.directoryMetadata.officialWebsite && <a href={entry.directoryMetadata.officialWebsite} target="_blank" rel="noopener noreferrer">Official website <ArrowUpRight size={12} /></a>}
              {!isHotel && entry.directoryMetadata.listingUrl && <a href={entry.directoryMetadata.listingUrl} target="_blank" rel="noopener noreferrer">Source listing <ArrowUpRight size={12} /></a>}
            </div>}
            {!isHotel && entry.directoryMetadata.dataSource && <p><strong>Source:</strong> {entry.directoryMetadata.dataSource}</p>}
            {!isHotel && entry.directoryMetadata.verificationDate && <p>Verified {entry.directoryMetadata.verificationDate}</p>}
            {!isHotel && entry.directoryMetadata.verificationNote && <p><strong>Verification note:</strong> {entry.directoryMetadata.verificationNote}</p>}
          </div>
        </details>}
      </div>}
      {isHotel && <a
        className="button-primary hotel-directory-card__find hotel-booking-link"
        href={buildAgodaHotelDetailsUrl(entry.name)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          event.currentTarget.href = buildAgodaHotelDetailsUrl(entry.name, new Date());
        }}
        data-testid={`link-book-agoda-${entry.id}`}
      >Book my hotel <ArrowUpRight size={14} /></a>}
      {isHotel && hotelDetailsHref && <Link className="hotel-detail-link" href={hotelDetailsHref} data-testid={`link-hotel-details-button-${entry.id}`}>View hotel details <ArrowUpRight size={14} /></Link>}
      {isHotel && onFindHotel && <button type="button" className="button-primary hotel-directory-card__find" onClick={() => onFindHotel(entry)} aria-label={`Open ${entry.name} in Google Maps`} data-testid={`button-find-hotel-${entry.id}`}><MapPin size={14} />Open in Google Maps</button>}
      {!isHotel && entry.category === 'Streets & neighborhoods' && onFindStreet && <button type="button" className="button-primary street-card__find" onClick={() => onFindStreet(entry)} aria-label={`Open ${entry.name} in Google Maps`} data-testid={`button-find-street-${entry.id}`}><MapPin size={14} />Open in Google Maps</button>}
      {!isHotel && entry.category === 'Places to see' && onFindPlace && <button type="button" className="button-primary street-card__find" onClick={() => onFindPlace(entry)} aria-label={`Open ${entry.name} in Google Maps`} data-testid={`button-find-place-${entry.id}`}><MapPin size={14} />Open in Google Maps</button>}
      {entry.category === 'Food & drink' && (entry.googleMapsUrl
        ? <a className="button-primary street-card__find" href={entry.googleMapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${entry.name} in Google Maps`} data-testid={`link-find-food-${entry.id}`}><MapPin size={14} />Open in Google Maps</a>
        : onFindFood
          ? <button type="button" className="button-primary street-card__find" onClick={() => onFindFood(entry)} aria-label={`Open ${entry.name} in Google Maps`} data-testid={`button-find-food-${entry.id}`}><MapPin size={14} />Open in Google Maps</button>
          : null)}
      {entry.category !== 'Places to see' && entry.station && <span className="station-pill"><Waves size={12} />{entry.station}</span>}
      {entry.category !== 'Places to see' && entry.category !== 'Food & drink' && entry.link && <a className="card-link" href={entry.link} target="_blank" rel="noopener noreferrer" data-testid={`link-guide-${entry.id}`}>{entry.category === 'Hotels' ? `Official site · ${entry.officialSource ?? 'hotel information'}` : 'More information'} <ArrowUpRight size={13} /></a>}
        {!isFoodCard && !hideTravelerNotes && <>{reviewToggle}{reviewsOpen && reviewPanel}</>}
    </>
  );
  const photoPlaceholderLabel = isHotel
    ? 'Hotel photo not listed'
    : entry.directoryMetadata
      ? 'No matched photo supplied in spreadsheet'
    : entry.category === 'Streets & neighborhoods'
      ? 'No verified street photo yet'
      : 'No verified place photo yet';
  return (
    <article className={`guide-card ${hasCardPhoto ? 'guide-card-with-photo' : ''}${isHotel ? ' hotel-directory-card' : isHorizontalPhotoCard ? ' guide-card--horizontal' : ''}${isFoodCard ? ' guide-card--food' : ''}${useHotelCardSizing ? ' guide-card--hotel-sizing' : ''}${isStreetCard ? ' guide-card--street' : ''}${isPopularPlaceCard ? ' guide-card--popular-place' : ''}${isCompactPlacePhoto ? ' guide-card--compact-place-photo' : ''}${isFoodCard && foodRatingOpen ? ' guide-card--rating-open' : ''}`} style={{ animationDelay: `${(index % 6) * 45}ms` }} data-testid={`card-guide-${entry.id}`}>
      {isHorizontalPhotoCard ? <>
        <div className={isHotel ? 'hotel-directory-card__content' : 'guide-card--horizontal__content'}>
          {cardContent}
        </div>
        <aside className={isHotel ? 'hotel-directory-card__media' : 'guide-card--horizontal__media'}>
          {photoGallery || <div className={isHotel ? 'hotel-directory-card__photo-placeholder' : 'guide-card--horizontal__photo-placeholder'}><Icon size={34} /><span>{photoPlaceholderLabel}</span></div>}
        </aside>
      </> : <>
        {photoGallery}
        {cardContent}
      </>}
      {isFoodCard && foodRatingAction}
    </article>
  );
}

function ReviewPhoto({ objectPath }: { objectPath: string }) {
  return <StoredPhoto objectPath={objectPath} className="review-photo" alt="Traveler-submitted place note" unavailable={<span className="review-photo-skeleton">Photo unavailable</span>} />;
}
