import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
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
import { getStaticTranslation, LanguageProvider, useLanguage, type AppLocale } from './i18n/LanguageProvider';
import { LanguageMenu } from './i18n/LanguageMenu';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
}
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
type ClerkLocalization = typeof import('@clerk/localizations/en-GB').enGB;
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

const clerkLocalizationLoaders: Record<AppLocale, () => Promise<ClerkLocalization>> = {
  'zh-CN': async () => (await import('@clerk/localizations/zh-CN')).zhCN,
  hi: async () => (await import('@clerk/localizations/hi-IN')).hiIN,
  ru: async () => (await import('@clerk/localizations/ru-RU')).ruRU,
  vi: async () => (await import('@clerk/localizations/vi-VN')).viVN,
  ko: async () => (await import('@clerk/localizations/ko-KR')).koKR,
  'zh-TW': async () => (await import('@clerk/localizations/zh-TW')).zhTW,
  id: async () => (await import('@clerk/localizations/id-ID')).idID,
  ja: async () => (await import('@clerk/localizations/ja-JP')).jaJP,
  'en-GB': async () => (await import('@clerk/localizations/en-GB')).enGB,
  de: async () => (await import('@clerk/localizations/de-DE')).deDE,
  th: async () => (await import('@clerk/localizations/th-TH')).thTH,
};

function getClerkLocalization(base: ClerkLocalization, locale: AppLocale) {
  return {
    ...base,
    signIn: {
      ...(base.signIn ?? {}),
      start: {
        ...(base.signIn?.start ?? {}),
        title: getStaticTranslation(locale, 'Welcome back'),
        subtitle: getStaticTranslation(locale, 'Your Bangkok plans are right where you left them.'),
      },
    },
    signUp: {
      ...(base.signUp ?? {}),
      start: {
        ...(base.signUp?.start ?? {}),
        title: getStaticTranslation(locale, 'Make room for Bangkok'),
        subtitle: getStaticTranslation(locale, 'Save the places you want to remember.'),
      },
    },
  };
}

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

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/auth-brand.svg`,
  },
  variables: {
    colorPrimary: '#7045dc',
    colorForeground: '#17151d',
    colorMutedForeground: '#625b6d',
    colorDanger: '#a23d59',
    colorBackground: '#ffffff',
    colorInput: '#fbfaff',
    colorInputForeground: '#17151d',
    colorNeutral: '#e2ddef',
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#e2ddef] shadow-[0_24px_70px_rgba(44,29,77,0.12)]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#17151d] font-serif',
    headerSubtitle: 'text-[#625b6d]',
    socialButtonsBlockButtonText: 'text-[#25222c]',
    formFieldLabel: 'text-[#25222c]',
    footerActionLink: 'text-[#5630bd]',
    footerActionText: 'text-[#625b6d]',
    dividerText: 'text-[#625b6d]',
    identityPreviewEditButton: 'text-[#5630bd]',
    formFieldSuccessText: 'text-[#5630bd]',
    alertText: 'text-[#8f3151]',
    logoBox: 'mb-3',
    logoImage: 'max-h-10',
    socialButtonsBlockButton: 'border-[#e2ddef] hover:bg-[#f3f0fb]',
    formButtonPrimary: 'bg-gradient-to-r from-[#7045dc] via-[#a544d3] to-[#d950a7] hover:opacity-95 text-white',
    formFieldInput: 'bg-[#fbfaff] border-[#e2ddef] text-[#17151d]',
    footerAction: 'border-t border-[#eeeaf5]',
    dividerLine: 'bg-[#e2ddef]',
    alert: 'bg-[#fff5fa] border-[#e5bfd5]',
    otpCodeFieldInput: 'w-10 h-12 !m-0 !p-0 text-center text-xl leading-none tracking-normal tabular-nums bg-[#fbfaff] border-[#e2ddef]',
    formFieldRow: 'mb-4',
    main: 'text-[#17151d]',
  },
};

function AuthPages() {
  const { locale } = useLanguage();
  const [pathname, setLocation] = useLocation();
  const [clerkLocaleResource, setClerkLocaleResource] = useState<{
    locale: AppLocale;
    localization: ClerkLocalization;
  } | null>(null);
  const redirectUrl = getAuthRedirectUrl();
  const redirectQuery = `?redirect_url=${encodeURIComponent(redirectUrl)}`;
  const isAuthRoute = pathname.startsWith('/sign-in') || pathname.startsWith('/sign-up');
  useEffect(() => {
    if (!isAuthRoute) return;
    let cancelled = false;
    clerkLocalizationLoaders[locale]().then((localization) => {
      if (!cancelled) setClerkLocaleResource({ locale, localization });
    }).catch((error) => {
      console.error('Could not load the selected sign-in language.', error);
    });
    return () => { cancelled = true; };
  }, [isAuthRoute, locale]);
  const localization = clerkLocaleResource?.locale === locale
    ? getClerkLocalization(clerkLocaleResource.localization, locale)
    : undefined;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={localization}
      routerPush={(to: string) => setLocation(stripBase(to))}
      routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <SiteMotion />
        <ClerkCacheInvalidator />
        <Suspense fallback={
          <div className="route-loading" role="status" aria-label="Loading Bangkok Transit Guide">
            <span className="route-loading__loader" aria-hidden="true">
              <span className="route-loading__orbit" />
              <span className="route-loading__orbit route-loading__orbit--inner" />
              <span className="route-loading__pulse" />
              <span className="route-loading__brand">
                <img src={`${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png`} alt="" />
              </span>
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
              <div className="auth-page auth-page--video">
                <video
                  className="auth-page-background-video"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="auto"
                  controls={false}
                  tabIndex={-1}
                  aria-hidden="true"
                  poster={`${import.meta.env.BASE_URL}media/bangkok-signin-poster.jpg`}
                >
                  <source src={`${import.meta.env.BASE_URL}media/bangkok-signin-background.mp4`} type="video/mp4" />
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
                  <p>Sign in to continue<br /><em>your Bangkok plans.</em></p>
                  <span>Access your saved places and trip itineraries.</span>
                </div>
                <SignIn routing="path" path={`${basePath}/sign-in`} forceRedirectUrl={redirectUrl} signUpUrl={`${basePath}/sign-up${redirectQuery}`} />
              </div>
            </Route>
            <Route path="/sign-up/*?">
              <div className="auth-page auth-page--video">
                <video
                  className="auth-page-background-video"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="auto"
                  controls={false}
                  tabIndex={-1}
                  aria-hidden="true"
                  poster={`${import.meta.env.BASE_URL}media/bangkok-signin-poster.jpg`}
                >
                  <source src={`${import.meta.env.BASE_URL}media/bangkok-signin-background.mp4`} type="video/mp4" />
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
                  <p>Create an account to continue.</p>
                  <span>Save hotels, restaurants and sights, then add them to an itinerary.</span>
                </div>
                <SignUp routing="path" path={`${basePath}/sign-up`} forceRedirectUrl={redirectUrl} signInUrl={`${basePath}/sign-in${redirectQuery}`} />
              </div>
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
    </ClerkProvider>
  );
}

function ClerkCacheInvalidator() {
  const { addListener } = useClerk();
  const cache = useQueryClient();
  const priorUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (priorUser.current !== undefined && priorUser.current !== userId) cache.clear();
      priorUser.current = userId;
    });
    return unsubscribe;
  }, [addListener, cache]);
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
        <AuthPages />
      </WouterRouter>
    </LanguageProvider>
  );
}

export default App;
