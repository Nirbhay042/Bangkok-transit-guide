import { lazy, Suspense, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch } from 'wouter';
const Home = lazy(() => import('./pages/Home'));
const GuideCategoryPage = lazy(() => import('./pages/GuideCategoryPage'));
const HotelDetailsPage = lazy(() => import('./pages/HotelDetailsPage'));
const PhotoCreditsPage = lazy(() => import('./pages/PhotoCreditsPage'));
const Profile = lazy(() => import('./pages/Profile'));
const Trips = lazy(() => import('./pages/Trips'));
const TripEditor = lazy(() => import('./pages/TripEditor'));
const SharedTripPage = lazy(() => import('./pages/SharedTrip'));
const Community = lazy(() => import('./pages/Community'));
const Moderation = lazy(() => import('./pages/Moderation'));
const Photos = lazy(() => import('./pages/Photos'));
import { SiteMotion } from './components/SiteMotion';
import { FeatureAccessGate } from './components/FeatureAccessGate';
import { MetroSections } from './components/MetroSections';
import { LanguageProvider } from './i18n/LanguageProvider';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './lib/auth-client';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

function getAuthRedirectUrl() {
  const fallback = `${basePath}/dashboard` || '/dashboard';
  const requested = new URLSearchParams(window.location.search).get('redirect_url');
  if (!requested || !requested.startsWith('/') || requested.startsWith('//')) return fallback;

  try {
    const url = new URL(requested, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    const route = stripBase(`${url.pathname}${url.search}${url.hash}`);
    return `${basePath}${route.startsWith('/') ? route : `/${route}`}` || '/dashboard';
  } catch {
    return fallback;
  }
}

function AuthPages() {
  const redirectUrl = getAuthRedirectUrl();
  const redirectQuery = `?redirect_url=${encodeURIComponent(redirectUrl)}`;
  const signInUrl = `${basePath}/sign-in${redirectQuery}` || '/sign-in';
  const signUpUrl = `${basePath}/sign-up${redirectQuery}` || '/sign-up';
  return (
    <QueryClientProvider client={queryClient}>
      <SiteMotion />
      <AuthCacheInvalidator />
      <Suspense fallback={
        <div className="route-loading" role="status" aria-label="Loading Bangkok Transit Guide">
          <span className="route-loading__loader" aria-hidden="true">
            <span className="route-loading__brand">
              <img src={`${import.meta.env.BASE_URL}bangkok-transit-guide-logo.png`} alt="" />
            </span>
            <span className="route-loading__spinner" />
          </span>
        </div>
      }>
        <Switch>
          <Route path="/"><Home /></Route>
          <Route path="/photo-credits"><PhotoCreditsPage /></Route>
          <Route path="/guide/hotels"><FeatureAccessGate feature="Hotels"><GuideCategoryPage category="Hotels" /></FeatureAccessGate></Route>
          <Route path="/guide/hotels/:hotelId">{(params) => <FeatureAccessGate feature="Hotels"><HotelDetailsPage hotelId={decodeURIComponent(params.hotelId)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/food"><FeatureAccessGate feature="Eat"><GuideCategoryPage category="Food & drink" /></FeatureAccessGate></Route>
          <Route path="/guide/metro"><FeatureAccessGate feature="Metro"><MetroSections section="timings" /></FeatureAccessGate></Route>
          <Route path="/guide/metro/timings"><FeatureAccessGate feature="Metro"><MetroSections section="timings" /></FeatureAccessGate></Route>
          <Route path="/guide/metro/info"><FeatureAccessGate feature="Metro"><MetroSections section="info" /></FeatureAccessGate></Route>
          <Route path="/guide/streets"><FeatureAccessGate feature="Streets"><GuideCategoryPage category="Streets & neighborhoods" /></FeatureAccessGate></Route>
          <Route path="/guide/places"><FeatureAccessGate feature="Popular places"><GuideCategoryPage category="Places to see" /></FeatureAccessGate></Route>
          <Route path="/dashboard"><FeatureAccessGate feature="Dashboard"><Profile showProfileSummary={false} /></FeatureAccessGate></Route>
          <Route path="/sign-in/*?">
            <AuthPage key="sign-in" mode="sign-in" redirectUrl={redirectUrl} signInUrl={signInUrl} signUpUrl={signUpUrl} />
          </Route>
          <Route path="/sign-up/*?">
            <AuthPage key="sign-up" mode="sign-up" redirectUrl={redirectUrl} signInUrl={signInUrl} signUpUrl={signUpUrl} />
          </Route>
          <Route path="/forgot-password">
            <AuthPage key="forgot-password" mode="forgot-password" redirectUrl={redirectUrl} signInUrl={signInUrl} signUpUrl={signUpUrl} />
          </Route>
          <Route path="/reset-password">
            <AuthPage key="reset-password" mode="reset-password" redirectUrl={redirectUrl} signInUrl={signInUrl} signUpUrl={signUpUrl} />
          </Route>
          <Route path="/profile"><FeatureAccessGate feature="Profile"><Profile /></FeatureAccessGate></Route>
          <Route path="/trips"><FeatureAccessGate feature="Plan a trip"><Trips /></FeatureAccessGate></Route>
          <Route path="/trips/:id"><FeatureAccessGate feature="Trip plan"><TripEditor /></FeatureAccessGate></Route>
          <Route path="/shared-trips/:token"><FeatureAccessGate feature="Shared trip"><SharedTripPage /></FeatureAccessGate></Route>
          <Route path="/community"><FeatureAccessGate feature="Community"><Community /></FeatureAccessGate></Route>
          <Route path="/photos"><Photos /></Route>
          <Route path="/moderation"><FeatureAccessGate feature="Moderation"><Moderation /></FeatureAccessGate></Route>
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </QueryClientProvider>
  );
}

function AuthCacheInvalidator() {
  const { userId } = useAuth();
  const cache = useQueryClient();
  const priorUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (priorUser.current !== undefined && priorUser.current !== userId) cache.clear();
    priorUser.current = userId;
  }, [cache, userId]);
  return null;
}

function NotFound() {
  return (
    <main className="not-found-page" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ font: '800 11px var(--app-font-sans)', letterSpacing: '.12em', color: '#2563eb' }}>A WRONG TURN</p>
        <h1 style={{ font: '800 42px var(--app-font-sans)', letterSpacing: '-.04em' }}>This page isn’t on the map.</h1>
        <Link href="/" style={{ color: '#1d4ed8', fontWeight: 700 }}>Back to Bangkok Transit Guide</Link>
      </div>
    </main>
  );
}

function App() {
  return (
    <LanguageProvider>
      <WouterRouter base={basePath}>
        <AuthProvider>
          <AuthPages />
        </AuthProvider>
      </WouterRouter>
    </LanguageProvider>
  );
}

export default App;
