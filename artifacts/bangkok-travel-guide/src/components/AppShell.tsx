import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { useAuth } from '@clerk/react';
import { ArrowUpRight, Compass, ShieldCheck } from 'lucide-react';
import { getCheckModerationAccessQueryKey, useCheckModerationAccess, useHealthCheck } from '@workspace/api-client-react';
import { categories, type GuideCategory } from '../data/guide';
import { ProfileMenu } from './ProfileMenu';

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'food',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'streets',
  'Places to see': 'places',
};

function categoryLabel(category: GuideCategory) {
  if (category === 'Food & drink') return 'Eat';
  if (category === 'Metro & transit') return 'Metro';
  if (category === 'Streets & neighborhoods') return 'Streets';
  if (category === 'Places to see') return 'Popular places';
  return category;
}

export function AppShell({ children, eyebrow, title, intro, actions, authRedirectTo }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  authRedirectTo?: string;
}) {
  const { isSignedIn, isLoaded } = useAuth();
  const health = useHealthCheck({ request: { credentials: 'include' } });
  const moderationAccess = useCheckModerationAccess({
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getCheckModerationAccessQueryKey() },
    request: { credentials: 'include' },
  });
  return (
    <div className="planner-shell">
      <header className="planner-topbar">
        <Link className="wordmark" href="/"><span className="mark">B</span><span><strong>Bangkok</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span></Link>
        <nav className="planner-nav" aria-label="Main navigation">
          {isLoaded && isSignedIn ? (
            <>
              <Link href="/" data-testid="link-home"><Compass size={15} /> Home</Link>
              <Link href="/dashboard" data-testid="link-dashboard">Dashboard</Link>
              <Link href="/features" data-testid="link-features">Features</Link>
              {categories.map((category) => (
                <Link key={category} href={`/guide/${categoryIds[category]}`} data-testid={`link-category-${categoryIds[category]}`}>
                  {categoryLabel(category)}
                </Link>
              ))}
              <Link href="/trips" data-testid="link-plan-trip">Plan a trip</Link>
              {moderationAccess.data?.canModerate && <Link href="/moderation" data-testid="link-moderation"><ShieldCheck size={15} /> Moderation</Link>}
              <ProfileMenu />
            </>
          ) : (
            <>
              <Link href="/" data-testid="link-home"><Compass size={15} /> Home</Link>
              <Link href="/features" data-testid="link-features">Features</Link>
              <Link className="nav-signin" href={`/sign-in${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} data-testid="link-sign-in">Sign in</Link>
              <Link className="nav-signup" href={`/sign-up${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} data-testid="link-sign-up">Sign up</Link>
            </>
          )}
        </nav>
      </header>
      <main className="planner-main">
        <div className="planner-heading">
          <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>
          {actions && <div className="planner-heading-actions">{actions}</div>}
        </div>
        {children}
      </main>
      <footer className="planner-footer"><span>Bangkok, in good company</span><span>Local knowledge, shared thoughtfully.</span><span className={`service-status ${health.isError ? 'offline' : ''}`}><i />{health.isError ? 'Some notes may be unavailable' : health.data?.status === 'ok' ? 'Guide services online' : 'Checking guide services'}</span><Link href="/">Back to the city guide</Link></footer>
    </div>
  );
}

export function SignInNudge({ children = 'Sign in to save this for your trip.' }: { children?: string }) {
  return <div className="signin-nudge"><span>{children}</span><Link href="/sign-in">Sign in <ArrowUpRight size={14} /></Link></div>;
}

export function LoadingPanel({ label = 'Gathering your Bangkok notes' }: { label?: string }) {
  return <div className="loading-panel" role="status"><span className="skeleton-bar" /><span className="skeleton-bar short" /><span className="skeleton-bar" /><small>{label}</small></div>;
}

export function ErrorPanel({ message = 'We could not load this just now.', retry }: { message?: string; retry?: () => void }) {
  return <div className="error-panel" role="alert"><strong>A small detour.</strong><p>{message}</p>{retry && <button className="button-secondary" onClick={retry}>Try again</button>}</div>;
}
