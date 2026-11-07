import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { ArrowUpRight, Bell, Camera, Menu, MessageCircle, Settings, UserRound, X } from 'lucide-react';
import { travelerNavigationCategories, type GuideCategory } from '../data/guide';
import { ProfileMenu } from './ProfileMenu';
import { TransitBrandMark } from './TransitBrandMark';
import { MobileGuideNav } from './MobileGuideNav';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'food',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'streets',
  'Places to see': 'places',
};

function HomeStyleMobileNavbar({ isTraveler, currentPath }: { isTraveler: boolean; currentPath: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setLocation] = useLocation();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!navRef.current?.contains(target) && !toggleRef.current?.contains(target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
  }, [menuOpen]);

  const goToHomeSection = (section: 'homepage-features' | 'attractions' | 'pricing') => {
    setMenuOpen(false);
    setLocation(`/#${section}`);
  };

  return (
    <header className="topbar home-topbar">
      <Link className="wordmark" href="/" aria-label="Bangkok Transit Guide home" onClick={() => setMenuOpen(false)}>
        <span className="brand-logo-mark"><TransitBrandMark /></span>
      </Link>
      <button
        ref={toggleRef}
        className="menu-toggle"
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
        aria-expanded={menuOpen}
        aria-controls="home-main-navigation"
        data-testid="button-home-style-mobile-menu"
      >
        {menuOpen ? <X size={22} /> : <Menu size={22} />}
      </button>
      <nav
        ref={navRef}
        id="home-main-navigation"
        className={`top-nav${menuOpen ? ' open' : ''}`}
        aria-label={isTraveler ? 'Traveler navigation' : 'Public navigation'}
      >
        <Link href="/" onClick={() => setMenuOpen(false)}>Home</Link>
        <a href="/#homepage-features" onClick={(event) => { event.preventDefault(); goToHomeSection('homepage-features'); }}>Features</a>
        <a href="/#attractions" onClick={(event) => { event.preventDefault(); goToHomeSection('attractions'); }}>Attractions</a>
        <a href="/#pricing" onClick={(event) => { event.preventDefault(); goToHomeSection('pricing'); }}>Pricing</a>
        <Link href="/about" onClick={() => setMenuOpen(false)} aria-current={currentPath === '/about' ? 'page' : undefined}>About</Link>
        {isTraveler && <Link href="/dashboard" onClick={() => setMenuOpen(false)}>Map</Link>}
        {isTraveler && <Link className="home-mobile-menu-link" href="/trips" onClick={() => setMenuOpen(false)}>Plan a trip</Link>}
        {isTraveler && (
          <Link className="home-mobile-menu-link" href="/profile" onClick={() => setMenuOpen(false)}>
            <UserRound size={16} aria-hidden="true" /> Profile
          </Link>
        )}
        <Link
          className="home-mobile-menu-link"
          href="/settings"
          onClick={() => setMenuOpen(false)}
          aria-current={currentPath === '/settings' ? 'page' : undefined}
        >
          <Settings size={16} aria-hidden="true" /> Settings
        </Link>
        <LanguageMenu />
      </nav>
      <div className="home-nav-actions">
        <Link className="home-icon-action" href="/notifications" aria-label="Notifications" title="Notifications">
          <Bell size={18} aria-hidden="true" />
        </Link>
        {!isTraveler && (
          <div className="auth-actions" aria-label="Account">
            <Link className="auth-link-sign-in" href="/sign-in">Sign in</Link>
            <Link className="auth-link-sign-up" href="/sign-up">Sign up</Link>
          </div>
        )}
      </div>
    </header>
  );
}

function categoryLabel(category: GuideCategory) {
  if (category === 'Food & drink') return 'Eat';
  if (category === 'Metro & transit') return 'Metro';
  if (category === 'Streets & neighborhoods') return 'Markets';
  if (category === 'Places to see') return 'Attractions';
  return category;
}

export function AppShell({ children, eyebrow, title, intro, actions, authRedirectTo, preserveTitle = false, className, hideFooter = false }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  authRedirectTo?: string;
  preserveTitle?: boolean;
  className?: string;
  hideFooter?: boolean;
}) {
  const [pathname] = useLocation();
  const { locale } = useLanguage();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const isTravelerHub = ['/profile', '/community', '/photos'].some((path) => currentPath === path || currentPath.startsWith(`${path}/`));
  const guideCategoryPaths = ['/guide/hotels', '/guide/metro', '/guide/food', '/guide/places', '/guide/streets'];
  const isGuideCategoryPage = guideCategoryPaths.some((path) => currentPath === path || currentPath.startsWith(`${path}/`));
  const shouldHideFooter = hideFooter || isGuideCategoryPage;
  const hasMobileGuideNav = currentPath === '/dashboard' || isGuideCategoryPage;
  const useHomeStyleMobileNav = currentPath === '/about' || currentPath === '/settings';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!navRef.current?.contains(target) && !menuToggleRef.current?.contains(target)) setMobileNavOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
  }, [mobileNavOpen]);
  const isTripPath = currentPath === '/trips'
    || currentPath.startsWith('/trips/')
    || currentPath.startsWith('/shared-trips/');
  const { isSignedIn, isLoaded } = useAuth();
  const shellClasses = [
    'planner-shell',
    currentPath === '/dashboard' ? 'planner-shell--map-page' : '',
    isGuideCategoryPage ? 'planner-shell--category-page' : '',
    hasMobileGuideNav ? 'planner-shell--mobile-guide-nav' : '',
    useHomeStyleMobileNav ? 'planner-shell--home-mobile-nav' : '',
    className ?? '',
  ].filter(Boolean).join(' ');
  const footerFeatures = [
    { href: '/dashboard', label: 'Map' },
    { href: '/guide/hotels', label: 'Hotels' },
    { href: '/guide/food', label: 'Eat' },
    { href: '/guide/metro', label: 'Metro' },
    { href: '/guide/streets', label: 'Markets' },
    { href: '/guide/places', label: 'Popular places' },
    { href: '/trips', label: 'Plan a trip' },
    { href: '/community', label: 'Community' },
    { href: '/photos', label: 'Traveler photos' },
    { href: '/about', label: 'About' },
    { href: '/privacy-policy', label: 'Privacy Policy' },
    { href: '/terms-of-use', label: 'Terms of Use' },
  ];
  return (
      <div className={shellClasses}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {useHomeStyleMobileNav && (
        <div className="home-mobile-nav-shell" id="top">
          <HomeStyleMobileNavbar isTraveler={Boolean(isLoaded && isSignedIn)} currentPath={currentPath} />
        </div>
      )}
      <header className="planner-topbar">
        <Link className="wordmark" href="/" aria-label="Bangkok Transit Guide home"><span className="brand-logo-mark"><TransitBrandMark /></span></Link>
        <button
          ref={menuToggleRef}
          type="button"
          className="planner-menu-toggle"
          aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={mobileNavOpen}
          aria-controls="planner-main-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
          data-testid="button-planner-menu"
        >
          {mobileNavOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav ref={navRef} id="planner-main-navigation" className={`planner-nav${mobileNavOpen ? ' open' : ''}`} aria-label="Main navigation">
          {isLoaded && isSignedIn ? (
            <>
              <Link href="/dashboard" onClick={() => setMobileNavOpen(false)} aria-current={currentPath === '/dashboard' ? 'page' : undefined} className={currentPath === '/dashboard' ? 'nav-current' : undefined} data-testid="link-dashboard">Map</Link>
              {travelerNavigationCategories.map((category) => (
                <Link
                  key={category}
                  href={`/guide/${categoryIds[category]}`}
                  onClick={() => setMobileNavOpen(false)}
                  aria-current={currentPath === `/guide/${categoryIds[category]}` || currentPath.startsWith(`/guide/${categoryIds[category]}/`) ? 'page' : undefined}
                  className={currentPath === `/guide/${categoryIds[category]}` || currentPath.startsWith(`/guide/${categoryIds[category]}/`) ? 'nav-current' : undefined}
                  data-testid={`link-category-${categoryIds[category]}`}
                  data-nav-category={categoryIds[category]}
                >
                  {categoryLabel(category)}
                </Link>
              ))}
              <Link href="/trips" onClick={() => setMobileNavOpen(false)} aria-current={isTripPath ? 'page' : undefined} className={isTripPath ? 'nav-current' : undefined} data-testid="link-plan-trip" data-nav-plan-trip="true">Plan a trip</Link>
              <ProfileMenu />
            </>
          ) : (
            <>
              <LanguageMenu />
              <Link className="nav-signin" href={`/sign-in${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} onClick={() => setMobileNavOpen(false)} data-testid="link-sign-in">Sign in</Link>
              <Link className="nav-signup" href={`/sign-up${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} onClick={() => setMobileNavOpen(false)} data-testid="link-sign-up">Sign up</Link>
            </>
          )}
        </nav>
      </header>
      <main className="planner-main" id="main-content" tabIndex={-1}>
        <div className={isTravelerHub ? 'traveler-hub-layout' : undefined}>
          {isTravelerHub && <nav className="traveler-hub-nav" aria-label={getStaticTranslation(locale, 'Traveler sections')}>
            <span className="traveler-hub-nav__label">{getStaticTranslation(locale, 'YOUR BANGKOK')}</span>
            <Link href="/profile" aria-current={currentPath === '/profile' ? 'page' : undefined} className={currentPath === '/profile' ? 'active' : ''} data-testid="link-hub-profile"><UserRound size={16} /><span>{getStaticTranslation(locale, 'Your Profile')}</span></Link>
            <Link href="/community" aria-current={currentPath === '/community' ? 'page' : undefined} className={currentPath === '/community' ? 'active' : ''} data-testid="link-hub-community"><MessageCircle size={16} /><span>{getStaticTranslation(locale, 'Community')}</span></Link>
            <Link href="/photos" aria-current={currentPath === '/photos' ? 'page' : undefined} className={currentPath === '/photos' ? 'active' : ''} data-testid="link-hub-photos"><Camera size={16} /><span>{getStaticTranslation(locale, 'Traveler Photos')}</span></Link>
          </nav>}
          <div className="traveler-hub-content">
            <div className="planner-heading">
              <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1 translate={preserveTitle ? 'no' : undefined}>{title}</h1>{intro && <p>{intro}</p>}</div>
              {actions && <div className="planner-heading-actions">{actions}</div>}
            </div>
            {children}
          </div>
        </div>
      </main>
      {hasMobileGuideNav && <MobileGuideNav currentPath={currentPath} />}
      {!shouldHideFooter && <footer className="planner-footer">
        <div className="planner-footer__intro">
          <Link className="planner-footer__brand" href="/" aria-label="Bangkok Transit Guide home">
            <span className="brand-logo-mark"><TransitBrandMark /></span>
            <strong>Bangkok Transit Guide</strong>
          </Link>
          <strong>{getStaticTranslation(locale, 'Explore the guide')}</strong>
          <span>{getStaticTranslation(locale, 'Search the map, save places, plan trips and browse traveler photos.')}</span>
        </div>
        <nav className="planner-footer__features" aria-label={getStaticTranslation(locale, 'Guide features')}>
          {footerFeatures.map(({ href, label }) => (
            <Link key={href} href={href}>{getStaticTranslation(locale, label)}</Link>
          ))}
        </nav>
      </footer>}
    </div>
  );
}

export function SignInNudge({ children = 'Sign in to save this for your trip.' }: { children?: string }) {
  return <div className="signin-nudge"><span>{children}</span><Link href="/sign-in">Sign in <ArrowUpRight size={14} /></Link></div>;
}

export function LoadingPanel({ label = 'Loading Bangkok Transit Guide' }: { label?: string }) {
  return <div className="loading-panel" role="status"><span className="skeleton-bar" /><span className="skeleton-bar short" /><span className="skeleton-bar" /><small>{label}</small></div>;
}

export function ErrorPanel({ message = 'We could not load this just now.', retry }: { message?: string; retry?: () => void }) {
  return <div className="error-panel" role="alert"><strong>Something went wrong.</strong><p>{message}</p>{retry && <button className="button-secondary" onClick={retry}>Try again</button>}</div>;
}
