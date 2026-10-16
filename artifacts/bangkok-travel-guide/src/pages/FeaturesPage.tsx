import { useAuth } from '@clerk/react';
import { AppShell } from '../components/AppShell';
import { FeatureGrid } from '../components/FeatureGrid';

export default function FeaturesPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);

  return (
    <AppShell
      eyebrow="Your Bangkok guide"
      title="Features"
      intro={hasTravelerAccess
        ? 'Choose a feature to explore more of the city.'
        : 'Choose a feature to get started. Sign in to open the detailed guide and save places.'}
    >
      <FeatureGrid hasTravelerAccess={hasTravelerAccess} variant="page" />
    </AppShell>
  );
}
