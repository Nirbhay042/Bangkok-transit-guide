import type { FormEvent } from 'react';
import {
  ArrowUpRight,
  BedDouble,
  Bookmark,
  Camera,
  MessageCircle,
  MapPin,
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
import { useAuth, useUser } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListReviewsQueryKey,
  getListReviewSummariesQueryKey,
  getGetPointsQueryKey,
  getGetReviewPhotoQueryKey,
  useCreateReview,
  useDeleteReview,
  useListReviews,
  useRequestReviewPhotoUpload,
  useSummarizePlaceReviews,
  useGetReviewPhoto,
} from '@workspace/api-client-react';
import type { GuideEntry } from '../data/guide';
import type { HotelRateSnapshot } from '../data/hotel-rate-snapshot';
import { SignInNudge } from './AppShell';
import { ReportControl } from './ReportControl';
import { HotelRateSnapshotPanel } from './HotelRateSnapshot';

const categoryIcons = {
  Hotels: BedDouble,
  'Food & drink': Utensils,
  'Metro & transit': TrainFront,
  'Streets & neighborhoods': MapPin,
  'Places to see': Landmark,
};

export function GuideCard({ entry, index, saved, ratingSummary, onToggleSaved, onFindHotel, onFindStreet, onFindPlace, distanceLabel, hotelDetailsHref, hotelSourceName, hotelSourceUrl, hotelRateSnapshot }: { entry: GuideEntry; index: number; saved?: boolean; ratingSummary?: { total: number; averageRating: number | null } | null; onToggleSaved?: () => void; onFindHotel?: (entry: GuideEntry) => void; onFindStreet?: (entry: GuideEntry) => void; onFindPlace?: (entry: GuideEntry) => void; distanceLabel?: string; hotelDetailsHref?: string; hotelSourceName?: string; hotelSourceUrl?: string; hotelRateSnapshot?: HotelRateSnapshot }) {
  const { locale } = useLanguage();
  const Icon = categoryIcons[entry.category];
  const isHotel = entry.category === 'Hotels';
  const sampleRating = entry.directoryMetadata?.sampleRating;
  const isHorizontalPhotoCard = isHotel || entry.category === 'Streets & neighborhoods' || entry.category === 'Places to see' || Boolean(entry.directoryMetadata);
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const cache = useQueryClient();
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [reviewBody, setReviewBody] = useState('');
  const [rating, setRating] = useState(5);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const params = { placeId: entry.id, limit: 12 };
  const reviews = useListReviews(params, { query: { enabled: reviewsOpen, queryKey: getListReviewsQueryKey(params) }, request: { credentials: 'include' } });
  const createReview = useCreateReview({ request: { credentials: 'include' } });
  const deleteReview = useDeleteReview({ request: { credentials: 'include' } });
  const photoUpload = useRequestReviewPhotoUpload({ request: { credentials: 'include' } });
  const summaryMutation = useSummarizePlaceReviews({ request: { credentials: 'include' } });
  const galleryImages = entry.galleryImages?.length
    ? entry.galleryImages
    : entry.imageUrl
      ? [{ url: entry.imageUrl, alt: entry.imageAlt ?? entry.name, credit: entry.imageCredit ?? '', source: entry.imageSource ?? entry.link ?? '' }]
      : [];
  const displayedPhotoIndex = Math.min(activePhotoIndex, Math.max(galleryImages.length - 1, 0));
  const displayedPhoto = galleryImages[displayedPhotoIndex];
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
      const response = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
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
  const photoGallery = displayedPhoto && (
    <div className={photoGalleryClass}>
      <figure className="guide-card-photo">
        <img src={displayedPhoto.url} alt={displayedPhoto.alt} loading="lazy" decoding="async" data-testid={`image-guide-${entry.id}`} />
        {displayedPhoto.credit && (displayedPhoto.source || entry.link
          ? <figcaption><a href={displayedPhoto.source || entry.link} target="_blank" rel="noopener noreferrer">Photo: {displayedPhoto.credit}</a></figcaption>
          : <figcaption>Photo: {displayedPhoto.credit}</figcaption>)}
        {galleryImages.length > 1 && <span className="guide-photo-position" aria-live="polite">{displayedPhotoIndex + 1} / {galleryImages.length}</span>}
      </figure>
      {galleryImages.length > 1 && <div className="guide-photo-thumbnails" role="group" aria-label={`Photos of ${entry.name}`}>
        {galleryImages.map((photo, photoIndex) => <button key={photo.source} type="button" className={`guide-photo-thumb${displayedPhotoIndex === photoIndex ? ' is-active' : ''}`} aria-label={`Show photo ${photoIndex + 1} of ${galleryImages.length} of ${entry.name}`} aria-pressed={displayedPhotoIndex === photoIndex} onClick={() => setActivePhotoIndex(photoIndex)} data-testid={`button-photo-${entry.id}-${photoIndex + 1}`}><img src={photo.url} alt="" loading="lazy" decoding="async" /></button>)}
      </div>}
    </div>
  );
  const cardContent = (
    <>
      <div className="card-top"><span className="category-label"><Icon size={13} strokeWidth={1.8} />{entry.category}</span>{entry.directoryMetadata && <span className="directory-type-badge">{entry.directoryMetadata.mainCategory}</span>}{!isHotel && entry.price && <span className="price-tag">{entry.price}</span>}</div>
      {onToggleSaved && <button className={`save-place-button ${saved ? 'saved' : ''}`} onClick={onToggleSaved} aria-label={saved ? `Remove ${entry.name} from saved places` : `Save ${entry.name}`} data-testid={`button-save-${entry.id}`}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>}
      <h3 translate="no">{isHotel && hotelDetailsHref ? <Link href={hotelDetailsHref} aria-label={`View hotel details: ${entry.name}`} data-testid={`link-hotel-details-${entry.id}`}>{entry.name}</Link> : entry.name}</h3>
      {isHotel ? <div className="card-location hotel-directory-card__location"><MapPin size={14} /><span><small>Location</small><strong>{entry.location}</strong></span></div> : entry.locationLabel ? <div className="card-location card-location--labeled"><small>{entry.locationLabel}</small><strong translate="no">{entry.location}</strong></div> : entry.locationIsExact !== undefined ? <div className="card-location card-location--labeled"><small>{entry.locationIsExact ? 'Address' : 'Area only'}</small><strong translate="no">{entry.location}</strong></div> : <div className="card-location" translate="no">{entry.location}</div>}
      {distanceLabel && <p className="street-distance-label"><MapPin size={13} />{distanceLabel}</p>}
      {isHotel && hotelRateSnapshot && <HotelRateSnapshotPanel snapshot={hotelRateSnapshot} compact />}
      {isHotel && <div className="hotel-directory-card__facts">
        {!hotelRateSnapshot && <span><small>Price per night</small><strong>{entry.nightlyPrice ?? entry.price ?? 'Not listed'}</strong></span>}
        <span><small>Single bed</small><strong>{entry.singleBed ?? (hotelRateSnapshot ? 'Not shown in video' : 'Check with hotel')}</strong></span>
        <span><small>Double bed</small><strong>{entry.doubleBed ?? (hotelRateSnapshot ? 'Not shown in video' : 'Check with hotel')}</strong></span>
      </div>}
      {sampleRating !== undefined && <div className="directory-sample-rating" aria-label={`Sample score ${sampleRating.toFixed(1)} out of 5, not a traveler rating`} data-testid={`sample-rating-${entry.id}`}>
        <span className="directory-sample-rating__stars" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((starIndex) => {
            const fillRatio = Math.min(1, Math.max(0, sampleRating - starIndex));
            const fillPercent = Math.round(fillRatio * 1000) / 10;
            return <span className="directory-sample-rating__star" key={starIndex}>
              <Star className="directory-sample-rating__star-outline" size={14} strokeWidth={1.8} fill="none" />
              {fillPercent > 0 && <span className="directory-sample-rating__star-fill" style={{ width: `${fillPercent}%` }}>
                <Star size={14} strokeWidth={1.8} fill="currentColor" />
              </span>}
            </span>;
          })}
        </span>
        <strong>{sampleRating.toFixed(1)}</strong>
        <small>Sample score · not traveler rating</small>
      </div>}
      {ratingSummary?.total ? <div className="card-rating-summary" aria-label={`${ratingSummary.averageRating?.toFixed(1) ?? 'Rated'} from ${ratingSummary.total} traveler ${ratingSummary.total === 1 ? 'review' : 'reviews'}`}><Star size={13} fill="currentColor" /><strong>{ratingSummary.averageRating?.toFixed(1) ?? 'Rated'}</strong><span>{ratingSummary.total} traveler {ratingSummary.total === 1 ? 'review' : 'reviews'}</span></div> : ratingSummary === null ? <div className="card-rating-empty">No traveler ratings yet</div> : null}
      {isHotel && <span className="mini-label hotel-directory-card__about-label">ABOUT</span>}
      {entry.detail && <p className="card-detail">{entry.detail}</p>}
      {entry.advice && <p className="card-advice">{entry.advice}</p>}
      {entry.directoryMetadata && <div className="establishment-directory-meta">
        {entry.directoryMetadata.subcategory && <p><strong>Type:</strong> {entry.directoryMetadata.subcategory}</p>}
         {entry.directoryMetadata.serialNumber !== undefined && <p><strong>Directory no.:</strong> {entry.directoryMetadata.serialNumber}</p>}
        {entry.directoryMetadata.areaDistrict && entry.locationLabel !== 'Area / district' && <p><strong>Area:</strong> {entry.directoryMetadata.areaDistrict}</p>}
         {entry.directoryMetadata.foodPreference && <p><strong>Food preference:</strong> {entry.directoryMetadata.foodPreference}</p>}
        {entry.directoryMetadata.servicesNotes && <p><strong>Notes:</strong> {entry.directoryMetadata.servicesNotes}</p>}
        {entry.directoryMetadata.phoneNumber && <p><strong>Phone:</strong> <a href={`tel:${entry.directoryMetadata.phoneNumber}`}>{entry.directoryMetadata.phoneNumber}</a></p>}
        {entry.directoryMetadata.openingHours && <p><strong>Hours:</strong> {entry.directoryMetadata.openingHours}</p>}
        {entry.directoryMetadata.rating && <p><strong>Directory rating:</strong> {entry.directoryMetadata.rating}{entry.directoryMetadata.reviewCount ? ` (${entry.directoryMetadata.reviewCount} reviews)` : ''}</p>}
        {entry.directoryMetadata.postalCode && <p><strong>Postal code:</strong> {entry.directoryMetadata.postalCode}</p>}
        {entry.directoryMetadata.latitude && entry.directoryMetadata.longitude && <p><strong>Coordinates:</strong> {entry.directoryMetadata.latitude}, {entry.directoryMetadata.longitude}</p>}
        {(entry.directoryMetadata.officialWebsite || entry.directoryMetadata.listingUrl) && <div className="establishment-directory-meta__links">
          {entry.directoryMetadata.officialWebsite && <a href={entry.directoryMetadata.officialWebsite} target="_blank" rel="noopener noreferrer">Official website <ArrowUpRight size={12} /></a>}
          {entry.directoryMetadata.listingUrl && <a href={entry.directoryMetadata.listingUrl} target="_blank" rel="noopener noreferrer">Source listing <ArrowUpRight size={12} /></a>}
        </div>}
        {entry.directoryMetadata.dataSource && <p><strong>Source:</strong> {entry.directoryMetadata.dataSource}</p>}
        {entry.directoryMetadata.verificationDate && <small>Verified {entry.directoryMetadata.verificationDate}</small>}
        {entry.directoryMetadata.verificationNote && <details><summary>Verification note</summary><p>{entry.directoryMetadata.verificationNote}</p></details>}
      </div>}
      {isHotel && hotelSourceName && <p className="hotel-directory-card__source"><span>Listing source</span>{hotelSourceUrl ? <a href={hotelSourceUrl} target="_blank" rel="noopener noreferrer">{hotelSourceName}<ArrowUpRight size={12} /></a> : <strong>{hotelSourceName}</strong>}</p>}
      {isHotel && hotelDetailsHref && <Link className="hotel-detail-link" href={hotelDetailsHref} data-testid={`link-hotel-details-button-${entry.id}`}>View hotel details <ArrowUpRight size={14} /></Link>}
      {isHotel && onFindHotel && <button type="button" className="button-primary hotel-directory-card__find" onClick={() => onFindHotel(entry)} disabled={!entry.position} data-testid={`button-find-hotel-${entry.id}`}><MapPin size={14} />Find my hotel</button>}
      {!isHotel && entry.category === 'Streets & neighborhoods' && onFindStreet && <button type="button" className="button-primary street-card__find" onClick={() => onFindStreet(entry)} disabled={!entry.position} data-testid={`button-find-street-${entry.id}`}><MapPin size={14} />Find my street</button>}
      {!isHotel && entry.category === 'Places to see' && onFindPlace && <button type="button" className="button-primary street-card__find" onClick={() => onFindPlace(entry)} disabled={!entry.position} data-testid={`button-find-place-${entry.id}`}><MapPin size={14} />Find my place</button>}
      {entry.station && <span className="station-pill"><Waves size={12} />{entry.station}</span>}
      {entry.officialSource && entry.link && entry.category === 'Places to see' && <div className="provider-offer-note" data-testid={`status-offers-${entry.id}`}><span className="mini-label">VISITOR DETAILS · CHECK WITH SOURCE</span><p>Check current ticket information and visitor details with <strong>{entry.officialSource}</strong>. This guide does not sell or hold tickets.</p></div>}
      {entry.link && <a className="card-link" href={entry.link} target="_blank" rel="noopener noreferrer" data-testid={`link-guide-${entry.id}`}>{entry.category === 'Hotels' ? `Official site · ${entry.officialSource ?? 'hotel information'}` : entry.category === 'Places to see' ? 'Check official visitor information' : 'Official / more details'} <ArrowUpRight size={13} /></a>}
      <button className="card-reviews-toggle" onClick={() => setReviewsOpen((value) => !value)} aria-expanded={reviewsOpen}><MessageCircle size={14} />Traveler notes{reviews.data?.total ? ` · ${reviews.data.total}` : ''}<span>{reviewsOpen ? 'Close' : 'Read or add'}</span></button>
      {reviewsOpen && <div className="place-reviews">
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
      </div>}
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
    <article className={`guide-card ${entry.imageUrl ? 'guide-card-with-photo' : ''}${isHotel ? ' hotel-directory-card' : isHorizontalPhotoCard ? ' guide-card--horizontal' : ''}`} style={{ animationDelay: `${(index % 6) * 45}ms` }} data-testid={`card-guide-${entry.id}`}>
      {isHorizontalPhotoCard ? <>
        <div className={isHotel ? 'hotel-directory-card__content' : 'guide-card--horizontal__content'}>{cardContent}</div>
        <aside className={isHotel ? 'hotel-directory-card__media' : 'guide-card--horizontal__media'}>
          {photoGallery || <div className={isHotel ? 'hotel-directory-card__photo-placeholder' : 'guide-card--horizontal__photo-placeholder'}><Icon size={34} /><span>{photoPlaceholderLabel}</span></div>}
        </aside>
      </> : <>{photoGallery}{cardContent}</>}
    </article>
  );
}

function ReviewPhoto({ objectPath }: { objectPath: string }) {
  const params = { objectPath };
  const photo = useGetReviewPhoto(params, { query: { queryKey: getGetReviewPhotoQueryKey(params) }, request: { credentials: 'include' } });
  if (photo.isError) return <span className="review-photo-skeleton">Photo unavailable</span>;
  return photo.data?.photoUrl
    ? <img className="review-photo" src={photo.data.photoUrl} alt="Traveler-submitted place note" />
    : <span className="review-photo-skeleton" aria-label="Loading traveler photo" />;
}
