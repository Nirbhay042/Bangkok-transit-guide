import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { ArrowLeft, ArrowRight, Camera, Heart, ImageOff, MapPin, MoreHorizontal, Star, Trash2, X } from 'lucide-react';
import {
  getGetReviewPhotoQueryKey,
  getListTravelerPhotosQueryKey,
  useCreateTravelerPhoto,
  useDeleteTravelerPhoto,
  useGetReviewPhoto,
  useListTravelerPhotos,
  useRequestReviewPhotoUpload,
  useToggleTravelerPhotoLike,
} from '@workspace/api-client-react';
import type { TravelerPhoto } from '@workspace/api-client-react';
import { AppShell, LoadingPanel } from '../components/AppShell';
import { guideEntries } from '../data/guide';
import { useLanguage } from '../i18n/LanguageProvider';

const PAGE_SIZE = 12;

export default function Photos() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const [placeId, setPlaceId] = useState('');
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors.at(-1);
  const [selectedPhoto, setSelectedPhoto] = useState<TravelerPhoto | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showCaption, setShowCaption] = useState(false);
  const [uploadPlaceId, setUploadPlaceId] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadMessage, setUploadMessage] = useState('');
  const [likeError, setLikeError] = useState(false);
  const [openPhotoMenuId, setOpenPhotoMenuId] = useState<string | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<TravelerPhoto | null>(null);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadUrl = useRequestReviewPhotoUpload({ request: { credentials: 'include' } });
  const createPhoto = useCreateTravelerPhoto({ request: { credentials: 'include' } });
  const deletePhoto = useDeleteTravelerPhoto({ request: { credentials: 'include' } });
  const toggleLike = useToggleTravelerPhotoLike({ request: { credentials: 'include' } });
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : null, [file]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const params = useMemo(
    () => ({ ...(placeId ? { placeId } : {}), limit: PAGE_SIZE, cursor }),
    [placeId, cursor],
  );
  const gallery = useListTravelerPhotos(params, {
    query: {
      enabled: isLoaded,
      queryKey: [...getListTravelerPhotosQueryKey(params), userId ?? 'guest'],
      refetchOnMount: 'always',
    },
    request: { credentials: 'include' },
  });
  const photos = gallery.data?.photos ?? [];
  const total = gallery.data?.total ?? 0;
  const currentPage = cursors.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedPlace = guideEntries.find((entry) => entry.id === placeId);
  const placeName = (id: string) => guideEntries.find((entry) => entry.id === id)?.name ?? 'Bangkok place';

  if (!isLoaded) return <div className="page-shell"><LoadingPanel label="Loading traveler photos" /></div>;

  function requireSignIn() {
    navigate(`/sign-in?redirect_url=${encodeURIComponent('/photos')}`);
  }

  async function submitMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError('');
    if (!isSignedIn) {
      requireSignIn();
      return;
    }
    if (!file || !uploadPlaceId) {
      setUploadError('Choose a photo and a place to publish it.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setUploadError('Choose a JPG, PNG or WebP photo under 10 MB.');
      return;
    }

    setUploading(true);
    try {
      const signed = await uploadUrl.mutateAsync({
        data: {
          fileName: file.name.slice(0, 180),
          contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
          size: file.size,
        },
      });
      const response = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!response.ok) throw new Error('Upload failed');
      await createPhoto.mutateAsync({
        data: {
          placeId: uploadPlaceId,
          photoPath: signed.objectPath,
          ...(caption.trim() ? { caption: caption.trim() } : {}),
        },
      });
      setCursors([undefined]);
      await queryClient.invalidateQueries({ queryKey: getListTravelerPhotosQueryKey() });
      setShowUpload(false);
      setUploadPlaceId('');
      setCaption('');
      setShowCaption(false);
      setFile(null);
      setUploadError('');
      setUploadMessage('Photo added to Shared by travelers.');
      if (fileInput.current) fileInput.current.value = '';
    } catch {
      setUploadError('The photo could not be published. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  function handleLike(photoKey: string) {
    setLikeError(false);
    if (!isSignedIn) {
      requireSignIn();
      return;
    }
    toggleLike.mutate(
      { photoKey },
      {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getListTravelerPhotosQueryKey() }),
        onError: () => setLikeError(true),
      },
    );
  }

  async function confirmPhotoDelete() {
    if (!photoToDelete || deletingPhotoId) return;
    const target = photoToDelete;
    setDeleteError('');
    setDeletingPhotoId(target.id);
    try {
      await deletePhoto.mutateAsync({ photoKey: target.id });
      if (photos.length === 1 && cursors.length > 1) {
        setCursors((pages) => pages.slice(0, -1));
      }
      await queryClient.invalidateQueries({ queryKey: getListTravelerPhotosQueryKey() });
      if (selectedPhoto?.id === target.id) setSelectedPhoto(null);
      setPhotoToDelete(null);
    } catch {
      setDeleteError('The photo could not be deleted. Please try again.');
    } finally {
      setDeletingPhotoId(null);
    }
  }

  return (
    <AppShell
      className="traveler-photos-page"
      eyebrow="A city through traveler eyes"
      title="Bangkok, as it happened."
      intro="Browse Bangkok photos shared by travelers, or add a memory from your own trip."
    >
      <section className="photo-gallery" aria-label="Traveler review photos">
        <div className="photo-gallery-intro">
          <div className="photo-gallery-stamp"><Camera size={20} strokeWidth={1.5} /><span>FIELD<br />NOTES</span></div>
          <div className="photo-gallery-copy">
            <span className="mini-label">SHARED BY TRAVELERS</span>
            <p>Anyone can browse these photos. Choose a place to see memories from that part of Bangkok.</p>
          </div>
          <div className="photo-gallery-controls">
            <button
              type="button"
              className="button-primary photo-upload-trigger"
              onClick={() => { setUploadMessage(''); isSignedIn ? setShowUpload((value) => !value) : requireSignIn(); }}
              data-testid="button-upload-memory"
            >
              <Camera size={16} /> Upload your memory
            </button>
            <label className="photo-place-filter">
              <span>PLACE</span>
              <select
                value={placeId}
                onChange={(event) => { setPlaceId(event.target.value); setCursors([undefined]); setOpenPhotoMenuId(null); }}
                aria-label="Filter photos by place"
                data-testid="select-photo-place"
              >
                <option value="">All places</option>
                {guideEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          </div>
        </div>

        {uploadMessage && <p className="photo-upload-success" role="status">{uploadMessage}</p>}
        {showUpload && (
          <form className="memory-upload-form" onSubmit={submitMemory} data-testid="form-upload-memory">
            <div className="memory-upload-heading">
              <div><h2>Share a Bangkok moment.</h2><p>This photo will be visible to everyone in Shared by travelers.</p></div>
              <button type="button" className="text-button" onClick={() => { setShowUpload(false); setShowCaption(false); setUploadError(''); }}>Cancel</button>
            </div>
            <label className="memory-upload-field">
              <span>Place <b aria-hidden="true">*</b></span>
              <select required value={uploadPlaceId} onChange={(event) => setUploadPlaceId(event.target.value)} data-testid="select-memory-place">
                <option value="">Choose a place</option>
                {guideEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.category}</option>)}
              </select>
            </label>
            <label className="memory-upload-field">
              <span>Photo <b aria-hidden="true">*</b></span>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                data-testid="input-memory-photo"
              />
              <small>JPG, PNG or WebP · up to 10 MB</small>
            </label>
            {previewUrl && <img className="memory-upload-preview" src={previewUrl} alt="Selected Bangkok memory preview" draggable={false} />}
            <button
              type="button"
              className="memory-caption-toggle"
              aria-expanded={showCaption}
              onClick={() => setShowCaption((value) => !value)}
              data-testid="button-toggle-memory-caption"
            >
              {showCaption ? 'Hide caption' : 'Caption (optional)'}
            </button>
            {showCaption && (
              <label className="memory-upload-field memory-caption-field">
                <span>Caption (optional)</span>
                <textarea value={caption} maxLength={500} rows={2} onChange={(event) => setCaption(event.target.value)} placeholder="Add a short caption" data-testid="input-memory-caption" />
              </label>
            )}
            {uploadError && <p className="form-error" role="alert" data-testid="error-memory-upload">{uploadError}</p>}
            <button className="button-primary" type="submit" disabled={uploading} data-testid="button-publish-memory">
              {uploading ? 'Publishing…' : 'Publish photo'} <ArrowRight size={15} />
            </button>
          </form>
        )}

        {!gallery.isLoading && !gallery.isError && (
          <div className="photo-results-line" aria-live="polite" data-testid="photo-results-count">
            <span>{selectedPlace ? selectedPlace.name : 'Across the city'}</span>
            <span>{total.toLocaleString()} <span>{total === 1 ? 'traveler photo' : 'traveler photos'}</span></span>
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
            <p>{placeId ? 'Choose another place to see its traveler photos.' : 'Travelers can upload a memory and attach it to a place.'}</p>
            {cursors.length > 1 && <button type="button" className="button-secondary" onClick={() => setCursors((pages) => pages.slice(0, -1))}><ArrowLeft size={14} /> Previous photos</button>}
            {placeId && <button type="button" className="button-secondary" onClick={() => { setPlaceId(''); setCursors([undefined]); }} data-testid="button-clear-photo-place">See every place</button>}
          </div>
        ) : (
          <>
            <div className="photo-grid" data-testid="photo-gallery-grid">
              {photos.map((photo, index) => (
                <PhotoCard
                  key={photo.id}
                  photo={photo}
                  index={index}
                  placeName={placeName(photo.placeId)}
                  isSignedIn={Boolean(isSignedIn)}
                  isLikePending={toggleLike.isPending && toggleLike.variables?.photoKey === photo.id}
                  canDelete={photo.source === 'memory' && photo.isMine}
                  isMenuOpen={openPhotoMenuId === photo.id}
                  onLike={() => handleLike(photo.id)}
                  onOpen={() => { setSelectedPhoto(photo); setOpenPhotoMenuId(null); }}
                  onToggleMenu={() => setOpenPhotoMenuId((current) => current === photo.id ? null : photo.id)}
                  onRequestDelete={() => { setOpenPhotoMenuId(null); setDeleteError(''); setPhotoToDelete(photo); }}
                />
              ))}
            </div>
            <nav className="photo-pagination" aria-label="Photo gallery pages">
              <span className="photo-page-note">PAGE {String(currentPage).padStart(2, '0')} <i /> {String(pageCount).padStart(2, '0')}</span>
              <div>
                <button type="button" className="button-secondary" onClick={() => setCursors((pages) => pages.slice(0, -1))} disabled={cursors.length === 1 || gallery.isFetching} aria-label="Previous photos" data-testid="button-photos-previous"><ArrowLeft size={14} /> Previous</button>
                <button type="button" className="button-secondary" onClick={() => { if (gallery.data?.nextCursor) setCursors((pages) => [...pages, gallery.data.nextCursor!]); }} disabled={!gallery.data?.nextCursor || gallery.isFetching} aria-label="Next photos" data-testid="button-photos-next">Next <ArrowRight size={14} /></button>
              </div>
            </nav>
          </>
        )}
        {likeError && <p className="form-error" role="alert">Your like could not be saved. Please try again.</p>}
      </section>
      {selectedPhoto && (
        <PhotoLightbox
          photo={selectedPhoto}
          placeName={placeName(selectedPhoto.placeId)}
          isSignedIn={Boolean(isSignedIn)}
          isLikePending={toggleLike.isPending && toggleLike.variables?.photoKey === selectedPhoto.id}
          onLike={() => handleLike(selectedPhoto.id)}
          onClose={() => setSelectedPhoto(null)}
        />
      )}
      {photoToDelete && (
        <div
          className="photo-delete-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletingPhotoId) setPhotoToDelete(null);
          }}
        >
          <section
            className="photo-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="photo-delete-title"
            aria-describedby="photo-delete-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !deletingPhotoId) setPhotoToDelete(null);
            }}
          >
            <span className="mini-label">{placeName(photoToDelete.placeId)}</span>
            <h2 id="photo-delete-title">Delete this photo?</h2>
            <p id="photo-delete-description">This will permanently remove this photo, its likes, and its stored image.</p>
            {deleteError && <p className="photo-delete-error" role="alert">{deleteError}</p>}
            <div className="photo-delete-actions">
              <button
                type="button"
                className="button-secondary"
                disabled={Boolean(deletingPhotoId)}
                onClick={() => setPhotoToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="photo-delete-confirm"
                disabled={Boolean(deletingPhotoId)}
                onClick={confirmPhotoDelete}
              >
                <Trash2 size={15} />
                {deletingPhotoId ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}

function LikeButton({ photo, isSignedIn, isPending, onLike, overlay = false }: { photo: TravelerPhoto; isSignedIn: boolean; isPending: boolean; onLike: () => void; overlay?: boolean }) {
  return (
    <button
      type="button"
      className={`photo-like-button${photo.likedByMe ? ' liked' : ''}${overlay ? ' photo-like-button-overlay' : ''}`}
      aria-pressed={photo.likedByMe}
      aria-label={isSignedIn ? `${photo.likedByMe ? 'Unlike' : 'Like'} photo${photo.likedByMe ? `, ${photo.likesCount} likes` : ''}` : 'Sign in to like this photo'}
      onClick={onLike}
      disabled={isPending}
      data-testid={`button-like-photo-${photo.id}`}
    >
      <Heart size={16} fill={photo.likedByMe ? 'currentColor' : 'none'} />
      {photo.likedByMe && <span>{photo.likesCount}{!overlay && <> <span>{photo.likesCount === 1 ? 'like' : 'likes'}</span></>}</span>}
      {!isSignedIn && !overlay && <small>Sign in to like</small>}
    </button>
  );
}

function PhotoCard({ photo, index, placeName, isSignedIn, isLikePending, canDelete, isMenuOpen, onLike, onOpen, onToggleMenu, onRequestDelete }: { photo: TravelerPhoto; index: number; placeName: string; isSignedIn: boolean; isLikePending: boolean; canDelete: boolean; isMenuOpen: boolean; onLike: () => void; onOpen: () => void; onToggleMenu: () => void; onRequestDelete: () => void }) {
  const photoParams = { objectPath: photo.photoPath };
  const resolved = useGetReviewPhoto(photoParams, {
    query: { queryKey: getGetReviewPhotoQueryKey(photoParams) },
    request: { credentials: 'include' },
  });
  return (
    <article className={`photo-card photo-card-${index % 5}${isMenuOpen ? ' photo-card-menu-open' : ''}`} data-testid={`photo-card-${photo.id}`}>
      <div className="photo-image-wrap">
        <button type="button" className="photo-image-button" onClick={onOpen} onContextMenu={(event) => event.preventDefault()} aria-label={`Open traveler photo from ${placeName}`} data-testid={`button-open-photo-${photo.id}`}>
          {resolved.data?.photoUrl ? <img src={resolved.data.photoUrl} alt={`Traveler photo from ${placeName}`} loading={index > 3 ? 'lazy' : 'eager'} draggable={false} onDragStart={(event) => event.preventDefault()} /> : resolved.isError ? <span className="photo-unavailable"><ImageOff size={20} />Photo unavailable</span> : <span className="photo-image-loading" aria-label="Loading traveler photo" />}
        </button>
        <span className="photo-location-badge"><MapPin size={13} /><strong>{placeName}</strong></span>
        <LikeButton photo={photo} isSignedIn={isSignedIn} isPending={isLikePending} onLike={onLike} overlay />
        {canDelete && (
          <>
            <button
              type="button"
              className="photo-menu-trigger"
              aria-label="More photo options"
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              onClick={onToggleMenu}
              data-testid={`button-photo-menu-${photo.id}`}
            >
              <MoreHorizontal size={19} />
            </button>
            {isMenuOpen && (
              <div className="photo-card-menu" role="menu">
                <button type="button" role="menuitem" onClick={onRequestDelete} data-testid={`button-delete-photo-${photo.id}`}>
                  <Trash2 size={15} />
                  Delete photo
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="photo-card-caption">
        <div className="photo-card-identity">
          <span className="avatar-initial">{photo.authorName.slice(0, 1).toUpperCase()}</span>
          <b translate="no">{photo.authorName}</b>
        </div>
        {photo.body && <p translate="no">{photo.body}</p>}
      </div>
    </article>
  );
}

function PhotoLightbox({ photo, placeName, isSignedIn, isLikePending, onLike, onClose }: { photo: TravelerPhoto; placeName: string; isSignedIn: boolean; isLikePending: boolean; onLike: () => void; onClose: () => void }) {
  const { locale } = useLanguage();
  const photoParams = { objectPath: photo.photoPath };
  const resolved = useGetReviewPhoto(photoParams, {
    query: { queryKey: getGetReviewPhotoQueryKey(photoParams) },
    request: { credentials: 'include' },
  });
  return (
    <div className="photo-lightbox" role="presentation" onContextMenu={(event) => event.preventDefault()} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} data-testid={`photo-lightbox-${photo.id}`}>
      <section className="photo-lightbox-panel" role="dialog" aria-modal="true" aria-label={`Traveler review photo at ${placeName}`}>
        <button className="photo-lightbox-close" type="button" onClick={onClose} aria-label="Close photo" data-testid="button-close-photo"><X size={19} /></button>
        <div className="photo-lightbox-image">
          {resolved.data?.photoUrl ? <img src={resolved.data.photoUrl} alt={`Traveler photo from ${placeName}`} draggable={false} onDragStart={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()} /> : <span className="photo-image-loading" />}
        </div>
        <div className="photo-lightbox-review">
          <span className="mini-label">A TRAVELER’S NOTE</span>
          <h2>{placeName}</h2>
          {photo.rating !== null && <div className="photo-review-stars" aria-label={`${photo.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, star) => <Star key={star} size={12} fill={star < photo.rating! ? 'currentColor' : 'none'} />)}</div>}
          {photo.body && <blockquote translate="no">{photo.body}</blockquote>}
          <div className="photo-author-line"><span className="avatar-initial">{photo.authorName.slice(0, 1).toUpperCase()}</span><b translate="no">{photo.authorName}</b><time>{new Date(photo.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</time></div>
          <LikeButton photo={photo} isSignedIn={isSignedIn} isPending={isLikePending} onLike={onLike} />
        </div>
      </section>
    </div>
  );
}
