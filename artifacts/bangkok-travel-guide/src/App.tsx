import { useEffect, useRef } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/shared/keys';
import { shadcn } from '@clerk/themes';
import {
  deDE as clerkDeDE,
  enGB as clerkEnGB,
  hiIN as clerkHiIN,
  idID as clerkIdID,
  jaJP as clerkJaJP,
  koKR as clerkKoKR,
  ruRU as clerkRuRU,
  thTH as clerkThTH,
  viVN as clerkViVN,
  zhCN as clerkZhCN,
  zhTW as clerkZhTW,
} from '@clerk/localizations';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import Home from './pages/Home';
import FeaturesPage from './pages/FeaturesPage';
import GuideCategoryPage from './pages/GuideCategoryPage';
import HotelDetailsPage from './pages/HotelDetailsPage';
import Profile from './pages/Profile';
import Trips from './pages/Trips';
import TripEditor from './pages/TripEditor';
import SharedTripPage from './pages/SharedTrip';
import Community from './pages/Community';
import Moderation from './pages/Moderation';
import Photos from './pages/Photos';
import { SiteMotion } from './components/SiteMotion';
import { FeatureAccessGate } from './components/FeatureAccessGate';
import { getStaticTranslation, LanguageProvider, useLanguage, type AppLocale } from './i18n/LanguageProvider';
import { LanguageMenu } from './i18n/LanguageMenu';
import { ScrollNavbar } from './components/ScrollNavbar';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
}
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

const clerkLocalizationByLocale = {
  'zh-CN': clerkZhCN,
  hi: clerkHiIN,
  ru: clerkRuRU,
  vi: clerkViVN,
  ko: clerkKoKR,
  'zh-TW': clerkZhTW,
  id: clerkIdID,
  ja: clerkJaJP,
  'en-GB': clerkEnGB,
  de: clerkDeDE,
  th: clerkThTH,
} satisfies Record<AppLocale, typeof clerkEnGB>;

function getClerkLocalization(locale: AppLocale) {
  const base = clerkLocalizationByLocale[locale];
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
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#28574f',
    colorForeground: '#244b43',
    colorMutedForeground: '#687970',
    colorDanger: '#a84935',
    colorBackground: '#f8f4e9',
    colorInput: '#f3efdf',
    colorInputForeground: '#244b43',
    colorNeutral: '#d8d2c3',
    fontFamily: 'DM Sans, sans-serif',
    borderRadius: '0.35rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#f8f4e9] rounded-sm w-[440px] max-w-full overflow-hidden border border-[#dfd9cb]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#244b43] font-serif',
    headerSubtitle: 'text-[#687970]',
    socialButtonsBlockButtonText: 'text-[#244b43]',
    formFieldLabel: 'text-[#244b43]',
    footerActionLink: 'text-[#28574f]',
    footerActionText: 'text-[#687970]',
    dividerText: 'text-[#687970]',
    identityPreviewEditButton: 'text-[#28574f]',
    formFieldSuccessText: 'text-[#28574f]',
    alertText: 'text-[#8d3d2c]',
    logoBox: 'mb-3',
    logoImage: 'max-h-10',
    socialButtonsBlockButton: 'border-[#d8d2c3] hover:bg-[#ece7d9]',
    formButtonPrimary: 'bg-[#28574f] hover:bg-[#19463e] text-[#f7f2e6]',
    formFieldInput: 'bg-[#f3efdf] border-[#d8d2c3] text-[#244b43]',
    footerAction: 'border-t border-[#dfd9cb]',
    dividerLine: 'bg-[#d8d2c3]',
    alert: 'bg-[#f7e9e2] border-[#d9a58d]',
    otpCodeFieldInput: 'bg-[#f3efdf] border-[#d8d2c3]',
    formFieldRow: 'mb-4',
    main: 'text-[#244b43]',
  },
};

function AuthPages() {
  const { locale } = useLanguage();
  const [, setLocation] = useLocation();
  const redirectUrl = getAuthRedirectUrl();
  const redirectQuery = `?redirect_url=${encodeURIComponent(redirectUrl)}`;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={getClerkLocalization(locale)}
      routerPush={(to: string) => setLocation(stripBase(to))}
      routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <SiteMotion />
        <ClerkCacheInvalidator />
        <ScrollNavbar />
        <Switch>
          <Route path="/"><Home /></Route>
          <Route path="/features"><FeaturesPage /></Route>
          <Route path="/guide/hotels"><FeatureAccessGate feature="Hotels"><GuideCategoryPage category="Hotels" /></FeatureAccessGate></Route>
          <Route path="/guide/hotels/:hotelId">{(params) => <FeatureAccessGate feature="Hotels"><HotelDetailsPage hotelId={decodeURIComponent(params.hotelId)} /></FeatureAccessGate>}</Route>
          <Route path="/guide/food"><FeatureAccessGate feature="Eat"><GuideCategoryPage category="Food & drink" /></FeatureAccessGate></Route>
          <Route path="/guide/metro"><FeatureAccessGate feature="Metro"><GuideCategoryPage category="Metro & transit" /></FeatureAccessGate></Route>
          <Route path="/guide/streets"><FeatureAccessGate feature="Streets"><GuideCategoryPage category="Streets & neighborhoods" /></FeatureAccessGate></Route>
          <Route path="/guide/places"><FeatureAccessGate feature="Popular places"><GuideCategoryPage category="Places to see" /></FeatureAccessGate></Route>
          <Route path="/dashboard"><FeatureAccessGate feature="Dashboard"><Profile showProfileSummary={false} /></FeatureAccessGate></Route>
          <Route path="/sign-in/*?">
            <div className="auth-page"><div className="auth-intro"><LanguageMenu /><Link href="/" className="wordmark"><span className="mark">B</span><span><strong>Bangkok Travel Guide</strong><small>HOTELS · FOOD · TRANSIT · SIGHTS</small></span></Link><p>Sign in to continue<br /><em>your Bangkok plans.</em></p><span>Access your saved places and trip itineraries.</span></div><SignIn routing="path" path={`${basePath}/sign-in`} forceRedirectUrl={redirectUrl} signUpUrl={`${basePath}/sign-up${redirectQuery}`} /></div>
          </Route>
          <Route path="/sign-up/*?">
            <div className="auth-page"><div className="auth-intro"><LanguageMenu /><Link href="/" className="wordmark"><span className="mark">B</span><span><strong>Bangkok Travel Guide</strong><small>HOTELS · FOOD · TRANSIT · SIGHTS</small></span></Link><p>Create an account<br /><em>to plan your trip.</em></p><span>Save hotels, restaurants and sights, then add them to an itinerary.</span></div><SignUp routing="path" path={`${basePath}/sign-up`} forceRedirectUrl={redirectUrl} signInUrl={`${basePath}/sign-in${redirectQuery}`} /></div>
          </Route>
          <Route path="/profile"><FeatureAccessGate feature="Profile"><Profile /></FeatureAccessGate></Route>
          <Route path="/trips"><FeatureAccessGate feature="Plan a trip"><Trips /></FeatureAccessGate></Route>
          <Route path="/trips/:id"><FeatureAccessGate feature="Trip plan"><TripEditor /></FeatureAccessGate></Route>
          <Route path="/shared-trips/:token"><FeatureAccessGate feature="Shared trip"><SharedTripPage /></FeatureAccessGate></Route>
          <Route path="/community"><FeatureAccessGate feature="Community"><Community /></FeatureAccessGate></Route>
          <Route path="/photos"><FeatureAccessGate feature="Traveler photos"><Photos /></FeatureAccessGate></Route>
          <Route path="/moderation"><FeatureAccessGate feature="Moderation"><Moderation /></FeatureAccessGate></Route>
          <Route component={NotFound} />
        </Switch>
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
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f3efdf', color: '#28574f', textAlign: 'center' }}>
      <div>
        <p style={{ font: '11px var(--app-font-mono)', letterSpacing: '.12em', color: '#bd704e' }}>A WRONG TURN</p>
        <h1 style={{ font: '500 42px var(--app-font-serif)' }}>This page isn’t on the map.</h1>
        <Link href="/" style={{ color: '#28574f' }}>Back to the Bangkok guide</Link>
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
