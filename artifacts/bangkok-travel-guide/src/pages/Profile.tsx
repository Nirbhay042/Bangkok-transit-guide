import { useState } from 'react';
import { Link } from 'wouter';
import { useAuth, useClerk, useUser } from '@clerk/react';
import { ArrowRight, Bookmark, Map, Medal, Settings2, Sparkles } from 'lucide-react';
import { useGetPoints, useGetProfile, useListFavorites, useListTrips, useSaveProfile, getGetProfileQueryKey, getGetPointsQueryKey, getListFavoritesQueryKey, getListTripsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { guideEntries } from '../data/guide';

export default function Profile() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const queryClient = useQueryClient();
  const profile = useGetProfile({ query: { enabled: !!isSignedIn, queryKey: getGetProfileQueryKey() }, request: { credentials: 'include' } });
  const points = useGetPoints({ query: { enabled: !!isSignedIn, queryKey: getGetPointsQueryKey() }, request: { credentials: 'include' } });
  const favorites = useListFavorites({ query: { enabled: !!isSignedIn, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const trips = useListTrips({ query: { enabled: !!isSignedIn, queryKey: getListTripsQueryKey() }, request: { credentials: 'include' } });
  const saveProfile = useSaveProfile({ request: { credentials: 'include' } });
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const savedIds = favorites.data?.favorites ?? [];
  const savedEntries = savedIds.map((favorite) => guideEntries.find((entry) => entry.id === favorite.placeId)).filter(Boolean);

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
    <AppShell eyebrow="Your Bangkok, kept together" title={`Good to see you${profile.data?.displayName ? `, ${profile.data.displayName.split(' ')[0]}` : ''}.`} intro="Your saved corners, plans and community contributions live here.">
      <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-identity">
            {profile.data?.avatarUrl || user?.imageUrl ? <img className="profile-avatar" src={profile.data?.avatarUrl || user?.imageUrl} alt="" /> : <div className="profile-avatar initials">{(profile.data?.displayName || user?.firstName || 'B').slice(0, 1)}</div>}
            <div><span className="mini-label">TRAVELER PROFILE</span><h2>{profile.data?.displayName || user?.fullName || 'Bangkok traveler'}</h2><p>{user?.primaryEmailAddress?.emailAddress}</p></div>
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
      </div>
      <div className="profile-section-head"><div><span className="mini-label">YOUR FIELD NOTES</span><h2>Saved for later</h2></div><Link href="/">Explore the guide <ArrowRight size={15} /></Link></div>
      {favorites.isLoading ? <LoadingPanel label="Finding your saved places" /> : favorites.isError ? <ErrorPanel message="Saved places did not load." retry={() => favorites.refetch()} /> : savedEntries.length ? <div className="saved-grid">{savedEntries.map((entry) => <Link className="saved-place" key={entry!.id} href="/"><Bookmark size={15} /><span><b>{entry!.name}</b><small>{entry!.location}</small></span><ArrowRight size={14} /></Link>)}</div> : <div className="empty-panel"><Bookmark size={20} /><h3>Your map starts with one place.</h3><p>Save a hotel, a plate of pad thai or a station note from the guide.</p><Link className="button-secondary" href="/">Browse the guide <ArrowRight size={14} /></Link></div>}
      <div className="profile-section-head"><div><span className="mini-label">THE DAYS AHEAD</span><h2>Your trips</h2></div><Link href="/trips">All trips <ArrowRight size={15} /></Link></div>
      {trips.isLoading ? <LoadingPanel label="Loading your trip plans" /> : trips.isError ? <ErrorPanel message="Your trips are taking a moment to arrive." retry={() => trips.refetch()} /> : (trips.data?.trips.length ?? 0) > 0 ? <div className="trip-preview-list">{trips.data?.trips.slice(0, 2).map((trip) => <Link key={trip.id} href={`/trips/${trip.id}`}><Map size={17} /><span><b>{trip.title}</b><small>{trip.days.length} days · {trip.days.reduce((count, day) => count + day.stops.length, 0)} stops</small></span><ArrowRight size={15} /></Link>)}</div> : <div className="empty-panel compact"><Sparkles size={18} /><span>Your next trip can start with a blank page or a local-made itinerary.</span><Link href="/trips">Plan a few days <ArrowRight size={14} /></Link></div>}
    </AppShell>
  );
}
