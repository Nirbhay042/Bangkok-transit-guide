import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { ArrowUpRight, Compass, ShieldCheck } from 'lucide-react';
import { getCheckModerationAccessQueryKey, useCheckModerationAccess, useHealthCheck } from '@workspace/api-client-react';
import { categories, type GuideCategory } from '../data/guide';
import { ProfileMenu } from './ProfileMenu';
import { LanguageMenu } from '../i18n/LanguageMenu';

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

export function AppShell({ children, eyebrow, title, intro, actions, authRedirectTo, preserveTitle = false, className }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  authRedirectTo?: string;
  preserveTitle?: boolean;
  className?: string;
}) {
  const [pathname] = useLocation();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const isTripPath = currentPath === '/trips'
    || currentPath.startsWith('/trips/')
    || currentPath.startsWith('/shared-trips/');
  const { isSignedIn, isLoaded } = useAuth();
  const health = useHealthCheck({ request: { credentials: 'include' } });
  const moderationAccess = useCheckModerationAccess({
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getCheckModerationAccessQueryKey() },
    request: { credentials: 'include' },
  });
  return (
    <div className={`planner-shell${className ? ` ${className}` : ''}`}>
      <header className="planner-topbar">
        <Link className="wordmark" href="/"><span className="mark">B</span><span><strong>Bangkok</strong><small>BANGKOK TRAVEL GUIDE</small></span></Link>
        <nav className="planner-nav" aria-label="Main navigation">
          {isLoaded && isSignedIn ? (
            <>
              {currentPath === '/features' && <Link href="/features" aria-current="page" className="nav-current" data-testid="link-features">Features</Link>}
              <Link href="/dashboard" aria-current={currentPath === '/dashboard' ? 'page' : undefined} className={currentPath === '/dashboard' ? 'nav-current' : undefined} data-testid="link-dashboard">Dashboard</Link>
              {categories.map((category) => (
                <Link
                  key={category}
                  href={`/guide/${categoryIds[category]}`}
                  aria-current={currentPath === `/guide/${categoryIds[category]}` || currentPath.startsWith(`/guide/${categoryIds[category]}/`) ? 'page' : undefined}
                  className={currentPath === `/guide/${categoryIds[category]}` || currentPath.startsWith(`/guide/${categoryIds[category]}/`) ? 'nav-current' : undefined}
                  data-testid={`link-category-${categoryIds[category]}`}
                >
                  {categoryLabel(category)}
                </Link>
              ))}
              {moderationAccess.data?.canModerate && <Link href="/moderation" aria-current={currentPath === '/moderation' ? 'page' : undefined} className={currentPath === '/moderation' ? 'nav-current' : undefined} data-testid="link-moderation"><ShieldCheck size={15} /> Moderation</Link>}
              <Link href="/trips" aria-current={isTripPath ? 'page' : undefined} className={isTripPath ? 'nav-current' : undefined} data-testid="link-plan-trip">Plan a trip</Link>
              <LanguageMenu />
              <ProfileMenu />
            </>
          ) : (
            <>
              {currentPath === '/features' && <Link href="/features" aria-current="page" className="nav-current" data-testid="link-features">Features</Link>}
              <LanguageMenu />
              <Link className="nav-signin" href={`/sign-in${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} data-testid="link-sign-in">Sign in</Link>
              <Link className="nav-signup" href={`/sign-up${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} data-testid="link-sign-up">Sign up</Link>
            </>
          )}
        </nav>
      </header>
      <main className="planner-main">
        <div className="planner-heading">
          <div><div className="eyebrow">{eyebrow}</div><h1 translate={preserveTitle ? 'no' : undefined}>{title}</h1>{intro && <p>{intro}</p>}</div>
          {actions && <div className="planner-heading-actions">{actions}</div>}
        </div>
        {children}
      </main>
      <footer className="planner-footer"><span>Bangkok Travel Guide</span><span>Hotels, food, transit and places to visit.</span><span className={`service-status ${health.isError ? 'offline' : ''}`}><i />{health.isError ? 'Some guide details may be unavailable' : health.data?.status === 'ok' ? 'Guide services online' : 'Checking guide services'}</span><Link href="/">Back to the guide</Link></footer>
    </div>
  );
}

export function SignInNudge({ children = 'Sign in to save this for your trip.' }: { children?: string }) {
  return <div className="signin-nudge"><span>{children}</span><Link href="/sign-in">Sign in <ArrowUpRight size={14} /></Link></div>;
}

export function LoadingPanel({ label = 'Loading Bangkok guide' }: { label?: string }) {
  return <div className="loading-panel" role="status"><span className="skeleton-bar" /><span className="skeleton-bar short" /><span className="skeleton-bar" /><small>{label}</small></div>;
}

export function ErrorPanel({ message = 'We could not load this just now.', retry }: { message?: string; retry?: () => void }) {
  return <div className="error-panel" role="alert"><strong>Something went wrong.</strong><p>{message}</p>{retry && <button className="button-secondary" onClick={retry}>Try again</button>}</div>;
}
