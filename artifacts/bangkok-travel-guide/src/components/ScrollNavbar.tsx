import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { ProfileMenu } from './ProfileMenu';
import { categories, type GuideCategory } from '../data/guide';

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'food',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'streets',
  'Places to see': 'places',
};

const categoryLabels: Record<GuideCategory, string> = {
  Hotels: 'Hotels',
  'Food & drink': 'Eat',
  'Metro & transit': 'Metro',
  'Streets & neighborhoods': 'Streets',
  'Places to see': 'Popular places',
};

/** Shows one compact, shared navigation card after the traveler scrolls. */
export function ScrollNavbar() {
  const [pathname] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [homeSection, setHomeSection] = useState<'home' | 'features'>('home');
  const currentCategory = categories.find((category) => {
    const categoryPath = `/guide/${categoryIds[category]}`;
    return currentPath === categoryPath || currentPath.startsWith(`${categoryPath}/`);
  });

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

  useEffect(() => {
    if (currentPath !== '/') {
      setHomeSection('home');
      return;
    }
    const updateHomeSection = () => {
      const section = document.getElementById('homepage-features');
      if (!section) return;
      const bounds = section.getBoundingClientRect();
      setHomeSection(bounds.top <= 150 && bounds.bottom > 150 ? 'features' : 'home');
    };
    updateHomeSection();
    window.addEventListener('scroll', updateHomeSection, { passive: true });
    window.addEventListener('resize', updateHomeSection);
    return () => {
      window.removeEventListener('scroll', updateHomeSection);
      window.removeEventListener('resize', updateHomeSection);
    };
  }, [currentPath]);

  return (
    <header className="scroll-nav-fallback" aria-label="Bangkok guide navigation">
      <nav aria-label="Main navigation">
        <Link href="/" aria-current={currentPath === '/' && homeSection === 'home' ? 'page' : undefined}>Home</Link>
        <Link href="/features" aria-current={currentPath === '/features' || (currentPath === '/' && homeSection === 'features') ? 'page' : undefined}>Features</Link>
        {isLoaded && isSignedIn ? (
          <>
            {currentCategory && (
              <Link
                href={`/guide/${categoryIds[currentCategory]}`}
                aria-current="page"
                data-testid={`link-scroll-category-${categoryIds[currentCategory]}`}
              >{categoryLabels[currentCategory]}</Link>
            )}
            {currentPath === '/moderation' && <Link href="/moderation" aria-current="page">Moderation</Link>}
            <Link href="/dashboard" aria-current={currentPath === '/dashboard' ? 'page' : undefined} data-testid="link-scroll-dashboard">Dashboard</Link>
            <Link href="/trips" aria-current={currentPath === '/trips' || currentPath.startsWith('/trips/') || currentPath.startsWith('/shared-trips/') ? 'page' : undefined} data-testid="link-scroll-plan-trip">Plan a trip</Link>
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
