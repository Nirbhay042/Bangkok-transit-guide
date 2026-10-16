import { useEffect, useRef } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/shared/keys';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import Home from './pages/Home';
import FeaturesPage from './pages/FeaturesPage';
import GuideCategoryPage from './pages/GuideCategoryPage';
import Profile from './pages/Profile';
import Trips from './pages/Trips';
import TripEditor from './pages/TripEditor';
import SharedTripPage from './pages/SharedTrip';
import Community from './pages/Community';
import Moderation from './pages/Moderation';
import Photos from './pages/Photos';
import { SiteMotion } from './components/SiteMotion';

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

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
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
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Welcome back', subtitle: 'Your Bangkok plans are right where you left them.' } },
        signUp: { start: { title: 'Make room for Bangkok', subtitle: 'Save the places you want to remember.' } },
      }}
      routerPush={(to: string) => setLocation(stripBase(to))}
      routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <SiteMotion />
        <ClerkCacheInvalidator />
        <Switch>
          <Route path="/"><Home /></Route>
          <Route path="/features"><FeaturesPage /></Route>
          <Route path="/guide/hotels"><GuideCategoryPage category="Hotels" /></Route>
          <Route path="/guide/food"><GuideCategoryPage category="Food & drink" /></Route>
          <Route path="/guide/metro"><GuideCategoryPage category="Metro & transit" /></Route>
          <Route path="/guide/streets"><GuideCategoryPage category="Streets & neighborhoods" /></Route>
          <Route path="/guide/places"><GuideCategoryPage category="Places to see" /></Route>
          <Route path="/dashboard"><Profile /></Route>
          <Route path="/sign-in/*?">
            <div className="auth-page"><div className="auth-intro"><Link href="/" className="wordmark"><span className="mark">B</span><span><strong>Bangkok, in good company</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span></Link><p>Arrive curious.<br /><em>Leave with a city of your own.</em></p><span>Thoughtful local notes, saved plans and good company.</span></div><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div>
          </Route>
          <Route path="/sign-up/*?">
            <div className="auth-page"><div className="auth-intro"><Link href="/" className="wordmark"><span className="mark">B</span><span><strong>Bangkok, in good company</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span></Link><p>Make your first visit<br /><em>feel a little more local.</em></p><span>Keep your favorite finds together and share a plan with your people.</span></div><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>
          </Route>
          <Route path="/profile"><Profile /></Route>
          <Route path="/trips"><Trips /></Route>
          <Route path="/trips/:id"><TripEditor /></Route>
          <Route path="/shared-trips/:token"><SharedTripPage /></Route>
          <Route path="/community"><Community /></Route>
          <Route path="/photos"><Photos /></Route>
          <Route path="/moderation"><Moderation /></Route>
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
    <WouterRouter base={basePath}>
      <AuthPages />
    </WouterRouter>
  );
}

export default App;
