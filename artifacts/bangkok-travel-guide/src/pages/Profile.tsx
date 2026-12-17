import { lazy, Suspense, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { ArrowRight, Bookmark, LogOut, MapPin, Settings2, X } from 'lucide-react';
import { useGetProfile, useListFavorites, useListMapSavedLocations, useRemoveFavorite, useRemoveMapSavedLocation, useSaveProfile, getGetProfileQueryKey, getListFavoritesQueryKey, getListMapSavedLocationsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { guideEntries } from '../data/guide';
import type { GuideCategory } from '../data/guide';
import { guideCoordinates } from '../data/coordinates';
import { openGoogleMapsLocation } from '../lib/google-maps-url';
import './Profile.dashboard.css';

const BangkokInteractiveMap = lazy(() => import('../components/BangkokInteractiveMap'));

const guideCategorySlugs: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'restaurants',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'markets',
  'Places to see': 'attractions',
};

export default function Profile({
  showProfileSummary = true,
  mapProvider = 'auto',
}: {
  showProfileSummary?: boolean;
  mapProvider?: 'auto' | 'mapbox';
}) {
  const { isLoaded, isSignedIn, user, openUserProfile, signOut } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const profile = useGetProfile({ query: { enabled: !!isSignedIn, queryKey: getGetProfileQueryKey() }, request: { credentials: 'include' } });
  const favorites = useListFavorites({ query: { enabled: !!isSignedIn, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const savedMapLocations = useListMapSavedLocations({ query: { enabled: !!isSignedIn, queryKey: getListMapSavedLocationsQueryKey() }, request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  const removeMapSavedLocation = useRemoveMapSavedLocation({ request: { credentials: 'include' } });
  const saveProfile = useSaveProfile({ request: { credentials: 'include' } });
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const savedIds = favorites.data?.favorites ?? [];
  const savedEntries = savedIds.map((favorite) => guideEntries.find((entry) => entry.id === favorite.placeId)).filter(Boolean);
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      await signOut({ redirectUrl: basePath || '/' });
      navigate('/');
    } catch {
      setSignOutError('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  function openGuideFavoriteOnMap(entry: NonNullable<(typeof savedEntries)[number]>) {
    const position = entry.position ?? guideCoordinates[entry.id];
    const searchQuery = [entry.name, entry.location, 'Bangkok', 'Thailand']
      .filter((part) => part && part !== 'Location not provided')
      .join(', ')
      .slice(0, 160);
    openGoogleMapsLocation({
      name: entry.name,
      address: entry.location,
      searchQuery,
      ...(position ? { position } : {}),
    });
  }

  function openMapSavedLocationOnMap(saved: NonNullable<typeof savedMapLocations.data>['locations'][number]) {
    const position: [number, number] = [saved.latitude, saved.longitude];
    openGoogleMapsLocation({
      name: saved.name,
      address: saved.address,
      searchQuery: [saved.name, saved.address].filter(Boolean).join(', ').slice(0, 160),
      position,
    });
  }

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Your corner of the city" title="A trip that feels like yours." intro="Sign in to see your saved places and trip plans."><SignInNudge>Sign in to open your private traveler profile.</SignInNudge></AppShell>;
  if (profile.isLoading) return <AppShell eyebrow="Your corner of the city" title="Welcome back."><LoadingPanel /></AppShell>;
  const saveName = () => {
    if (!displayName.trim()) return;
    saveProfile.mutate({ data: { displayName: displayName.trim(), avatarUrl: profile.data?.avatarUrl ?? undefined } }, {
      onSuccess: (data) => { queryClient.setQueryData(getGetProfileQueryKey(), data); setEditing(false); },
    });
  };

  return (
    <AppShell
      eyebrow={showProfileSummary ? '' : 'Bangkok guide'}
      title={showProfileSummary ? `Good to see you${profile.data?.displayName ? `, ${profile.data.displayName.split(' ')[0]}` : ''}.` : 'Guide'}
      intro={showProfileSummary ? 'Your saved corners, plans and community contributions live here.' : 'Explore Bangkok places and transit on the map. Your saved places stay private to your account.'}
      className={!showProfileSummary ? 'dashboard-polish' : undefined}
    >
      {showProfileSummary && <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-identity">
            {profile.data?.avatarUrl || user?.imageUrl ? <img className="profile-avatar" src={profile.data?.avatarUrl || user?.imageUrl || undefined} alt="" /> : <div className="profile-avatar initials">{(profile.data?.displayName || user?.firstName || 'B').slice(0, 1)}</div>}
            <div><span className="mini-label">TRAVELER PROFILE</span><h2 translate={profile.data?.displayName || user?.fullName ? 'no' : undefined}>{profile.data?.displayName || user?.fullName || 'Bangkok traveler'}</h2><p>{user?.primaryEmailAddress?.emailAddress}</p></div>
            {!editing && <button className="icon-button" aria-label="Edit profile" onClick={() => { setDisplayName(profile.data?.displayName || user?.fullName || ''); setEditing(true); }}><Settings2 size={17} /></button>}
          </div>
          {editing && <div className="inline-edit"><label>Display name<input value={displayName} maxLength={50} onChange={(event) => setDisplayName(event.target.value)} /></label><button className="button-primary" onClick={saveName} disabled={saveProfile.isPending}>{saveProfile.isPending ? 'Saving…' : 'Save profile'}</button><button className="text-button" onClick={() => setEditing(false)}>Cancel</button></div>}
          {saveProfile.isError && <p className="form-error">Your profile could not be saved. Please try again.</p>}
          {profile.isError && <ErrorPanel message="Your profile is not available right now." retry={() => profile.refetch()} />}
          <button className="text-button account-link" onClick={() => openUserProfile()}>Change password <ArrowRight size={14} /></button>
        </section>
      </div>}
      {!showProfileSummary && (
        <section className="profile-map-section" aria-label="Bangkok map">
          <Suspense fallback={<LoadingPanel label="Loading Bangkok map" />}>
            <BangkokInteractiveMap
              enableAddressSearch
              mapProvider={mapProvider}
              onOpenGuideCategory={(category) => navigate(`/guide/${guideCategorySlugs[category]}`)}
            />
          </Suspense>
        </section>
      )}
      <div className="profile-section-head"><div><span className="mini-label">SAVED PLACES</span><h2>Your saved places</h2></div><Link href="/">Browse the guide <ArrowRight size={15} /></Link></div>
      {favorites.isLoading || savedMapLocations.isLoading
        ? <LoadingPanel label="Loading saved places" />
        : favorites.isError || savedMapLocations.isError
          ? <ErrorPanel message="Saved places did not load." retry={() => { void favorites.refetch(); void savedMapLocations.refetch(); }} />
          : savedEntries.length || (savedMapLocations.data?.locations.length ?? 0) > 0
            ? <div className="saved-grid">
              {savedEntries.map((entry) => <div className="saved-place" key={entry!.id}>
                <button type="button" className="saved-place__open" onClick={() => openGuideFavoriteOnMap(entry!)} aria-label={`Open ${entry!.name} in Google Maps`} title="Open in Google Maps" data-testid={`button-open-saved-guide-${entry!.id}`}>
                  <Bookmark size={15} /><span><b>{entry!.name}</b><small>{entry!.location}</small></span>
                </button>
                <button
                  type="button"
                  className="saved-place__remove"
                  aria-label={`Remove ${entry!.name} from saved places`}
                  title="Remove from saved places"
                  onClick={() => removeFavorite.mutate({ placeId: entry!.id }, {
                    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getListFavoritesQueryKey() }); },
                  })}
                ><X size={16} /></button>
              </div>)}
              {(savedMapLocations.data?.locations ?? []).map((saved) => <div className="saved-place" key={`map-${saved.locationId}`}>
                <button type="button" className="saved-place__open" onClick={() => openMapSavedLocationOnMap(saved)} aria-label={`Open ${saved.name} in Google Maps`} title="Open in Google Maps" data-testid={`button-open-saved-map-location-${saved.locationId}`}>
                  <MapPin size={15} /><span><b>{saved.name}</b><small>{saved.address || saved.category}</small></span>
                </button>
                <button
                  type="button"
                  className="saved-place__remove"
                  aria-label={`Remove ${saved.name} from saved places`}
                  title="Remove from saved places"
                  onClick={() => removeMapSavedLocation.mutate({ locationId: saved.locationId }, {
                    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getListMapSavedLocationsQueryKey() }); },
                  })}
                ><X size={16} /></button>
              </div>)}
            </div>
            : <div className="empty-panel"><Bookmark size={20} /><h3>No saved places yet.</h3><p>Save hotels, restaurants and map locations from the guide.</p><Link className="button-secondary" href="/">Browse the guide <ArrowRight size={14} /></Link></div>}
      {showProfileSummary && (
        <section className="profile-signout-section" aria-label="Account">
          <div>
            <h2>Account</h2>
            <p>Sign out of your Bangkok Transit Guide account on this device.</p>
          </div>
          <button
            className="profile-signout-button"
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            aria-busy={signingOut}
            data-testid="button-profile-sign-out"
          >
            <LogOut size={16} aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
        </section>
      )}
    </AppShell>
  );
}
