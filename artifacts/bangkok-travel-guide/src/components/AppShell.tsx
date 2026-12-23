import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  getGetPublicSiteSettingsQueryKey,
  getListPublicAnnouncementsQueryKey,
  useGetPublicSiteSettings,
  useListPublicAnnouncements,
} from '@workspace/api-client-react';
import { useQuery } from '@tanstack/react-query';
import { LANGUAGE_OPTIONS, type AppLocale } from '../i18n/LanguageProvider';
import { Link, useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { useAdminAccess } from '../hooks/useAdminAccess';
import { ArrowUpRight, Bell, Bus, Camera, Hotel, House, Map, Menu, MessageCircle, TrainFront, Utensils, X } from 'lucide-react';
import { travelerNavigationCategories, type GuideCategory } from '../data/guide';
import { SettingsMenu } from './SettingsMenu';
import { AdminPageLink } from './ProfileMenu';
import { TransitBrandLockup, TransitBrandMark } from './TransitBrandMark';
import { PwaInstallHeaderButton } from './PwaInstallHeaderButton';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'restaurants',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'markets',
  'Places to see': 'attractions',
};

const mobileGuideBottomItems = [
  { href: '/guide/hotels', label: 'Hotels', slug: 'hotels', Icon: Hotel },
  { href: '/guide/metro', label: 'Metro', slug: 'metro', Icon: TrainFront },
  { href: '/', label: 'Home', slug: 'home', Icon: House },
  { href: '/guide/restaurants', label: 'Restaurants', slug: 'restaurants', Icon: Utensils },
  { href: '/bus', label: 'Bus', slug: 'bus', Icon: Bus },
] as const;

type CustomNavLink = { label: string; href: string };

function CustomNavigationLink({ link, onClick }: { link: CustomNavLink; onClick?: () => void }) {
  return link.href.startsWith("/")
    ? <Link href={link.href} onClick={onClick}>{link.label}</Link>
    : <a href={link.href} target="_blank" rel="noopener noreferrer" onClick={onClick}>{link.label}</a>;
}

function HomeStyleMobileNavbar({ isTraveler, currentPath, customHeaderLinks, siteName }: { isTraveler: boolean; currentPath: string; customHeaderLinks: CustomNavLink[]; siteName: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { canAdmin } = useAdminAccess();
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

  const goToHomeSection = (section: 'homepage-features' | 'pricing') => {
    setMenuOpen(false);
    setLocation(`/#${section}`);
  };

  return (
    <header className="topbar home-topbar">
      <Link className="wordmark" href="/" aria-label="Bangkok Transit Guide home" onClick={() => setMenuOpen(false)}>
        <TransitBrandLockup siteName={siteName} />
      </Link>
      <div className="home-nav-actions">
        <PwaInstallHeaderButton />
        <Link className="home-icon-action" href="/notifications" aria-label="Notifications" title="Notifications">
          <Bell size={18} aria-hidden="true" />
        </Link>
        {!isTraveler && (
          <div className="auth-actions" aria-label="Account">
            <Link className="auth-link-sign-in" href="/sign-in">Sign in</Link>
            <Link className="auth-link-sign-up" href="/sign-up">Sign up</Link>
          </div>
        )}
        <SettingsMenu />
      </div>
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
        <Link href="/bus" onClick={() => setMenuOpen(false)}>Bus routes</Link>
        <a href="/#pricing" onClick={(event) => { event.preventDefault(); goToHomeSection('pricing'); }}>Premium</a>
        <Link href="/about" onClick={() => setMenuOpen(false)} aria-current={currentPath === '/about' ? 'page' : undefined}>About</Link>
        {customHeaderLinks.map((link) => <CustomNavigationLink key={`${link.label}-${link.href}`} link={link} onClick={() => setMenuOpen(false)} />)}
        <Link className="home-mobile-menu-link" href="/community" onClick={() => setMenuOpen(false)}>Community</Link>
        {canAdmin && <>
          <Link className="home-mobile-menu-link" href="/plan-a-trip" onClick={() => setMenuOpen(false)}>Plan a trip</Link>
          <Link className="home-mobile-menu-link" href="/photos" onClick={() => setMenuOpen(false)}>Traveler photos</Link>
        </>}
        <AdminPageLink className="home-mobile-menu-link home-mobile-admin-link" onClick={() => setMenuOpen(false)} />
      </nav>
    </header>
  );
}

function categoryLabel(category: GuideCategory) {
  if (category === 'Food & drink') return 'Restaurants';
  if (category === 'Metro & transit') return 'Metro';
  if (category === 'Streets & neighborhoods') return 'Markets';
  if (category === 'Places to see') return 'Attractions';
  return category;
}

export function AppShell({ children, eyebrow, title, intro, actions, beforeHeading, authRedirectTo, preserveTitle = false, className, hideFooter = false, hideHeading = false, subscriptionDesktopNav = false }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  beforeHeading?: ReactNode;
  authRedirectTo?: string;
  preserveTitle?: boolean;
  className?: string;
  hideFooter?: boolean;
  hideHeading?: boolean;
  subscriptionDesktopNav?: boolean;
}) {
  const [pathname] = useLocation();
  const { locale, setLocale } = useLanguage();
  const { isSignedIn, isLoaded } = useAuth();
  const publicSettings = useGetPublicSiteSettings({
    query: { queryKey: getGetPublicSiteSettingsQueryKey(), staleTime: 60_000, refetchOnWindowFocus: false },
  });
  const announcementQuery = useListPublicAnnouncements({
    query: { queryKey: getListPublicAnnouncementsQueryKey(), staleTime: 60_000, refetchOnWindowFocus: false },
  });
  const [dismissedAnnouncements, setDismissedAnnouncements] = useState<number[]>(() => {
    try {
      const parsed: unknown = JSON.parse(window.sessionStorage.getItem('btg-dismissed-announcements') ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isSafeInteger(id)) : [];
    } catch {
      return [];
    }
  });
  const dismissAnnouncement = (id: number) => {
    setDismissedAnnouncements((previous) => {
      const next = previous.includes(id) ? previous : [...previous, id];
      try {
        window.sessionStorage.setItem('btg-dismissed-announcements', JSON.stringify(next));
      } catch {
        // The banner remains dismissible for this render if session storage is disabled.
      }
      return next;
    });
  };
  const siteSettings = publicSettings.data;
  const visibleAnnouncements = (announcementQuery.data?.items ?? [])
    .filter((announcement) => !dismissedAnnouncements.includes(announcement.id));
  useEffect(() => {
    if (!siteSettings) return;
    const root = document.documentElement;
    const toHsl = (hex: string) => {
      const raw = hex.replace('#', '');
      if (!/^[\da-f]{6}$/i.test(raw)) return null;
      const values = [0, 2, 4].map((offset) => parseInt(raw.slice(offset, offset + 2), 16) / 255);
      const max = Math.max(...values);
      const min = Math.min(...values);
      const lightness = (max + min) / 2;
      let hue = 0;
      let saturation = 0;
      if (max !== min) {
        const delta = max - min;
        saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
        if (max === values[0]) hue = (values[1] - values[2]) / delta + (values[1] < values[2] ? 6 : 0);
        else if (max === values[1]) hue = (values[2] - values[0]) / delta + 2;
        else hue = (values[0] - values[1]) / delta + 4;
        hue /= 6;
      }
      return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
    };
    const primary = toHsl(siteSettings.primaryColor);
    const secondary = toHsl(siteSettings.secondaryColor);
    const previousPrimary = root.style.getPropertyValue('--primary');
    const previousSecondary = root.style.getPropertyValue('--accent');
    const previousJade = root.style.getPropertyValue('--bkk-jade');
    const previousViolet = root.style.getPropertyValue('--bkk-violet');
    const previousTimezone = root.dataset.siteTimezone;
    const hadDarkClass = root.classList.contains('dark');
    if (primary) {
      root.style.setProperty('--primary', primary);
      root.style.setProperty('--bkk-jade', siteSettings.primaryColor);
    }
    if (secondary) {
      root.style.setProperty('--accent', `hsl(${secondary})`);
      root.style.setProperty('--bkk-violet', siteSettings.secondaryColor);
    }
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      root.classList.toggle('dark', siteSettings.themeMode === 'dark' || (siteSettings.themeMode === 'system' && systemTheme.matches));
    };
    applyTheme();
    if (siteSettings.themeMode === 'system') systemTheme.addEventListener('change', applyTheme);
    root.dataset.siteTimezone = siteSettings.timezone;
    let hasSavedLocale = true;
    try {
      hasSavedLocale = Boolean(window.localStorage.getItem('bangkok-guide-locale'));
    } catch {
      hasSavedLocale = true;
    }
    const validLocale = LANGUAGE_OPTIONS.some((option) => option.locale === siteSettings.language);
    if (!hasSavedLocale && validLocale) setLocale(siteSettings.language as AppLocale);
    let favicon = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      document.head.append(favicon);
    }
    const previousFavicon = favicon.href;
    if (siteSettings.faviconUrl) favicon.href = siteSettings.faviconUrl;
    return () => {
      if (previousPrimary) root.style.setProperty('--primary', previousPrimary);
      else root.style.removeProperty('--primary');
      if (previousSecondary) root.style.setProperty('--accent', previousSecondary);
      else root.style.removeProperty('--accent');
      if (previousJade) root.style.setProperty('--bkk-jade', previousJade);
      else root.style.removeProperty('--bkk-jade');
      if (previousViolet) root.style.setProperty('--bkk-violet', previousViolet);
      else root.style.removeProperty('--bkk-violet');
      root.classList.toggle('dark', hadDarkClass);
      systemTheme.removeEventListener('change', applyTheme);
      if (previousTimezone) root.dataset.siteTimezone = previousTimezone;
      else delete root.dataset.siteTimezone;
      if (previousFavicon) favicon.href = previousFavicon;
    };
  }, [siteSettings, setLocale]);
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const { canAdmin } = useAdminAccess();
  const showMobileGuideBottomNav = ['/guide/hotels', '/guide/metro', '/guide/restaurants', '/bus']
    .some((path) => currentPath === path || currentPath.startsWith(`${path}/`));
  const maintenanceBlocksPage = Boolean(
    siteSettings?.maintenanceMode
    && !(currentPath === '/admin' && canAdmin),
  );
  const guideCategoryPaths = ['/guide/hotels', '/guide/metro', '/guide/restaurants', '/bus'];
  const isGuideCategoryPage = guideCategoryPaths.some((path) => currentPath === path || currentPath.startsWith(`${path}/`));
  const shouldHideFooter = hideFooter || isGuideCategoryPage;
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
  const isTripPath = currentPath === '/plan-a-trip'
    || currentPath.startsWith('/plan-a-trip/')
    || currentPath.startsWith('/shared-trips/');
  const isBusPath = currentPath === '/bus' || currentPath.startsWith('/bus/');
  const isTripCommunitySection = isTripPath || currentPath === '/community' || currentPath.startsWith('/community/')
    || currentPath === '/photos' || currentPath.startsWith('/photos/');
  const shellClasses = [
    'planner-shell',
    isTripPath ? 'planner-shell--trip-page' : '',
    currentPath === '/settings' || currentPath === '/admin' || currentPath === '/subscribe' ? 'planner-shell--settings-page' : '',
    subscriptionDesktopNav ? 'planner-shell--subscription-desktop-nav' : '',
    isGuideCategoryPage ? 'planner-shell--category-page' : '',
    showMobileGuideBottomNav ? 'planner-shell--mobile-guide-tabs' : '',
    useHomeStyleMobileNav ? 'planner-shell--home-mobile-nav' : '',
    className ?? '',
  ].filter(Boolean).join(' ');
  const footerFeatures = [
    { href: '/guide/metro', label: 'Guide' },
    { href: '/guide/hotels', label: 'Hotels' },
    { href: '/guide/restaurants', label: 'Restaurants' },
    { href: '/guide/metro', label: 'Metro' },
    { href: '/bus', label: 'Buses' },
    { href: '/community', label: 'Community' },
    ...(canAdmin ? [
      { href: '/plan-a-trip', label: 'Plan a trip' },
      { href: '/photos', label: 'Traveler photos' },
    ] : []),
    { href: '/about', label: 'About' },
    { href: '/privacy-policy', label: 'Privacy Policy' },
    { href: '/terms-of-use', label: 'Terms of Use' },
  ];
  return (
      <div
        className={shellClasses}
        style={{ fontFamily: siteSettings?.fontFamily === "system" ? "system-ui, sans-serif" : "'Plus Jakarta Sans', sans-serif" }}
      >
      {useHomeStyleMobileNav && (
        <div className="home-mobile-nav-shell" id="top">
          <HomeStyleMobileNavbar isTraveler={Boolean(isLoaded && isSignedIn)} currentPath={currentPath} customHeaderLinks={siteSettings?.customHeaderLinks ?? []} siteName={siteSettings?.siteName || 'Bangkok Transit Guide'} />
        </div>
      )}
      <header className="planner-topbar">
        <Link className="wordmark" href="/" aria-label={`${siteSettings?.siteName || 'Bangkok Transit Guide'} home`}>
          {subscriptionDesktopNav ? (
            <>
              <span className="subscription-desktop-brand" aria-hidden="true">
                <TrainFront size={42} strokeWidth={2.25} />
                <strong>{siteSettings?.siteName || 'Bangkok Transit Guide'}</strong>
              </span>
              <span className="subscription-mobile-brand">
                <TransitBrandLockup siteName={siteSettings?.siteName || 'Bangkok Transit Guide'} />
              </span>
            </>
          ) : (
            <TransitBrandLockup siteName={siteSettings?.siteName || 'Bangkok Transit Guide'} />
          )}
        </Link>
        <PwaInstallHeaderButton />
        <SettingsMenu />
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
              <Link href="/bus" onClick={() => setMobileNavOpen(false)} aria-current={isBusPath ? 'page' : undefined} className={isBusPath ? 'nav-current' : undefined} data-testid="link-category-bus">Bus</Link>
              <Link href="/community" onClick={() => setMobileNavOpen(false)} aria-current={currentPath.startsWith('/community') ? 'page' : undefined} className={currentPath.startsWith('/community') ? 'nav-current' : undefined} data-testid="link-community">Community</Link>
              {canAdmin && <>
                <Link href="/plan-a-trip" onClick={() => setMobileNavOpen(false)} aria-current={isTripPath ? 'page' : undefined} className={isTripPath ? 'nav-current' : undefined} data-testid="link-plan-trip" data-nav-plan-trip="true">Plan a trip</Link>
                <Link href="/photos" onClick={() => setMobileNavOpen(false)} aria-current={currentPath.startsWith('/photos') ? 'page' : undefined} className={currentPath.startsWith('/photos') ? 'nav-current' : undefined} data-testid="link-traveler-photos">Traveler photos</Link>
              </>}
            </>
          ) : (
            <>
              {travelerNavigationCategories.map((category) => (
                <Link
                  key={category}
                  href={`/guide/${categoryIds[category]}`}
                  onClick={() => setMobileNavOpen(false)}
                  data-testid={`link-public-category-${categoryIds[category]}`}
                >
                  {categoryLabel(category)}
                </Link>
              ))}
              <Link href="/bus" onClick={() => setMobileNavOpen(false)} aria-current={isBusPath ? 'page' : undefined} className={isBusPath ? 'nav-current' : undefined} data-testid="link-public-category-bus">Bus</Link>
              <Link href="/community" onClick={() => setMobileNavOpen(false)} aria-current={currentPath.startsWith('/community') ? 'page' : undefined} className={currentPath.startsWith('/community') ? 'nav-current' : undefined} data-testid="link-public-community">Community</Link>
              <Link className="nav-signin" href={`/sign-in${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} onClick={() => setMobileNavOpen(false)} data-testid="link-sign-in">Sign in</Link>
              <Link className="nav-signup" href={`/sign-up${authRedirectTo ? `?redirect_url=${encodeURIComponent(authRedirectTo)}` : ''}`} onClick={() => setMobileNavOpen(false)} data-testid="link-sign-up">Sign up</Link>
            </>
          )}
          {siteSettings?.customHeaderLinks?.map((link) => (
            <CustomNavigationLink key={`${link.label}-${link.href}`} link={link} onClick={() => setMobileNavOpen(false)} />
          ))}
          <AdminPageLink className="planner-mobile-admin-link" onClick={() => setMobileNavOpen(false)} />
        </nav>
        {subscriptionDesktopNav && (
          <nav className="subscription-desktop-nav" aria-label="Main navigation" data-testid="subscription-desktop-navigation">
            <Link href="/" data-testid="link-subscribe-nav-home">Home</Link>
            <Link href="/bus" data-testid="link-subscribe-nav-routes">Routes</Link>
            <Link href="/map" data-testid="link-subscribe-nav-maps">Maps</Link>
            <Link href="/guide/hotels" data-testid="link-subscribe-nav-hotels">Hotels</Link>
            <Link href="/subscribe" aria-current="page" data-testid="link-subscribe-nav-subscription">Subscription</Link>
          </nav>
        )}
      </header>
      {visibleAnnouncements.length > 0 && (
        <aside className="site-announcements" aria-label="Website announcements">
          {visibleAnnouncements.map((announcement) => (
            <div className="site-announcement" key={announcement.id}>
              <strong>{announcement.title}</strong>
              <p>{announcement.body}</p>
              <button type="button" aria-label={`Dismiss ${announcement.title}`} onClick={() => dismissAnnouncement(announcement.id)}>Dismiss</button>
            </div>
          ))}
        </aside>
      )}
      {siteSettings?.maintenanceMode && (
        <aside className="site-maintenance-notice" role="status">
          Bangkok Transit Guide is in maintenance mode. Some services may be temporarily unavailable.
        </aside>
      )}
      <main className="planner-main" id="main-content" tabIndex={-1}>
        {isTripCommunitySection && canAdmin && (
          <nav className="trip-community-switcher" aria-label="Trip planning sections">
            <span className="trip-community-switcher__label">{getStaticTranslation(locale, 'PLAN YOUR TRIP')}</span>
            <div className="trip-community-switcher__links">
              <Link href="/plan-a-trip" aria-current={isTripPath ? 'page' : undefined} className={isTripPath ? 'active' : ''} data-testid="link-trip-section-planner">
                <Map size={16} aria-hidden="true" /><span>{getStaticTranslation(locale, 'Plan a trip')}</span>
              </Link>
              <Link href="/community" aria-current={currentPath.startsWith('/community') ? 'page' : undefined} className={currentPath.startsWith('/community') ? 'active' : ''} data-testid="link-trip-section-community">
                <MessageCircle size={16} aria-hidden="true" /><span>{getStaticTranslation(locale, 'Community')}</span>
              </Link>
              <Link href="/photos" aria-current={currentPath.startsWith('/photos') ? 'page' : undefined} className={currentPath.startsWith('/photos') ? 'active' : ''} data-testid="link-trip-section-photos">
                <Camera size={16} aria-hidden="true" /><span>{getStaticTranslation(locale, 'Traveler Photos')}</span>
              </Link>
            </div>
          </nav>
        )}
        {maintenanceBlocksPage ? (
          <>
            <div className="planner-heading"><div><div className="eyebrow">Temporarily unavailable</div><h1>We’re making improvements</h1><p>Bangkok Transit Guide is in maintenance mode. Please check back soon.</p></div></div>
            {siteSettings?.contactEmail && <a className="button-secondary" href={`mailto:${siteSettings.contactEmail}`}>Contact the site team</a>}
          </>
        ) : (
          <>
            {beforeHeading}
            {hideHeading
              ? title ? <h1 className="sr-only" translate={preserveTitle ? 'no' : undefined}>{title}</h1> : null
              : (
                <div className="planner-heading">
                  <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1 translate={preserveTitle ? 'no' : undefined}>{title}</h1>{intro && <p>{intro}</p>}</div>
                  {actions && <div className="planner-heading-actions">{actions}</div>}
                </div>
              )}
            {children}
          </>
        )}
      </main>
      {showMobileGuideBottomNav && typeof document !== 'undefined' && createPortal(
        <nav className="mobile-guide-bottom-nav" aria-label={getStaticTranslation(locale, 'Guide categories')} data-testid="mobile-guide-bottom-nav">
          {mobileGuideBottomItems.map(({ href, label, slug, Icon }) => {
            const active = href !== '/' && (currentPath === href || currentPath.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                className={active ? 'is-active' : href === '/' ? 'is-home' : undefined}
                aria-label={getStaticTranslation(locale, label)}
                aria-current={active ? 'page' : undefined}
                title={getStaticTranslation(locale, label)}
                data-testid={`mobile-guide-bottom-${slug}`}
              >
                <span className={`mobile-guide-bottom-nav__icon mobile-guide-bottom-nav__icon--${slug}`}>
                  <Icon size={20} strokeWidth={2.1} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </nav>,
        document.body,
      )}
      {!shouldHideFooter && <footer className="planner-footer">
        <div className="planner-footer__intro">
          <Link className="planner-footer__brand" href="/" aria-label={`${siteSettings?.siteName || 'Bangkok Transit Guide'} home`}>
            <span className="brand-logo-mark">{siteSettings?.logoUrl ? <img className="transit-brand-mark" src={siteSettings.logoUrl} alt="" aria-hidden="true" /> : <TransitBrandMark />}</span>
            <strong>{siteSettings?.siteName || "Bangkok Transit Guide"}</strong>
          </Link>
          <strong>{getStaticTranslation(locale, 'Explore the guide')}</strong>
          <span>{getStaticTranslation(locale, 'Explore rail and bus routes, find local guides, save places, and read traveler notes.')}</span>
        </div>
        <nav className="planner-footer__features" aria-label={getStaticTranslation(locale, 'Guide features')}>
          {siteSettings?.customFooterLinks?.length
            ? siteSettings.customFooterLinks.map((link) => <CustomNavigationLink key={`${link.label}-${link.href}`} link={link} />)
            : footerFeatures.map(({ href, label }) => (
              <Link key={href} href={href}>{getStaticTranslation(locale, label)}</Link>
            ))}
          {siteSettings?.contactEmail && <a href={`mailto:${siteSettings.contactEmail}`}>Contact</a>}
          {Object.entries(siteSettings?.socialLinks ?? {}).filter(([, url]) => Boolean(url)).map(([network, url]) => (
            <a key={network} href={url} target="_blank" rel="noreferrer">{network === "x" ? "X" : network[0].toUpperCase() + network.slice(1)}</a>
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
