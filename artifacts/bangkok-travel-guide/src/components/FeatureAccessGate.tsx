import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../lib/auth-client';
import { useLocation } from 'wouter';
import { LoadingPanel } from './AppShell';

export function FeatureAccessGate({ feature, children }: { feature: string; children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [location, setLocation] = useLocation();
  const returnTo = `${location}${window.location.search}${window.location.hash}`;
  const redirectQuery = `?redirect_url=${encodeURIComponent(returnTo)}`;
  const signInHref = `/sign-in${redirectQuery}`;

  useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    setLocation(signInHref, { replace: true });
  }, [isLoaded, isSignedIn, setLocation, signInHref]);

  if (!isLoaded) {
    return <div className="page-shell"><LoadingPanel /></div>;
  }

  if (isSignedIn) return <>{children}</>;

  return (
    <div className="page-shell" role="status" aria-live="polite">
      <LoadingPanel label={`Opening sign in for ${feature}`} />
    </div>
  );
}
