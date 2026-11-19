import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../lib/auth-client';
import { LoadingPanel } from './AppShell';

export function FeatureAccessGate({ feature, children }: { feature: string; children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const redirectQuery = `?redirect_url=${encodeURIComponent(returnTo)}`;
  const signInHref = `/sign-in${redirectQuery}`;

  useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    window.location.replace(signInHref);
  }, [isLoaded, isSignedIn, signInHref]);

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
