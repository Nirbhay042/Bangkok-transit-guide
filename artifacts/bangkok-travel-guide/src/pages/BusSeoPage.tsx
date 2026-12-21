import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import busRouteDataUrl from '../data/bangkok-bus-routes-public.json?url';
import {
  applyBusSeoMetadata,
  buildBusSeoIndex,
  busRoutePath,
  busSeoMetadata,
  busStopPath,
  busStopSlug,
  type BusData,
  type BusSeoIndex,
} from '../lib/bus-seo';
import { AppShell } from '../components/AppShell';
import { BusJourneySeoPage, BusRouteSeoPage } from './BusSeoDetails';

type PageRequest =
  | { type: 'route'; routeId: string }
  | { type: 'stop'; stopSlug: string }
  | { type: 'journey'; fromSlug: string; toSlug: string };

let busSeoIndexPromise: Promise<BusSeoIndex> | null = null;

function decodePathPart(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function loadBusSeoIndex() {
  if (!busSeoIndexPromise) {
    busSeoIndexPromise = fetch(busRouteDataUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Bus route data request failed: ${response.status}`);
        return response.json() as Promise<BusData>;
      })
      .then((data) => {
        if (!Array.isArray(data.routes)) throw new Error('Bus route data has an unexpected format.');
        return buildBusSeoIndex(data);
      })
      .catch((error: unknown) => {
        busSeoIndexPromise = null;
        throw error;
      });
  }
  return busSeoIndexPromise;
}

function NotFoundBusRecord() {
  return (
    <AppShell
      eyebrow="Bus details"
      title="Bus route not found"
      intro="This route, stop, or journey is not available in the bus directory."
      className="bus-page-shell"
    >
      <p><Link href="/bus">Return to the Bangkok bus directory</Link></p>
    </AppShell>
  );
}

function BusDataLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <AppShell
      eyebrow="Bus details"
      title="Bus data could not load"
      intro="Bus details are temporarily unavailable. Try again when your connection is stable."
      className="bus-page-shell"
    >
      <button className="bus-seo__retry" type="button" onClick={onRetry} data-testid="button-retry-bus-detail">
        Try again
      </button>
    </AppShell>
  );
}

function BusStopDirectoryRedirect({ stopName }: { stopName: string }) {
  const [, setLocation] = useLocation();
  const destination = `/bus/routes?place=${encodeURIComponent(stopName)}`;

  useEffect(() => {
    setLocation(destination);
  }, [destination, setLocation]);

  return <p className="page-shell" role="status">Opening bus routes for {stopName}…</p>;
}

export default function BusSeoPage({ request }: { request: PageRequest }) {
  const [index, setIndex] = useState<BusSeoIndex | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(false);
    loadBusSeoIndex()
      .then((data) => {
        if (active) setIndex(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => { active = false; };
  }, [attempt]);

  const entry = useMemo(() => {
    if (!index) return null;
    if (request.type === 'route') {
      const slug = decodePathPart(request.routeId).toLocaleLowerCase();
      return index.routePages.find((page) => page.slug === slug) ?? null;
    }
    if (request.type === 'stop') {
      const slug = decodePathPart(request.stopSlug).toLocaleLowerCase();
      return index.stopPages.find((page) => page.slug === slug) ?? null;
    }
    const fromSlug = decodePathPart(request.fromSlug).toLocaleLowerCase();
    const toSlug = decodePathPart(request.toSlug).toLocaleLowerCase();
    return index.journeyPages.find((page) =>
      busStopSlug(page.fromStop.name) === fromSlug && busStopSlug(page.toStop.name) === toSlug) ?? null;
  }, [index, request]);

  useEffect(() => {
    if (!index) return;
    if (entry) {
      applyBusSeoMetadata(busSeoMetadata(entry));
      return;
    }
    applyBusSeoMetadata({
      path: window.location.pathname,
      title: 'Bus route not found | Bangkok Transit Guide',
      description: 'This route, stop, or journey does not appear in the bus directory.',
      heading: 'Bus route not found',
      indexable: false,
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Bus routes', path: '/bus' },
        { name: 'Not found', path: window.location.pathname },
      ],
    });
  }, [entry, index]);

  if (error) return <BusDataLoadError onRetry={() => setAttempt((value) => value + 1)} />;
  if (!index) {
    return (
      <AppShell eyebrow="Bus details" title="Loading bus details" intro="Loading route and stop details." className="bus-page-shell">
        <p role="status">Loading bus details…</p>
      </AppShell>
    );
  }
  if (!entry) return <NotFoundBusRecord />;

  const routeHref = busRoutePath;
  const stopHref = busStopPath;
  if (request.type === 'route' && 'route' in entry) {
    return <BusRouteSeoPage route={entry.route} stopHref={stopHref} title={entry.heading} intro={entry.intro} />;
  }
  if (request.type === 'stop' && 'services' in entry) {
    return <BusStopDirectoryRedirect stopName={entry.name} />;
  }
  if (request.type === 'journey' && 'matches' in entry) {
    return <BusJourneySeoPage fromStop={entry.fromStop} toStop={entry.toStop} matches={entry.matches} routeHref={routeHref} stopHref={stopHref} title={entry.heading} intro={entry.intro} />;
  }
  return <NotFoundBusRecord />;
}
