import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ArrowUpRight, MapPin, TrainFront } from 'lucide-react';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useGetCurrentPremiumPass,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { PremiumLockedCard, PremiumUnlockDialog, type LockedPremiumItem } from '../components/PremiumUnlock';
import { curatedPlacePhotos } from '../data/place-photos';
import { guideEntries } from '../data/guide';
import { isPointInBangkok } from '../data/bangkok-map';
import { useAuth } from '../lib/auth-client';
import { isProgrammaticGuideEntry } from '../lib/seo';
import { googleMapsLocationUrl } from '../lib/google-maps-url';
import './GuideEntryDetailsPage.css';

export function GuideEntryDetailsPage({ category, entryId }: { category: 'Food & drink' | 'Places to see'; entryId: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const accessPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 5_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });
  const currentPremiumPass = useGetCurrentPremiumPass({
    query: { queryKey: getGetCurrentPremiumPassQueryKey(), enabled: isSignedIn === true, staleTime: 30_000 },
    request: { credentials: 'include' },
  });
  const [lockedPremiumItem, setLockedPremiumItem] = useState<LockedPremiumItem | null>(null);
  const entry = guideEntries.find((item) => item.id === entryId && item.category === category);
  const freeLimit = category === 'Food & drink'
    ? accessPolicy.data?.freeLimits.eat ?? 50
    : accessPolicy.data?.freeLimits.attractions ?? 10;
  const freeIds = new Set(guideEntries
    .filter((item) => item.category === category)
    .slice(0, freeLimit)
    .map((item) => item.id));
  const entitlementLoading = !isLoaded
    || accessPolicy.isPending
    || (isSignedIn && currentPremiumPass.isPending);
  const isLocked = (accessPolicy.data?.enabled ?? true)
    && !entitlementLoading
    && currentPremiumPass.data?.adminAccess !== true
    && currentPremiumPass.data?.pass?.hasPremiumAccess !== true
    && Boolean(entry && !freeIds.has(entry.id));
  if (!entry || !isProgrammaticGuideEntry(entry)) {
    return (
      <AppShell eyebrow="Bangkok guide" title="Guide not found" intro="This guide entry is not available.">
        <Link className="button-secondary" href={category === 'Food & drink' ? '/guide/restaurants' : '/guide/attractions'}>Back to the guide</Link>
      </AppShell>
    );
  }
  if (isLocked) {
    return (
      <AppShell eyebrow="Premium feature" title={entry.name} intro={entry.location}>
        <div className="guide-entry-detail">
          <PremiumLockedCard
            title={entry.name}
            subtitle={entry.location}
            imageUrl={entry.imageUrl ?? curatedPlacePhotos[entry.id]?.imageUrl}
            imageAlt={entry.imageAlt ?? curatedPlacePhotos[entry.id]?.imageAlt}
            feature={category === 'Food & drink' ? 'Restaurants' : 'Attractions'}
            onUnlock={setLockedPremiumItem}
          />
          <Link className="button-secondary" href={category === 'Food & drink' ? '/guide/restaurants' : '/guide/attractions'}>Back to the guide</Link>
          <PremiumUnlockDialog item={lockedPremiumItem} onClose={() => setLockedPremiumItem(null)} />
        </div>
      </AppShell>
    );
  }
  if (entitlementLoading && entry) {
    return (
      <AppShell eyebrow="Bangkok guide" title={entry.name} intro={entry.location}>
        <div className="guide-entry-detail-status" role="status">Checking your access…</div>
      </AppShell>
    );
  }

  const categoryPath = category === 'Food & drink' ? '/guide/restaurants' : '/guide/attractions';
  const curatedPhoto = curatedPlacePhotos[entry.id];
  const photoUrl = entry.imageUrl ?? curatedPhoto?.imageUrl;
  const photoAlt = entry.imageAlt ?? curatedPhoto?.imageAlt ?? entry.name;
  const mapUrl = googleMapsLocationUrl({
    name: entry.name,
    address: entry.location,
    ...(entry.position && isPointInBangkok(entry.position) ? { position: entry.position } : {}),
    searchQuery: [entry.name, entry.location, 'Bangkok', 'Thailand'].filter(Boolean).join(', '),
  });

  return (
    <AppShell
      eyebrow={category === 'Food & drink' ? 'Bangkok restaurant guide' : 'Bangkok attractions'}
      title={entry.name}
      intro={entry.detail}
      className="guide-entry-detail-page"
    >
      <article className="guide-entry-detail">
        {photoUrl && <img className="guide-entry-detail__image" src={photoUrl} alt={photoAlt} loading="eager" decoding="async" />}
        <div className="guide-entry-detail__facts">
          <div><MapPin size={17} aria-hidden="true" /><span><small>Area</small><strong>{entry.location}</strong></span></div>
          {entry.station && <div><TrainFront size={17} aria-hidden="true" /><span><small>Nearby transit</small><strong>{entry.station}</strong></span></div>}
          {entry.price && <div><span aria-hidden="true">฿</span><span><small>Price information</small><strong>{entry.price}</strong></span></div>}
        </div>
        {entry.advice && <section className="guide-entry-detail__note"><h2>Planning note</h2><p>{entry.advice}</p></section>}
        {entry.officialSource && entry.link && <p className="guide-entry-detail__source"><a href={entry.link} target="_blank" rel="noreferrer">{entry.officialSource} <ArrowUpRight size={14} aria-hidden="true" /></a></p>}
        <div className="guide-entry-detail__actions">
          <Link className="button-secondary" href={categoryPath}><ArrowLeft size={15} aria-hidden="true" /> Back to {category === 'Food & drink' ? 'restaurants' : 'attractions'}</Link>
          <a className="button-primary" href={mapUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${entry.name} in Google Maps`} data-testid={`link-google-maps-${entry.id}`}>Open in Google Maps <MapPin size={15} aria-hidden="true" /></a>
        </div>
      </article>
    </AppShell>
  );
}
