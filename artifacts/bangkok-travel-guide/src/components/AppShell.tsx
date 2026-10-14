import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { useAuth, useClerk, useUser } from '@clerk/react';
import { ArrowUpRight, Camera, Compass, LogOut, Map, MessageCircle, ShieldCheck, UserRound } from 'lucide-react';
import { getCheckModerationAccessQueryKey, useCheckModerationAccess, useHealthCheck } from '@workspace/api-client-react';

export function AppShell({ children, eyebrow, title, intro, actions }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
}) {
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const health = useHealthCheck({ request: { credentials: 'include' } });
  const moderationAccess = useCheckModerationAccess({
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getCheckModerationAccessQueryKey() },
    request: { credentials: 'include' },
  });
  return (
    <div className="planner-shell">
      <header className="planner-topbar">
        <Link className="wordmark" href="/"><span className="mark">B</span><span><strong>Bangkok, in good company</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span></Link>
        <nav className="planner-nav" aria-label="Main navigation">
          <Link href="/" data-testid="link-guide"><Compass size={15} /> Guide</Link>
          <Link href="/trips" data-testid="link-trips"><Map size={15} /> My trips</Link>
          <Link href="/community" data-testid="link-community"><MessageCircle size={15} /> Community</Link>
          <Link href="/photos" data-testid="link-photos"><Camera size={15} /> Photos</Link>
          {isLoaded && isSignedIn && moderationAccess.data?.canModerate && <Link href="/moderation" data-testid="link-moderation"><ShieldCheck size={15} /> Moderation</Link>}
          {isLoaded && isSignedIn ? <Link href="/profile" data-testid="link-profile"><UserRound size={15} /> {user?.firstName || 'Profile'}</Link> : <Link className="nav-signin" href="/sign-in" data-testid="link-sign-in">Sign in <ArrowUpRight size={13} /></Link>}
          {isLoaded && isSignedIn && <button className="signout-link" onClick={() => signOut({ redirectUrl: basePath || '/' })} aria-label="Sign out" data-testid="button-sign-out"><LogOut size={15} /></button>}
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
