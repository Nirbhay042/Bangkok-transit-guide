import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useSearch } from 'wouter';
import { ErrorBoundary, type ErrorFallbackProps } from './components/error-boundary';
import { ConnectionStatusNotice } from './components/ConnectionStatusNotice';
import { FirebaseAuthProvider, useAuth } from './lib/auth-client';
import { useAdminAccess } from './hooks/useAdminAccess';
import { hasSignupConsent, SIGNUP_CONSENT_SESSION_KEY, storeSignupConsent } from './lib/auth-consent';
import {
  isConnectionFailure,
  reportConnectionIssue,
  reportConnectionRestored,
  routeNeedsLiveConnection,
  useConnectionStatus,
} from './lib/connectionStatus';
const Home = lazy(() => import('./pages/Home'));
const MetroSections = lazy(() => import('./components/MetroSections').then((module) => ({ default: module.MetroSections })));
const GuideCategoryPage = lazy(() => import('./pages/GuideCategoryPage'));
const AreaGuidesPage = lazy(() => import('./pages/AreaGuidesPage'));
const AreaGuideDetailPage = lazy(() => import('./pages/AreaGuideDetailPage'));
const HotelDetailsPage = lazy(() => import('./pages/HotelDetailsPage'));
const BusHome = lazy(() => import('./pages/BusHome'));
const BusSeoPage = lazy(() => import('./pages/BusSeoPage'));
const PhotoCreditsPage = lazy(() => import('./pages/PhotoCreditsPage'));
const Trips = lazy(() => import('./pages/Trips'));
const TripEditor = lazy(() => import('./pages/TripEditor'));
const SharedTripPage = lazy(() => import('./pages/SharedTrip'));
const Community = lazy(() => import('./pages/Community'));
const Moderation = lazy(() => import('./pages/Moderation'));
const Admin = lazy(() => import('./pages/Admin'));
const Photos = lazy(() => import('./pages/Photos'));
const NotificationsPage = lazy(() => import('./pages/Notifications'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const SubscriptionCheckout = lazy(() => import('./pages/SubscriptionCheckout'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicy'));
const PrivacyPreferencesPage = lazy(() => import('./pages/PrivacyPreferences'));
const TermsOfUsePage = lazy(() => import('./pages/TermsOfUse'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const ManagedContentPage = lazy(() => import('./pages/ManagedContentPage'));
const Profile = lazy(() => import('./pages/Profile'));
const GuideEntryDetailsPage = lazy(() => import('./pages/GuideEntryDetailsPage').then((module) => ({ default: module.GuideEntryDetailsPage })));
const FirebaseSignInForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignInForm })));
const FirebaseSignUpForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignUpForm })));
import { SiteMotion } from './components/SiteMotion';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { isPwaRunningInstalled } from './components/usePwaInstalledState';
import { SiteAnalyticsManager } from './components/SiteAnalytics';
import { SeoManager } from './components/SeoManager';
import { LanguageProvider } from './i18n/LanguageProvider';
import { LanguageMenu } from './i18n/LanguageMenu';
import { markAppBrowserBack, recordAppLocation } from './lib/bus-navigation';
import './components/OfflineRouteNotice.css';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function LegacyRouteRedirect({ to }: { to: string }) {
  useEffect(() => {
    const canonicalPath = to.endsWith('/') ? to : `${to}/`;
    window.location.replace(`${basePath}${canonicalPath}${window.location.search}${window.location.hash}`);
  }, [to]);
  return <main className="page-shell" aria-live="polite"><p>Opening the updated page…</p></main>;
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isConnectionFailure(error)) reportConnectionIssue();
    },
    onSuccess: reportConnectionRestored,
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if (isConnectionFailure(error)) reportConnectionIssue();
    },
    onSuccess: reportConnectionRestored,
  }),
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

function getAuthRedirectUrl() {
  const fallback = `${basePath}/` || '/';
  const requested = new URLSearchParams(window.location.search).get('redirect_url');
  if (!requested || !requested.startsWith('/') || requested.startsWith('//')) return fallback;

  try {
    const url = new URL(requested, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    const route = stripBase(`${url.pathname}${url.search}${url.hash}`);
    return `${basePath}${route.startsWith('/') ? route : `/${route}`}` || '/';
  } catch {
    return fallback;
  }
}

function AuthLayout({ mode, children }: { mode: 'sign-in' | 'sign-up'; children: ReactNode }) {
  const [playAuthBackground, setPlayAuthBackground] = useState(false);

  useEffect(() => {
    const motionPreference = window.matchMedia(
      '(min-width: 768px) and (prefers-reduced-motion: no-preference)',
    );
    const updatePlayback = () => setPlayAuthBackground(motionPreference.matches);
    updatePlayback();
    motionPreference.addEventListener('change', updatePlayback);
    return () => motionPreference.removeEventListener('change', updatePlayback);
  }, []);

  return (
    <div className="auth-page auth-page--video">
      <video
        className="auth-page-background-video"
        autoPlay={playAuthBackground}
        muted
        loop
        playsInline
        preload="none"
        controls={false}
        tabIndex={-1}
        aria-hidden="true"
        poster={`${import.meta.env.BASE_URL}media/bangkok-signin-poster.jpg`}
      >
        {playAuthBackground && (
          <source src={`${import.meta.env.BASE_URL}media/bangkok-signin-background.mp4`} type="video/mp4" />
        )}
      </video>
      <div className="auth-intro">
        <LanguageMenu />
        <Link href="/" className="wordmark auth-brand-wordmark" aria-label="Bangkok Transit Guide home">
          <img
            className="auth-brand-full-logo"
            src={`${import.meta.env.BASE_URL}bangkok-transit-guide-logo.png`}
            alt="Bangkok Transit Guide"
          />
        </Link>
        {mode === 'sign-up' ? (
          <>
            <p>Start planning<br /><em>your Bangkok trip.</em></p>
            <span>Create an account to save places and build your itinerary.</span>
          </>
        ) : (
          <>
            <p>Sign in to continue<br /><em>your Bangkok plans.</em></p>
            <span>Access your saved places and trip itineraries.</span>
          </>
        )}
      </div>
      {children}
    </div>
  );
}

function SignInPage() {
  const redirectUrl = getAuthRedirectUrl();
  return (
    <AuthLayout mode="sign-in">
      <FirebaseSignInForm redirectUrl={redirectUrl} />
    </AuthLayout>
  );
}

function SignupConsentGate({
  redirectUrl,
  onContinue,
}: {
  redirectUrl: string;
  onContinue: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const signInUrl = `${basePath}/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`;

  return (
    <section className="auth-consent-card" aria-labelledby="auth-consent-title">
      <p className="auth-consent-eyebrow">ACCOUNT SETUP</p>
      <h2 id="auth-consent-title">Before you create an account</h2>
      <p className="auth-consent-description">
        Please read our{' '}
        <a href={`${basePath}/terms-of-use`} target="_blank" rel="noopener noreferrer">
          Terms &amp; Conditions
        </a>{' '}
        and{' '}
        <a href={`${basePath}/privacy-policy`} target="_blank" rel="noopener noreferrer">
          Privacy Policy
        </a>{' '}
        before creating your account.
      </p>
      <label className="auth-consent-checkbox">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.currentTarget.checked)}
        />
        <span>I agree to the Terms &amp; Conditions and Privacy Policy.</span>
      </label>
      <button
        className="auth-consent-continue"
        type="button"
        disabled={!accepted}
        onClick={onContinue}
      >
        Continue to sign up
      </button>
      <p className="auth-consent-signin">
        Already have an account? <a href={signInUrl}>Sign in</a>
      </p>
    </section>
  );
}

function SignUpPage() {
  const redirectUrl = getAuthRedirectUrl();
  const [consentAccepted, setConsentAccepted] = useState(hasSignupConsent);

  if (!consentAccepted) {
    return (
      <AuthLayout mode="sign-up">
        <SignupConsentGate
          redirectUrl={redirectUrl}
          onContinue={() => {
            storeSignupConsent();
            setConsentAccepted(true);
          }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout mode="sign-up">
      <FirebaseSignUpForm redirectUrl={redirectUrl} />
    </AuthLayout>
  );
}

function OfflineRouteNotice() {
  return (
    <main className="offline-route-notice" data-testid="offline-route-notice">
      <section>
        <span className="offline-route-notice__icon" aria-hidden="true">!</span>
        <p className="offline-route-notice__eyebrow">CONNECTION NEEDED</p>
        <h1>This page needs an internet connection</h1>
        <p>Check your Wi-Fi and try again. Saved guide pages may still be available while you are offline.</p>
        <button type="button" onClick={() => window.location.reload()} data-testid="button-retry-offline-route">
          Try again
        </button>
        <nav aria-label="Pages available from the guide">
          <Link href="/">Home</Link>
          <Link href="/guide/metro">Metro guide</Link>
          <Link href="/guide/areas">Area guides</Link>
        </nav>
      </section>
    </main>
  );
}

function RouteLoadFallback({ resetError }: ErrorFallbackProps) {
  const offline = useConnectionStatus() === 'offline';
  return (
    <main className="offline-route-notice" role="alert" data-testid="route-load-error">
      <section>
        <span className="offline-route-notice__icon" aria-hidden="true">!</span>
        <p className="offline-route-notice__eyebrow">{offline ? 'CONNECTION NEEDED' : 'PAGE UNAVAILABLE'}</p>
        <h1>{offline ? "You're offline" : "This page couldn't be opened"}</h1>
        <p>
          {offline
            ? 'This page needs files or live data that are not available offline. Check your Wi-Fi and try again.'
            : 'The page did not finish loading. Reload it or return to the guide.'}
        </p>
        <button type="button" onClick={() => { resetError(); window.location.reload(); }} data-testid="button-reload-page">
          Reload page
        </button>
        <Link className="offline-route-notice__home" href="/">Back to the guide</Link>
      </section>
    </main>
  );
}

function RouteLoadingFallback() {
  const [slowConnection, setSlowConnection] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSlowConnection(true), 8_000);
    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <div className="route-loading" role="status" aria-live="polite" aria-label="Loading Bangkok Transit Guide">
      <span className="route-loading__loader" aria-hidden="true">
        <span className="route-loading__brand">
          <img src={`${import.meta.env.BASE_URL}bangkok-transit-guide-logo.png`} alt="" />
        </span>
        <span className="route-loading__spinner" />
      </span>
      {slowConnection && (
        <p className="route-loading__slow-notice" data-testid="slow-load-notice">
          This page is taking longer to load. Check your Wi-Fi, or retry.
          <button type="button" onClick={() => window.location.reload()}>Retry</button>
        </p>
      )}
    </div>
  );
}

function AdminOnlyRoute({ children }: { children: ReactNode }) {
  const { canAdmin, isLoading } = useAdminAccess();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!isLoading && !canAdmin) navigate('/community');
  }, [canAdmin, isLoading, navigate]);

  if (isLoading || !canAdmin) return <RouteLoadingFallback />;
  return <>{children}</>;
}

function AuthPages() {
  const [location] = useLocation();
  const search = useSearch();
  const isAuthRoute = location.startsWith('/sign-in') || location.startsWith('/sign-up');
  const [offlineAppReady, setOfflineAppReady] = useState(() => !isPwaRunningInstalled());
  const connectionStatus = useConnectionStatus();
  const requiresLiveConnection = routeNeedsLiveConnection(stripBase(location));
  const offlineRoute = connectionStatus === 'offline' && requiresLiveConnection;

  useEffect(() => {
    const onPopState = () => markAppBrowserBack();
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    recordAppLocation(`${location}${search}${window.location.hash}`);
  }, [location, search]);

  return (
    <QueryClientProvider client={queryClient}>
      <SiteMotion />
      <AuthQueryClientCacheInvalidator />
      <PwaInstallPrompt onAppReadyChange={setOfflineAppReady} />
      {!offlineRoute && <ConnectionStatusNotice status={connectionStatus} />}
      {!isAuthRoute && (
        <SiteAnalyticsManager />
      )}
      <SeoManager />
      {offlineAppReady && (
        <ErrorBoundary resetKey={location} FallbackComponent={RouteLoadFallback}>
          <Suspense fallback={<RouteLoadingFallback />}>
            {offlineRoute ? <OfflineRouteNotice /> : <Switch>
          <Route path="/"><Home /></Route>
          <Route path="/photo-credits"><PhotoCreditsPage /></Route>
          <Route path="/privacy-policy"><PrivacyPolicyPage /></Route>
          <Route path="/privacy-preferences"><PrivacyPreferencesPage /></Route>
          <Route path="/terms-of-use"><TermsOfUsePage /></Route>
          <Route path="/about"><AboutPage /></Route>
          <Route path="/feedback"><FeedbackPage /></Route>
          <Route path="/content/:slug">{(params) => <ManagedContentPage slug={decodeURIComponent(params.slug)} />}</Route>
          <Route path="/guide/hotels"><GuideCategoryPage category="Hotels" /></Route>
          <Route path="/guide/hotels/:hotelId">{(params) => <HotelDetailsPage hotelId={decodeURIComponent(params.hotelId)} />}</Route>
          <Route path="/guide/food"><LegacyRouteRedirect to="/guide/restaurants" /></Route>
          <Route path="/guide/food/:entryId">{(params) => <LegacyRouteRedirect to={`/guide/restaurants/${encodeURIComponent(params.entryId)}`} />}</Route>
          <Route path="/guide/streets"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/places"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/places/:entryId"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/restaurants"><GuideCategoryPage category="Food & drink" /></Route>
          <Route path="/guide/restaurants/:entryId">{(params) => <GuideEntryDetailsPage category="Food & drink" entryId={decodeURIComponent(params.entryId)} />}</Route>
          <Route path="/guide/markets"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/markets/:entryId"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/attractions"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/guide/attractions/:entryId"><LegacyRouteRedirect to="/guide/areas" /></Route>
          <Route path="/bus/route/:routeId">{(params) => <BusSeoPage request={{ type: 'route', routeId: params.routeId }} />}</Route>
          <Route path="/bus/stop/:stopSlug">{(params) => <BusSeoPage request={{ type: 'stop', stopSlug: params.stopSlug }} />}</Route>
          <Route path="/bus/from/:fromSlug/to/:toSlug">{(params) => <BusSeoPage request={{ type: 'journey', fromSlug: params.fromSlug, toSlug: params.toSlug }} />}</Route>
          <Route path="/bus/routes"><BusHome /></Route>
          <Route path="/bus/stops"><BusHome /></Route>
          <Route path="/bus/fares"><BusHome /></Route>
          <Route path="/bus/search"><BusHome /></Route>
          <Route path="/bus"><BusHome /></Route>
          <Route path="/guide/metro"><MetroSections section="timings" /></Route>
          <Route path="/guide/metro/timings"><LegacyRouteRedirect to="/guide/metro" /></Route>
          <Route path="/guide/metro/info"><MetroSections section="info" /></Route>
          <Route path="/guide/areas/:slug">{(params) => <AreaGuideDetailPage slug={decodeURIComponent(params.slug)} />}</Route>
          <Route path="/guide/areas"><AreaGuidesPage /></Route>
          <Route path="/guide"><LegacyRouteRedirect to="/guide/metro" /></Route>
          <Route path="/map"><LegacyRouteRedirect to="/guide/metro" /></Route>
          <Route path="/dashboard"><LegacyRouteRedirect to="/guide/metro" /></Route>
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/profile"><Profile /></Route>
          <Route path="/notifications"><NotificationsPage /></Route>
          <Route path="/settings"><SettingsPage /></Route>
          <Route path="/subscribe"><SubscriptionCheckout /></Route>
          <Route path="/trips"><LegacyRouteRedirect to="/plan-a-trip" /></Route>
          <Route path="/trips/:id">{(params) => <LegacyRouteRedirect to={`/plan-a-trip/${encodeURIComponent(params.id)}`} />}</Route>
          <Route path="/plan-a-trip"><AdminOnlyRoute><Trips /></AdminOnlyRoute></Route>
          <Route path="/plan-a-trip/:id"><AdminOnlyRoute><TripEditor /></AdminOnlyRoute></Route>
          <Route path="/shared-trips/:token"><SharedTripPage /></Route>
          <Route path="/community"><Community /></Route>
          <Route path="/photos"><AdminOnlyRoute><Photos /></AdminOnlyRoute></Route>
          <Route path="/moderation"><Moderation /></Route>
          <Route path="/admin"><Admin /></Route>
          <Route component={NotFound} />
            </Switch>}
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryClientProvider>
  );
}

function AuthQueryClientCacheInvalidator() {
  const { isLoaded, userId, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const priorUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!isLoaded) return;
    if (priorUser.current !== undefined && priorUser.current !== userId) cache.clear();
    if (isSignedIn) {
      try {
        window.sessionStorage.removeItem(SIGNUP_CONSENT_SESSION_KEY);
      } catch {
        // Ignore storage restrictions.
      }
    }
    priorUser.current = userId;
  }, [cache, isLoaded, isSignedIn, userId]);
  return null;
}

function AuthProviderWithRoutes() {
  return (
    <FirebaseAuthProvider>
      <AuthPages />
    </FirebaseAuthProvider>
  );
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
        <AuthProviderWithRoutes />
      </WouterRouter>
    </LanguageProvider>
  );
}

export default App;
