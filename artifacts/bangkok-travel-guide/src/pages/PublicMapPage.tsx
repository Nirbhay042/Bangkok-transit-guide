import { Link, useLocation } from 'wouter';
import { LoadingPanel } from '../components/AppShell';
import BangkokInteractiveMap from '../components/BangkokInteractiveMap';
import { useAuth } from '../lib/auth-client';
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
  const [, navigate] = useLocation();

  if (!isLoaded) {
    return <main className="public-guide-map-page"><LoadingPanel /></main>;
  }

  return (
    <main className="public-guide-map-page" aria-label="Bangkok map">
      <Link className="public-guide-map-page__brand" href="/" aria-label="Bangkok Transit Guide home">
        Bangkok Transit Guide
      </Link>
      <nav className="public-guide-map-page__account" aria-label="Map account tools">
        <Link href={isSignedIn ? '/profile' : '/sign-in'}>
          {isSignedIn ? 'Saved places' : 'Sign in'}
        </Link>
      </nav>
      <BangkokInteractiveMap
        enableAddressSearch
        readOnly={!isSignedIn}
        mapProvider="mapbox"
        onOpenGuideCategory={(category) => navigate(`/guide/${guideSlugs[category]}`)}
      />
    </main>
  );
}
