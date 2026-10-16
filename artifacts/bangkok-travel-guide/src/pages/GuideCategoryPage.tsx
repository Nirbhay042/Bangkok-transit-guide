import { useMemo } from 'react';
import { useAuth } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListFavoritesQueryKey,
  getListReviewSummariesQueryKey,
  useListFavorites,
  useListReviewSummaries,
  useRemoveFavorite,
  useSaveFavorite,
} from '@workspace/api-client-react';
import { AppShell, LoadingPanel, SignInNudge } from '../components/AppShell';
import { GuideCard } from '../components/GuideCard';
import { guideEntries, type GuideCategory } from '../data/guide';

const categoryIntro: Record<GuideCategory, string> = {
  Hotels: 'Thoughtful stays and the neighborhoods around them.',
  'Food & drink': 'Local restaurants, market stalls and places to eat.',
  'Metro & transit': 'Rail lines, stations and useful ways to get around.',
  'Streets & neighborhoods': 'Different corners of Bangkok, one area at a time.',
  'Places to see': 'Landmarks, markets and places worth making time for.',
};

export default function GuideCategoryPage({ category }: { category: GuideCategory }) {
  const { isLoaded, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);
  const favoriteQuery = useListFavorites({
    query: { enabled: hasTravelerAccess, queryKey: getListFavoritesQueryKey() },
    request: { credentials: 'include' },
  });
  const reviewSummaries = useListReviewSummaries({
    query: { enabled: hasTravelerAccess, queryKey: getListReviewSummariesQueryKey() },
    request: { credentials: 'include' },
  });
  const saveFavorite = useSaveFavorite({ request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  const entries = useMemo(
    () => guideEntries.filter((entry) => entry.category === category),
    [category],
  );
  const favoriteIds = useMemo(
    () => new Set((favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)),
    [favoriteQuery.data?.favorites],
  );
  const summariesByPlace = useMemo(
    () => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])),
    [reviewSummaries.data?.summaries],
  );

  if (!isLoaded) {
    return <div className="page-shell"><LoadingPanel /></div>;
  }

  if (!isSignedIn) {
    return (
      <AppShell eyebrow="Bangkok guide feature" title={category} intro="Sign in to open this section of the guide.">
        <SignInNudge>{`Sign in to see the detailed ${category.toLowerCase()} guide.`}</SignInNudge>
      </AppShell>
    );
  }

  function toggleFavorite(placeId: string) {
    const mutation = favoriteIds.has(placeId) ? removeFavorite : saveFavorite;
    mutation.mutate({ placeId }, {
      onSuccess: () => cache.invalidateQueries({ queryKey: getListFavoritesQueryKey() }),
    });
  }

  return (
    <AppShell eyebrow="Bangkok field guide" title={category} intro={categoryIntro[category]}>
      {favoriteQuery.isError && <p className="form-error" role="alert">Saved places are temporarily unavailable. You can still browse this guide.</p>}
      {reviewSummaries.isError && <p className="rating-load-note" role="status">Traveler ratings are temporarily unavailable.</p>}
      <section className="guide-grid" aria-label={`${category} recommendations`}>
        {entries.map((entry, index) => (
          <GuideCard
            key={entry.id}
            entry={entry}
            index={index}
            saved={favoriteIds.has(entry.id)}
            ratingSummary={summariesByPlace.get(entry.id) ?? null}
            onToggleSaved={() => toggleFavorite(entry.id)}
          />
        ))}
      </section>
    </AppShell>
  );
}
