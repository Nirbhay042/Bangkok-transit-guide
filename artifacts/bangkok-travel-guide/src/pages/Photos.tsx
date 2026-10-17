import { useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { ArrowLeft, ArrowRight, Camera, ImageOff, MapPin, Star, X } from 'lucide-react';
import {
  getGetReviewPhotoQueryKey,
  getListReviewPhotosQueryKey,
  useGetReviewPhoto,
  useListReviewPhotos,
} from '@workspace/api-client-react';
import type { ReviewPhotoGalleryItem } from '@workspace/api-client-react';
import { AppShell, LoadingPanel, SignInNudge } from '../components/AppShell';
import { guideEntries } from '../data/guide';
import { useLanguage } from '../i18n/LanguageProvider';

const PAGE_SIZE = 12;

export default function Photos() {
  const { isLoaded, isSignedIn } = useAuth();
  const [placeId, setPlaceId] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedPhoto, setSelectedPhoto] = useState<ReviewPhotoGalleryItem | null>(null);
  const params = useMemo(
    () => ({ ...(placeId ? { placeId } : {}), limit: PAGE_SIZE, offset }),
    [placeId, offset],
  );
  const gallery = useListReviewPhotos(params, {
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getListReviewPhotosQueryKey(params) },
    request: { credentials: 'include' },
  });
  const photos = gallery.data?.photos ?? [];
  const total = gallery.data?.total ?? 0;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedPlace = guideEntries.find((entry) => entry.id === placeId);
  const placeName = (id: string) => guideEntries.find((entry) => entry.id === id)?.name ?? 'Bangkok place';

  if (!isLoaded) return <div className="page-shell"><LoadingPanel label="Loading traveler photos" /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Traveler photos" title="Traveler photos" intro="Sign in to browse the traveler photo gallery."><SignInNudge>Sign in to see photos shared by travelers.</SignInNudge></AppShell>;

  return (
    <AppShell
      eyebrow="A city through traveler eyes"
      title="Bangkok, as it happened."
      intro="Real snapshots shared with traveler reviews. Browse the places, small moments and details people chose to remember."
    >
      <section className="photo-gallery" aria-label="Traveler review photos">
        <div className="photo-gallery-intro">
          <div className="photo-gallery-stamp"><Camera size={20} strokeWidth={1.5} /><span>FIELD<br />NOTES</span></div>
          <div className="photo-gallery-copy">
            <span className="mini-label">SHARED BY TRAVELERS</span>
            <p>Every image belongs to a real review. Pick a place to see what visitors noticed there.</p>
          </div>
          <label className="photo-place-filter">
            <span>PLACE</span>
            <select
              value={placeId}
              onChange={(event) => { setPlaceId(event.target.value); setOffset(0); }}
              aria-label="Filter photos by place"
              data-testid="select-photo-place"
            >
              <option value="">All places</option>
              {guideEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
        </div>

        {!gallery.isLoading && !gallery.isError && (
          <div className="photo-results-line" aria-live="polite" data-testid="photo-results-count">
            <span>{selectedPlace ? selectedPlace.name : 'Across the city'}</span>
            <span>{total.toLocaleString()} {total === 1 ? 'traveler photo' : 'traveler photos'}</span>
          </div>
        )}

        {gallery.isLoading ? (
          <div className="photo-grid" aria-label="Loading traveler photos" data-testid="photo-gallery-loading">
            {Array.from({ length: 6 }, (_, index) => <div key={index} className={`photo-skeleton photo-skeleton-${index % 3}`}><i /><span /><span /></div>)}
          </div>
        ) : gallery.isError ? (
          <div className="photo-state photo-error" role="alert" data-testid="photo-gallery-error">
            <ImageOff size={25} />
            <span className="mini-label">GALLERY ERROR</span>
            <h2>Could not load photos.</h2>
            <p>Try again. Your selected place will stay the same.</p>
            <button className="button-primary" type="button" onClick={() => gallery.refetch()} data-testid="button-retry-photos">Try again <ArrowRight size={14} /></button>
          </div>
        ) : photos.length === 0 ? (
          <div className="photo-state" data-testid="photo-gallery-empty">
            <Camera size={25} />
            <span className="mini-label">NO PHOTOS HERE YET</span>
            <h2>{placeId ? 'No traveler photos for this place yet.' : 'No traveler photos yet.'}</h2>
            <p>{placeId ? 'Choose another place to see its traveler photos.' : 'Photos appear here when travelers add them to reviews.'}</p>
            {placeId && <button type="button" className="button-secondary" onClick={() => { setPlaceId(''); setOffset(0); }} data-testid="button-clear-photo-place">See every place</button>}
          </div>
        ) : (
          <>
            <div className="photo-grid" data-testid="photo-gallery-grid">
              {photos.map((photo, index) => (
                <PhotoCard key={photo.id} photo={photo} index={index} placeName={placeName(photo.placeId)} onOpen={() => setSelectedPhoto(photo)} />
              ))}
            </div>
            <nav className="photo-pagination" aria-label="Photo gallery pages">
              <span className="photo-page-note">PAGE {String(currentPage).padStart(2, '0')} <i /> {String(pageCount).padStart(2, '0')}</span>
              <div>
                <button type="button" className="button-secondary" onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0} aria-label="Previous photos" data-testid="button-photos-previous"><ArrowLeft size={14} /> Previous</button>
                <button type="button" className="button-secondary" onClick={() => setOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total} aria-label="Next photos" data-testid="button-photos-next">Next <ArrowRight size={14} /></button>
              </div>
            </nav>
          </>
        )}
      </section>
      {selectedPhoto && <PhotoLightbox photo={selectedPhoto} placeName={placeName(selectedPhoto.placeId)} onClose={() => setSelectedPhoto(null)} />}
    </AppShell>
  );
}

function PhotoCard({ photo, index, placeName, onOpen }: { photo: ReviewPhotoGalleryItem; index: number; placeName: string; onOpen: () => void }) {
  const { locale } = useLanguage();
  const photoParams = { objectPath: photo.photoPath };
  const resolved = useGetReviewPhoto(photoParams, {
    query: { queryKey: getGetReviewPhotoQueryKey(photoParams) },
    request: { credentials: 'include' },
  });
  const date = new Date(photo.createdAt);
  return (
    <article className={`photo-card photo-card-${index % 5}`} data-testid={`photo-card-${photo.id}`}>
      <button type="button" className="photo-image-button" onClick={onOpen} aria-label={`Open traveler photo from ${placeName}`} data-testid={`button-open-photo-${photo.id}`}>
        {resolved.data?.photoUrl ? <img src={resolved.data.photoUrl} alt={`Traveler photo from ${placeName}`} loading={index > 3 ? 'lazy' : 'eager'} /> : resolved.isError ? <span className="photo-unavailable"><ImageOff size={20} />Photo unavailable</span> : <span className="photo-image-loading" aria-label="Loading traveler photo" />}
        <span className="photo-image-open">View review <ArrowRight size={13} /></span>
      </button>
      <div className="photo-card-caption">
        <div className="photo-place-line"><MapPin size={12} /><strong>{placeName}</strong></div>
        <div className="photo-review-stars" aria-label={`${photo.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, star) => <Star key={star} size={11} fill={star < photo.rating ? 'currentColor' : 'none'} />)}</div>
        <p translate="no">{photo.body}</p>
        <div className="photo-author-line"><span className="avatar-initial">{photo.authorName.slice(0, 1).toUpperCase()}</span><b translate="no">{photo.authorName}</b><time>{date.toLocaleDateString(locale, { month: 'short', year: 'numeric' })}</time></div>
      </div>
    </article>
  );
}

function PhotoLightbox({ photo, placeName, onClose }: { photo: ReviewPhotoGalleryItem; placeName: string; onClose: () => void }) {
  const { locale } = useLanguage();
  const photoParams = { objectPath: photo.photoPath };
  const resolved = useGetReviewPhoto(photoParams, {
    query: { queryKey: getGetReviewPhotoQueryKey(photoParams) },
    request: { credentials: 'include' },
  });
  return (
    <div className="photo-lightbox" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} data-testid={`photo-lightbox-${photo.id}`}>
      <section className="photo-lightbox-panel" role="dialog" aria-modal="true" aria-label={`Traveler review photo at ${placeName}`}>
        <button className="photo-lightbox-close" type="button" onClick={onClose} aria-label="Close photo" data-testid="button-close-photo"><X size={19} /></button>
        <div className="photo-lightbox-image">
          {resolved.data?.photoUrl ? <img src={resolved.data.photoUrl} alt={`Traveler photo from ${placeName}`} /> : <span className="photo-image-loading" />}
        </div>
        <div className="photo-lightbox-review">
          <span className="mini-label">A TRAVELER’S NOTE</span>
          <h2>{placeName}</h2>
          <div className="photo-review-stars" aria-label={`${photo.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, star) => <Star key={star} size={12} fill={star < photo.rating ? 'currentColor' : 'none'} />)}</div>
          <blockquote translate="no">{photo.body}</blockquote>
          <div className="photo-author-line"><span className="avatar-initial">{photo.authorName.slice(0, 1).toUpperCase()}</span><b translate="no">{photo.authorName}</b><time>{new Date(photo.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</time></div>
        </div>
      </section>
    </div>
  );
}
