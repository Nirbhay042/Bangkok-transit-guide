import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import { ClerkProvider } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import Profile from './pages/Profile';
import { ClerkAuthBridge, FirebaseAuthProvider, useAuth } from './lib/auth-client';
import { firebaseAuthEnabled } from './lib/firebase';
import { hasSignupConsent, SIGNUP_CONSENT_SESSION_KEY, storeSignupConsent } from './lib/auth-consent';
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
const CustomSignInForm = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.CustomSignInForm })));
const CustomSignUpForm = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.CustomSignUpForm })));
const AuthSsoCallback = lazy(() => import('./pages/AuthFlows').then((module) => ({ default: module.AuthSsoCallback })));
const FirebaseSignInForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignInForm })));
const FirebaseSignUpForm = lazy(() => import('./pages/FirebaseAuthFlows').then((module) => ({ default: module.FirebaseSignUpForm })));
import { SiteMotion } from './components/SiteMotion';
import { FeatureAccessGate } from './components/FeatureAccessGate';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { SiteAnalyticsManager } from './components/SiteAnalytics';
import { SeoManager } from './components/SeoManager';
import { LanguageProvider } from './i18n/LanguageProvider';
import { LanguageMenu } from './i18n/LanguageMenu';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

if (!firebaseAuthEnabled && !clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    socialButtonsPlacement: 'top' as const,
    socialButtonsVariant: 'blockButton' as const,
  },
  variables: {
    colorPrimary: '#1d4ed8',
    colorForeground: '#111b36',
    colorMutedForeground: '#58657f',
    colorDanger: '#dc2626',
    colorBackground: '#ffffff',
    colorInput: '#ffffff',
    colorInputForeground: '#111b36',
    colorNeutral: '#d8dfed',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    borderRadius: '1rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-[24px] w-[440px] max-w-full overflow-hidden shadow-xl',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-slate-900',
    headerSubtitle: 'text-slate-600',
    socialButtonsBlockButtonText: 'text-slate-800',
    formFieldLabel: 'text-slate-800',
    footerActionLink: 'text-blue-700',
    footerActionText: 'text-slate-600',
    dividerText: 'text-slate-500',
    formFieldInput: '!bg-white !border-slate-200 !text-slate-900',
    formButtonPrimary: '!bg-blue-700 !text-white hover:!bg-blue-800',
    alertText: 'text-slate-800',
    formFieldSuccessText: 'text-emerald-700',
  },
};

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
      {firebaseAuthEnabled
        ? <FirebaseSignInForm redirectUrl={redirectUrl} />
        : <CustomSignInForm redirectUrl={redirectUrl} />}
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
        {firebaseAuthEnabled
          ? <FirebaseSignUpForm redirectUrl={redirectUrl} />
          : <CustomSignUpForm redirectUrl={redirectUrl} />}
    </AuthLayout>
  );
}

function SsoCallbackPage() {
  return (
    <AuthLayout mode="sign-in">
      {firebaseAuthEnabled
        ? <FirebaseSignInForm redirectUrl={getAuthRedirectUrl()} />
        : <AuthSsoCallback />}
    </AuthLayout>
  );
}

function AuthPages() {
  const [location] = useLocation();
  const isAuthRoute = location.startsWith('/sign-in') || location.startsWith('/sign-up') || location.startsWith('/sso-callback');

  return (
    <QueryClientProvider client={queryClient}>
      <SiteMotion />
      <AuthQueryClientCacheInvalidator />
      {!isAuthRoute && (
        <>
          <PwaInstallPrompt />
          <SiteAnalyticsManager />
        </>
      )}
      <SeoManager />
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
          <Route path="/sso-callback" component={SsoCallbackPage} />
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
        </Switch>
      </Suspense>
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

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to access your Bangkok guide.' } },
        signUp: {
          start: {
            title: 'Create your account',
            subtitle: 'Save places and plan your Bangkok trip. We’ll email a code to verify your address.',
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <ClerkAuthBridge>
        <AuthPages />
      </ClerkAuthBridge>
    </ClerkProvider>
  );
}

function AuthProviderWithRoutes() {
  if (firebaseAuthEnabled) {
    return (
      <FirebaseAuthProvider>
        <AuthPages />
      </FirebaseAuthProvider>
    );
  }
  return <ClerkProviderWithRoutes />;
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
