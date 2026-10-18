import { useEffect } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { ProfileMenu } from './ProfileMenu';

const appRoutes = [
  '/',
  '/features',
  '/guide/hotels',
  '/guide/food',
  '/guide/metro',
  '/guide/streets',
  '/guide/places',
  '/dashboard',
  '/sign-in',
  '/sign-up',
  '/profile',
  '/trips',
  '/community',
  '/photos',
  '/moderation',
];

function isKnownRoute(path: string) {
  return appRoutes.includes(path)
    || /^\/trips\/[^/]+$/.test(path)
    || /^\/shared-trips\/[^/]+$/.test(path);
}

/** Keeps the existing page navs in place, applying one shared top-anchored treatment. */
export function ScrollNavbar() {
  const [pathname] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const showFallbackNav = pathname.startsWith('/sign-in')
    || pathname.startsWith('/sign-up')
    || !isKnownRoute(pathname);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.toggleAttribute('data-scroll-nav', window.scrollY > 72);
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('pageshow', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('pageshow', update);
      root.removeAttribute('data-scroll-nav');
    };
  }, [pathname]);

  if (!showFallbackNav) return null;

  return (
    <header className="scroll-nav-fallback" aria-label="Bangkok guide navigation">
      <Link className="wordmark" href="/" aria-label="Bangkok guide home">
        <span className="mark">B</span>
        <span><strong>Bangkok</strong><small>BANGKOK TRAVEL GUIDE</small></span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/">Home</Link>
        <Link href="/features">Features</Link>
        <LanguageMenu />
        {isLoaded && isSignedIn ? (
          <ProfileMenu />
        ) : (
          <div className="scroll-nav-auth">
            <Link href="/sign-in" data-testid="link-scroll-sign-in">Sign in</Link>
            <Link className="scroll-nav-signup" href="/sign-up" data-testid="link-scroll-sign-up">Sign up</Link>
          </div>
        )}
      </nav>
    </header>
  );
}
