import type { ReactNode } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { AppShell, LoadingPanel } from './AppShell';

export function FeatureAccessGate({ feature, children }: { feature: string; children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [location] = useLocation();

  if (!isLoaded) {
    return <div className="page-shell"><LoadingPanel /></div>;
  }

  if (isSignedIn) return <>{children}</>;

  const returnTo = `${location}${window.location.search}${window.location.hash}`;
  const redirectQuery = `?redirect_url=${encodeURIComponent(returnTo)}`;

  return (
    <AppShell
      eyebrow="Traveler access"
      title={`Continue to ${feature}.`}
      intro="Sign in or create an account to open this feature. We’ll bring you back here afterward."
      authRedirectTo={returnTo}
    >
      <div className="signin-nudge feature-access-prompt" role="region" aria-label={`${feature} sign-in options`}>
        <span>Open {feature} with your Bangkok guide account.</span>
        <div className="feature-access-actions">
          <Link className="button-secondary" href={`/sign-in${redirectQuery}`}>Sign in</Link>
          <Link className="button-primary" href={`/sign-up${redirectQuery}`}>Sign up</Link>
        </div>
      </div>
    </AppShell>
  );
}
