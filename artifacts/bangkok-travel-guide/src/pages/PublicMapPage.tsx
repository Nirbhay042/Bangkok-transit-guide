import { Link, useLocation } from 'wouter';
import { AppShell, LoadingPanel, SignInNudge } from '../components/AppShell';
import BangkokInteractiveMap from '../components/BangkokInteractiveMap';
import Profile from './Profile';
import { useAuth } from '../lib/auth-client';
import { useAdminAccess } from '../hooks/useAdminAccess';
import type { GuideCategory } from '../data/guide';

const guideSlugs: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'restaurants',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'markets',
  'Places to see': 'attractions',
};

export default function PublicMapPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { canAdmin } = useAdminAccess();
  const [, navigate] = useLocation();

  if (!isLoaded) {
    return <AppShell eyebrow="Bangkok guide" title="Guide"><LoadingPanel /></AppShell>;
  }

  if (isSignedIn) return <Profile showProfileSummary={false} mapProvider="mapbox" />;

  return (
    <AppShell
      eyebrow="Bangkok guide"
      title="Guide"
      intro="Browse hotels, restaurants, markets, attractions, and transit locations. Search and get directions without signing in."
    >
      <section className="profile-map-section" aria-label="Public Bangkok guide map">
        <BangkokInteractiveMap
          enableAddressSearch
          readOnly
          mapProvider="mapbox"
          onOpenGuideCategory={(category) => navigate(`/guide/${guideSlugs[category]}`)}
        />
      </section>
      <section className="empty-panel" aria-labelledby="public-map-save-title">
        <h2 id="public-map-save-title">Keep places for your trip</h2>
        <p>Sign in to save places to your own map and trip plan.</p>
        <SignInNudge>Sign in to save places and open your personal map.</SignInNudge>
        {canAdmin && <Link className="text-button" href="/plan-a-trip">Plan a trip</Link>}
      </section>
    </AppShell>
  );
}
