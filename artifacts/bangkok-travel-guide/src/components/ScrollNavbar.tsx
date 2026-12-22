import { useEffect, useState, type MouseEvent } from 'react';
import { useAuth } from '../lib/auth-client';
import { Link, useLocation } from 'wouter';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { ProfileMenu } from './ProfileMenu';
import { travelerNavigationCategories, type GuideCategory } from '../data/guide';
import { useAdminAccess } from '../hooks/useAdminAccess';

function scrollToHomeSection(targetId: 'homepage-features' | 'bangkok-highlights') {
  const target = document.getElementById(targetId);
  if (!target) return false;

  target.classList.add('motion-visible');
  if (window.location.hash !== `#${targetId}`) {
    window.history.pushState(null, '', `#${targetId}`);
  }
  const scrollNav = document.querySelector<HTMLElement>('.scroll-nav-fallback');
  const topOffset = Math.max(80, (scrollNav?.offsetHeight ?? 0) + 20);
  const targetTop = target.getBoundingClientRect().top + window.scrollY;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({
    top: Math.max(0, targetTop - topOffset),
    left: 0,
    behavior: prefersReducedMotion ? 'instant' : 'smooth',
  });
  return true;
}

function scrollHomeToTop() {
  if (window.location.hash) window.history.replaceState(null, '', '/');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, left: 0, behavior: prefersReducedMotion ? 'instant' : 'smooth' });
}

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'restaurants',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'markets',
  'Places to see': 'attractions',
};

const categoryLabels: Record<GuideCategory, string> = {
  Hotels: 'Hotels',
  'Food & drink': 'Restaurants',
  'Metro & transit': 'Metro',
  'Streets & neighborhoods': 'Markets',
  'Places to see': 'Attractions',
};

/** Shows the matching home or traveler navigation after the page is scrolled. */
export function ScrollNavbar() {
  const [pathname] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const { canAdmin } = useAdminAccess();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [homeSection, setHomeSection] = useState<'home' | 'features' | 'places'>('home');
  const isHomePage = currentPath === '/';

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
    if (!isHomePage) {
      setHomeSection('home');
      return;
    }
    const updateHomeSection = () => {
      const features = document.getElementById('homepage-features')?.getBoundingClientRect();
      const highlights = document.getElementById('bangkok-highlights')?.getBoundingClientRect();
      if (features && features.top <= 150 && features.bottom > 150) {
        setHomeSection('features');
      } else if (highlights && highlights.top <= 150 && highlights.bottom > 150) {
        setHomeSection('places');
      } else {
        setHomeSection('home');
      }
    };
    updateHomeSection();
    window.addEventListener('scroll', updateHomeSection, { passive: true });
    window.addEventListener('resize', updateHomeSection);
    return () => {
      window.removeEventListener('scroll', updateHomeSection);
      window.removeEventListener('resize', updateHomeSection);
    };
  }, [isHomePage]);

  const handleHomeSectionClick = (event: MouseEvent<HTMLAnchorElement>, targetId: 'homepage-features' | 'bangkok-highlights') => {
    event.preventDefault();
    scrollToHomeSection(targetId);
  };

  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    scrollHomeToTop();
  };

  return (
    <header className={`scroll-nav-fallback${isHomePage ? ' scroll-nav-fallback--home' : ' scroll-nav-fallback--planner'}`} aria-label="Bangkok Transit Guide navigation">
      <nav aria-label="Main navigation">
        {isHomePage ? (
          <>
            <a href="/#top" onClick={handleHomeClick} aria-current={homeSection === 'home' ? 'page' : undefined}>Home</a>
            <a href="/#homepage-features" onClick={(event) => handleHomeSectionClick(event, 'homepage-features')} aria-current={homeSection === 'features' ? 'page' : undefined}>Features</a>
            <Link href="/guide/metro" data-testid="link-scroll-guide">Guide</Link>
            <a href="/#bangkok-highlights" onClick={(event) => handleHomeSectionClick(event, 'bangkok-highlights')} aria-current={homeSection === 'places' ? 'page' : undefined}>Attractions</a>
            <Link href="/community" data-testid="link-scroll-community">Community</Link>
            {canAdmin && <>
              <Link href="/plan-a-trip" data-testid="link-scroll-plan-trip">Plan a trip</Link>
              <Link href="/photos" data-testid="link-scroll-traveler-photos">Traveler photos</Link>
            </>}
            <LanguageMenu />
            {isLoaded && isSignedIn ? <ProfileMenu iconOnly /> : isLoaded && (
              <div className="scroll-nav-auth">
                <Link href="/sign-in" data-testid="link-scroll-sign-in">Sign in</Link>
                <Link className="scroll-nav-signup" href="/sign-up" data-testid="link-scroll-sign-up">Sign up</Link>
              </div>
            )}
          </>
        ) : isLoaded && isSignedIn ? (
          <>
            {travelerNavigationCategories.map((category) => (
              <Link
                key={category}
                href={`/guide/${categoryIds[category]}`}
                aria-current={currentPath === `/guide/${categoryIds[category]}` || currentPath.startsWith(`/guide/${categoryIds[category]}/`) ? 'page' : undefined}
                data-testid={`link-scroll-category-${categoryIds[category]}`}
              >{categoryLabels[category]}</Link>
            ))}
            <Link href="/community" aria-current={currentPath.startsWith('/community') ? 'page' : undefined} data-testid="link-scroll-community">Community</Link>
            {canAdmin && <>
              <Link href="/plan-a-trip" aria-current={currentPath === '/plan-a-trip' || currentPath.startsWith('/plan-a-trip/') || currentPath.startsWith('/shared-trips/') ? 'page' : undefined} data-testid="link-scroll-plan-trip">Plan a trip</Link>
              <Link href="/photos" aria-current={currentPath.startsWith('/photos') ? 'page' : undefined} data-testid="link-scroll-traveler-photos">Traveler photos</Link>
            </>}
            <ProfileMenu iconOnly />
          </>
        ) : (
          <>
            <Link href="/community" aria-current={currentPath.startsWith('/community') ? 'page' : undefined} data-testid="link-scroll-community">Community</Link>
            <LanguageMenu />
            {isLoaded && <div className="scroll-nav-auth">
              <Link href="/sign-in" data-testid="link-scroll-sign-in">Sign in</Link>
              <Link className="scroll-nav-signup" href="/sign-up" data-testid="link-scroll-sign-up">Sign up</Link>
            </div>}
          </>
        )}
      </nav>
    </header>
  );
}
