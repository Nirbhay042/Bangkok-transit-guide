import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth, useClerk, useUser } from '@clerk/react';
import { ArrowRight, Bookmark, Map, MapPin, Medal, Settings2, Sparkles, X } from 'lucide-react';
import { useGetPoints, useGetProfile, useListFavorites, useListMapSavedLocations, useListTrips, useRemoveFavorite, useRemoveMapSavedLocation, useSaveProfile, getGetProfileQueryKey, getGetPointsQueryKey, getListFavoritesQueryKey, getListMapSavedLocationsQueryKey, getListTripsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { guideEntries } from '../data/guide';
import type { GuideCategory } from '../data/guide';
import { guideCoordinates } from '../data/coordinates';
import { queueSavedPlaceMapFocus } from '../lib/saved-place-map-handoff';
import BangkokInteractiveMap from '../components/BangkokInteractiveMap';
import './Profile.dashboard.css';

const guideCategorySlugs: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'food',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'streets',
  'Places to see': 'places',
};

export default function Profile({ showProfileSummary = true }: { showProfileSummary?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const profile = useGetProfile({ query: { enabled: !!isSignedIn, queryKey: getGetProfileQueryKey() }, request: { credentials: 'include' } });
  const points = useGetPoints({ query: { enabled: !!isSignedIn && showProfileSummary, queryKey: getGetPointsQueryKey() }, request: { credentials: 'include' } });
  const favorites = useListFavorites({ query: { enabled: !!isSignedIn, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const savedMapLocations = useListMapSavedLocations({ query: { enabled: !!isSignedIn, queryKey: getListMapSavedLocationsQueryKey() }, request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  const removeMapSavedLocation = useRemoveMapSavedLocation({ request: { credentials: 'include' } });
  const trips = useListTrips({ query: { enabled: !!isSignedIn && !showProfileSummary, queryKey: getListTripsQueryKey() }, request: { credentials: 'include' } });
  const saveProfile = useSaveProfile({ request: { credentials: 'include' } });
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const savedIds = favorites.data?.favorites ?? [];
  const savedEntries = savedIds.map((favorite) => guideEntries.find((entry) => entry.id === favorite.placeId)).filter(Boolean);

  function openGuideFavoriteOnMap(entry: NonNullable<(typeof savedEntries)[number]>) {
    const position = entry.position ?? guideCoordinates[entry.id];
    const searchQuery = [entry.name, entry.location, 'Bangkok', 'Thailand']
      .filter((part) => part && part !== 'Location not provided')
      .join(', ')
      .slice(0, 160);
    if (queueSavedPlaceMapFocus({
      id: entry.id,
      name: entry.name,
      address: entry.location,
      category: entry.category,
      searchQuery,
      ...(position ? { position } : {}),
    })) navigate('/dashboard');
  }

  function openMapSavedLocationOnMap(saved: NonNullable<typeof savedMapLocations.data>['locations'][number]) {
    if (queueSavedPlaceMapFocus({
      id: saved.locationId,
      name: saved.name,
      address: saved.address,
      category: saved.category,
      searchQuery: [saved.name, saved.address, 'Bangkok', 'Thailand'].filter(Boolean).join(', ').slice(0, 160),
      position: [saved.latitude, saved.longitude],
    })) navigate('/dashboard');
  }

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Your corner of the city" title="A trip that feels like yours." intro="Sign in to see your saved places, trip plans and traveler points."><SignInNudge>Sign in to open your private traveler profile.</SignInNudge></AppShell>;
  if (profile.isLoading) return <AppShell eyebrow="Your corner of the city" title="Welcome back."><LoadingPanel /></AppShell>;
  const saveName = () => {
    if (!displayName.trim()) return;
    saveProfile.mutate({ data: { displayName: displayName.trim(), avatarUrl: profile.data?.avatarUrl ?? null } }, {
      onSuccess: (data) => { queryClient.setQueryData(getGetProfileQueryKey(), data); setEditing(false); },
    });
  };

  return (
    <AppShell eyebrow="Your Bangkok, kept together" title={`Good to see you${profile.data?.displayName ? `, ${profile.data.displayName.split(' ')[0]}` : ''}.`} intro="Your saved corners, plans and community contributions live here." className={!showProfileSummary ? 'dashboard-polish' : undefined}>
      {showProfileSummary && <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-identity">
            {profile.data?.avatarUrl || user?.imageUrl ? <img className="profile-avatar" src={profile.data?.avatarUrl || user?.imageUrl} alt="" /> : <div className="profile-avatar initials">{(profile.data?.displayName || user?.firstName || 'B').slice(0, 1)}</div>}
            <div><span className="mini-label">TRAVELER PROFILE</span><h2 translate={profile.data?.displayName || user?.fullName ? 'no' : undefined}>{profile.data?.displayName || user?.fullName || 'Bangkok traveler'}</h2><p>{user?.primaryEmailAddress?.emailAddress}</p></div>
            {!editing && <button className="icon-button" aria-label="Edit profile" onClick={() => { setDisplayName(profile.data?.displayName || user?.fullName || ''); setEditing(true); }}><Settings2 size={17} /></button>}
          </div>
          {editing && <div className="inline-edit"><label>Display name<input value={displayName} maxLength={50} onChange={(event) => setDisplayName(event.target.value)} /></label><button className="button-primary" onClick={saveName} disabled={saveProfile.isPending}>{saveProfile.isPending ? 'Saving…' : 'Save profile'}</button><button className="text-button" onClick={() => setEditing(false)}>Cancel</button></div>}
          {saveProfile.isError && <p className="form-error">Your profile could not be saved. Please try again.</p>}
          {profile.isError && <ErrorPanel message="Your profile is not available right now." retry={() => profile.refetch()} />}
          <button className="text-button account-link" onClick={() => openUserProfile()}>Account & security settings <ArrowRight size={14} /></button>
        </section>
        <section className="points-card">
          <div className="points-top"><div className="points-icon"><Medal size={20} /></div><span className="mini-label">TRAVELER POINTS</span></div>
          <strong className="points-total">{points.data?.balance ?? '—'}</strong><p>Share helpful local notes to earn points.</p>
          <small>Non-cash points: 10 per review, 3 per discussion, 2 per reply. No cash value.</small>
          <div className="points-activity">{(points.data?.events ?? []).slice(0, 3).map((event) => <div key={event.id}><span><b>+{event.points}</b> {event.reason}</span><time>{new Date(event.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time></div>)}</div>
        </section>
      </div>}
      {!showProfileSummary && (
        <>
          <section className="profile-map-section" aria-labelledby="dashboard-map-title">
            <div className="profile-section-head profile-map-heading">
              <div>
                <span className="mini-label">BANGKOK MAP</span>
                <h2 id="dashboard-map-title">Search a place, street or address</h2>
                <p>Enter at least 3 characters for a place, street or address. Select an OpenStreetMap result to show its coordinates.</p>
              </div>
            </div>
            <BangkokInteractiveMap
              enableAddressSearch
              onOpenGuideCategory={(category) => navigate(`/guide/${guideCategorySlugs[category]}`)}
            />
          </section>
          <div className="profile-section-head"><div><span className="mini-label">YOUR TRIPS</span><h2>Your trips</h2></div><Link href="/trips">All trips <ArrowRight size={15} /></Link></div>
          {trips.isLoading ? <LoadingPanel label="Loading your trip plans" /> : trips.isError ? <ErrorPanel message="Your trips are taking a moment to load." retry={() => trips.refetch()} /> : (trips.data?.trips.length ?? 0) > 0 ? <div className="trip-preview-list">{trips.data?.trips.slice(0, 2).map((trip) => <Link key={trip.id} href={`/trips/${trip.id}`}><Map size={17} /><span><b>{trip.title}</b><small>{trip.days.length} days · {trip.days.reduce((count, day) => count + day.stops.length, 0)} stops</small></span><ArrowRight size={15} /></Link>)}</div> : <div className="empty-panel compact"><Sparkles size={18} /><span>Create an itinerary from scratch or generate one from your interests.</span><Link href="/trips">Plan a trip <ArrowRight size={14} /></Link></div>}
        </>
      )}
      <div className="profile-section-head"><div><span className="mini-label">SAVED PLACES</span><h2>Your saved places</h2></div><Link href="/">Browse the guide <ArrowRight size={15} /></Link></div>
      {favorites.isLoading || savedMapLocations.isLoading
        ? <LoadingPanel label="Loading saved places" />
        : favorites.isError || savedMapLocations.isError
          ? <ErrorPanel message="Saved places did not load." retry={() => { void favorites.refetch(); void savedMapLocations.refetch(); }} />
          : savedEntries.length || (savedMapLocations.data?.locations.length ?? 0) > 0
            ? <div className="saved-grid">
              {savedEntries.map((entry) => <div className="saved-place" key={entry!.id}>
                <button type="button" className="saved-place__open" onClick={() => openGuideFavoriteOnMap(entry!)}>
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
                <button type="button" className="saved-place__open" onClick={() => openMapSavedLocationOnMap(saved)}>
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
    </AppShell>
  );
}
