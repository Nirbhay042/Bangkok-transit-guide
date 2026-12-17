import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { ArrowRight, LogOut, Settings2 } from 'lucide-react';
import { useGetProfile, useSaveProfile, getGetProfileQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import type { GuideCategory } from '../data/guide';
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
  const saveProfile = useSaveProfile({ request: { credentials: 'include' } });
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  const username = user?.email?.split('@', 1)[0]?.trim() || 'traveler';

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
      title={showProfileSummary ? `Good to see you, ${username}.` : 'Guide'}
      intro={showProfileSummary ? 'Your saved corners, plans and community contributions live here.' : 'Explore Bangkok places and transit on the map. Your saved places stay private to your account.'}
      className={!showProfileSummary ? 'dashboard-polish' : undefined}
    >
      {showProfileSummary && <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-identity">
            {profile.data?.avatarUrl || user?.imageUrl ? <img className="profile-avatar" src={profile.data?.avatarUrl || user?.imageUrl || undefined} alt="" /> : <div className="profile-avatar initials">{username.slice(0, 1).toUpperCase()}</div>}
            <div><span className="mini-label">USERNAME</span><h2 translate="no">{username}</h2><p>{user?.primaryEmailAddress?.emailAddress}</p>{profile.data?.displayName && !['Bangkok traveler', username].includes(profile.data.displayName) && <small className="profile-display-name">Display name: {profile.data.displayName}</small>}</div>
            {!editing && <button className="icon-button" aria-label="Edit display name" onClick={() => { setDisplayName(profile.data?.displayName && profile.data.displayName !== 'Bangkok traveler' ? profile.data.displayName : username); setEditing(true); }}><Settings2 size={17} /></button>}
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
