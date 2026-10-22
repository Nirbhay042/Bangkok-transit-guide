import { useEffect } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { ProfileMenu } from './ProfileMenu';

/** Shows one compact, shared navigation card after the traveler scrolls. */
export function ScrollNavbar() {
  const [pathname] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();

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

  return (
    <header className="scroll-nav-fallback" aria-label="Bangkok guide navigation">
      <nav aria-label="Main navigation">
        <Link href="/">Home</Link>
        <Link href="/features">Features</Link>
        {isLoaded && isSignedIn ? (
          <>
            <Link href="/dashboard" data-testid="link-scroll-dashboard">Dashboard</Link>
            <Link href="/trips" data-testid="link-scroll-plan-trip">Plan a trip</Link>
            <LanguageMenu />
            <ProfileMenu />
          </>
        ) : (
          <>
            <LanguageMenu />
            <div className="scroll-nav-auth">
              <Link href="/sign-in" data-testid="link-scroll-sign-in">Sign in</Link>
              <Link className="scroll-nav-signup" href="/sign-up" data-testid="link-scroll-sign-up">Sign up</Link>
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
