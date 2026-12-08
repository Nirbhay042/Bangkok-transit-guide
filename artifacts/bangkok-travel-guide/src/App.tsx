import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import Profile from './pages/Profile';
import { ErrorBoundary, type ErrorFallbackProps } from './components/error-boundary';
import { ConnectionStatusNotice } from './components/ConnectionStatusNotice';
import { FirebaseAuthProvider, useAuth } from './lib/auth-client';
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
const TermsOfUsePage = lazy(() => import('./pages/TermsOfUse'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const ManagedContentPage = lazy(() => import('./pages/ManagedContentPage'));
const GuideEntryDetailsPage = lazy(() => import('./pages/GuideEntryDetailsPage').then((module) => ({ default: module.GuideEntryDetailsPage })));
const FirebaseSignInForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignInForm })));
const FirebaseSignUpForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignUpForm })));
import { SiteMotion } from './components/SiteMotion';
import { FeatureAccessGate } from './components/FeatureAccessGate';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { isPwaRunningInstalled } from './components/usePwaInstalledState';
import { SiteAnalyticsManager } from './components/SiteAnalytics';
import { SeoManager } from './components/SeoManager';
import { LanguageProvider } from './i18n/LanguageProvider';
import { LanguageMenu } from './i18n/LanguageMenu';
import './components/OfflineRouteNotice.css';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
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
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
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

function AuthPages() {
  const [location] = useLocation();
  const isAuthRoute = location.startsWith('/sign-in') || location.startsWith('/sign-up');
  const [offlineAppReady, setOfflineAppReady] = useState(() => !isPwaRunningInstalled());
  const connectionStatus = useConnectionStatus();
  const requiresLiveConnection = routeNeedsLiveConnection(stripBase(location));
  const offlineRoute = connectionStatus === 'offline' && requiresLiveConnection;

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
          <Route path="/terms-of-use"><TermsOfUsePage /></Route>
          <Route path="/about"><AboutPage /></Route>
          <Route path="/feedback"><FeedbackPage /></Route>
          <Route path="/content/:slug">{(params) => <ManagedContentPage slug={decodeURIComponent(params.slug)} />}</Route>
          <Route path="/guide/hotels"><FeatureAccessGate feature="Hotels"><GuideCategoryPage category="Hotels" /></FeatureAccessGate></Route>
          <Route path="/guide/hotels/:hotelId">{(params) => <FeatureAccessGate feature="Hotel details"><HotelDetailsPage hotelId={decodeURIComponent(params.hotelId)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/food"><FeatureAccessGate feature="Food and drink"><GuideCategoryPage category="Food & drink" /></FeatureAccessGate></Route>
          <Route path="/guide/food/:entryId">{(params) => <FeatureAccessGate feature="Food details"><GuideEntryDetailsPage category="Food & drink" entryId={decodeURIComponent(params.entryId)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/metro"><FeatureAccessGate feature="Metro and route tools"><MetroSections section="timings" /></FeatureAccessGate></Route>
          <Route path="/guide/metro/timings"><FeatureAccessGate feature="Metro timings"><MetroSections section="timings" /></FeatureAccessGate></Route>
          <Route path="/guide/metro/info"><FeatureAccessGate feature="Metro information"><MetroSections section="info" /></FeatureAccessGate></Route>
          <Route path="/guide/streets"><FeatureAccessGate feature="Markets"><GuideCategoryPage category="Streets & neighborhoods" /></FeatureAccessGate></Route>
          <Route path="/guide/areas/:slug">{(params) => <FeatureAccessGate feature="Area guides"><AreaGuideDetailPage slug={decodeURIComponent(params.slug)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/areas"><FeatureAccessGate feature="Area guides"><AreaGuidesPage /></FeatureAccessGate></Route>
          <Route path="/guide/places/:entryId">{(params) => <FeatureAccessGate feature="Attraction details"><GuideEntryDetailsPage category="Places to see" entryId={decodeURIComponent(params.entryId)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/places"><FeatureAccessGate feature="Attractions"><GuideCategoryPage category="Places to see" /></FeatureAccessGate></Route>
          <Route path="/dashboard"><FeatureAccessGate feature="Dashboard"><Profile showProfileSummary={false} /></FeatureAccessGate></Route>
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/profile"><FeatureAccessGate feature="Profile"><Profile /></FeatureAccessGate></Route>
          <Route path="/notifications"><FeatureAccessGate feature="Notifications"><NotificationsPage /></FeatureAccessGate></Route>
          <Route path="/settings"><FeatureAccessGate feature="Settings"><SettingsPage /></FeatureAccessGate></Route>
          <Route path="/subscribe"><FeatureAccessGate feature="Premium pass"><SubscriptionCheckout /></FeatureAccessGate></Route>
          <Route path="/trips"><FeatureAccessGate feature="Plan a trip"><Trips /></FeatureAccessGate></Route>
          <Route path="/trips/:id"><FeatureAccessGate feature="Trip plan"><TripEditor /></FeatureAccessGate></Route>
          <Route path="/shared-trips/:token"><FeatureAccessGate feature="Shared trip"><SharedTripPage /></FeatureAccessGate></Route>
          <Route path="/community"><FeatureAccessGate feature="Community"><Community /></FeatureAccessGate></Route>
          <Route path="/photos"><Photos /></Route>
          <Route path="/moderation"><FeatureAccessGate feature="Moderation"><Moderation /></FeatureAccessGate></Route>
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
