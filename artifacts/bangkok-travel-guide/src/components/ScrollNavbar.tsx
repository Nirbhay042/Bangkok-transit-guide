import { useEffect, useState, type MouseEvent } from 'react';
import { useAuth } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { ProfileMenu } from './ProfileMenu';
import { categories, type GuideCategory } from '../data/guide';

function scrollToHomeFeatures() {
  const target = document.getElementById('homepage-features');
  if (!target) return false;

  target.classList.add('motion-visible');
  if (window.location.hash !== '#homepage-features') {
    window.history.pushState(null, '', '#homepage-features');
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
  const [pathname, setLocation] = useLocation();
  const { isLoaded, isSignedIn } = useAuth();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [homeSection, setHomeSection] = useState<'home' | 'features'>('home');
  const [pendingHomeFeatures, setPendingHomeFeatures] = useState(false);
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

  useEffect(() => {
    if (!pendingHomeFeatures || currentPath !== '/') return;

    let attempts = 0;
    let frame = 0;
    const scrollWhenReady = () => {
      if (scrollToHomeFeatures()) {
        setPendingHomeFeatures(false);
        return;
      }
      attempts += 1;
      if (attempts < 120) {
        frame = window.requestAnimationFrame(scrollWhenReady);
      } else {
        setPendingHomeFeatures(false);
      }
    };
    frame = window.requestAnimationFrame(scrollWhenReady);
    return () => window.cancelAnimationFrame(frame);
  }, [currentPath, pendingHomeFeatures]);

  const handleFeaturesClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (currentPath !== '/') {
      setPendingHomeFeatures(true);
      setLocation('/');
      return;
    }
    scrollToHomeFeatures();
  };

  return (
    <header className="scroll-nav-fallback" aria-label="Bangkok guide navigation">
      <nav aria-label="Main navigation">
        <Link href="/" aria-current={currentPath === '/' && homeSection === 'home' ? 'page' : undefined}>Home</Link>
        <a href="/#homepage-features" onClick={handleFeaturesClick} aria-current={currentPath === '/' && homeSection === 'features' ? 'page' : undefined}>Features</a>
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
