import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useAuth } from '@clerk/react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Compass,
  Hotel,
  MapPin,
  Menu,
  Route,
  TrainFront,
  Utensils,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { ProfileMenu } from '../components/ProfileMenu';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { guideEntries } from '../data/guide';
import './HomeLanding.css';

const homeFeatures: {
  label: string;
  description: string;
  href: string;
  icon: ReactNode;
  tone: string;
}[] = [
  {
    label: 'Metro',
    description: 'Explore transit lines, station information and route options.',
    href: '/guide/metro',
    icon: <TrainFront />,
    tone: 'pink',
  },
  {
    label: 'Popular places',
    description: 'Browse Bangkok landmarks, temples and markets.',
    href: '/guide/places',
    icon: <Building2 />,
    tone: 'blue',
  },
  {
    label: 'Eat',
    description: 'Find food and restaurant listings around the city.',
    href: '/guide/food',
    icon: <Utensils />,
    tone: 'amber',
  },
  {
    label: 'Streets',
    description: 'Explore neighborhoods, streets and local markets.',
    href: '/guide/streets',
    icon: <Compass />,
    tone: 'green',
  },
  {
    label: 'Hotels',
    description: 'Browse stays by name and area.',
    href: '/guide/hotels',
    icon: <Hotel />,
    tone: 'purple',
  },
  {
    label: 'Plan a trip',
    description: 'Collect places and organize a Bangkok itinerary.',
    href: '/trips',
    icon: <CalendarDays />,
    tone: 'navy',
  },
];

function homeHref(href: string, hasTravelerAccess: boolean) {
  return hasTravelerAccess ? href : `/sign-in?redirect_url=${encodeURIComponent(href)}`;
}

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState<'home' | 'features' | 'places'>('home');
  const [pathname] = useLocation();
  const highlights = useMemo(
    () => guideEntries.filter((entry) => entry.category === 'Places to see' && entry.imageUrl).slice(0, 3),
    [],
  );

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!navRef.current?.contains(target) && !menuToggleRef.current?.contains(target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
  }, [menuOpen]);

  useEffect(() => {
    const updateSection = () => {
      const features = document.getElementById('homepage-features')?.getBoundingClientRect();
      const places = document.getElementById('bangkok-highlights')?.getBoundingClientRect();
      if (features && features.top <= 150 && features.bottom > 150) setActiveSection('features');
      else if (places && places.top <= 150 && places.bottom > 150) setActiveSection('places');
      else setActiveSection('home');
    };
    updateSection();
    window.addEventListener('scroll', updateSection, { passive: true });
    window.addEventListener('resize', updateSection);
    return () => {
      window.removeEventListener('scroll', updateSection);
      window.removeEventListener('resize', updateSection);
    };
  }, [pathname]);

  const scrollToTarget = (
    event: MouseEvent<HTMLAnchorElement>,
    targetId: 'top' | 'homepage-features' | 'bangkok-highlights',
  ) => {
    event.preventDefault();
    setMenuOpen(false);
    setActiveSection(targetId === 'top' ? 'home' : targetId === 'homepage-features' ? 'features' : 'places');
    if (targetId === 'top') {
      window.history.pushState(null, '', '#top');
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState(null, '', `#${targetId}`);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const navHeight = document.querySelector<HTMLElement>('.scroll-nav-fallback')?.offsetHeight ?? 0;
      const top = target.getBoundingClientRect().top + window.scrollY - Math.max(80, navHeight + 20);
      window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'smooth' });
    });
  };

  return (
    <div className="page-shell transit-home" id="top">
      <header className="topbar">
        <a className="wordmark" href="#top" onClick={(event) => scrollToTarget(event, 'top')} aria-label="Bangkok guide home">
          <span className="mark">B</span>
        </a>
        <button
          ref={menuToggleRef}
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
          aria-controls="home-main-navigation"
          data-testid="button-menu"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav
          ref={navRef}
          id="home-main-navigation"
          className={`top-nav ${menuOpen ? 'open' : ''}`}
          aria-label={isLoaded && isSignedIn ? 'Traveler navigation' : 'Public navigation'}
        >
          <a href="#top" onClick={(event) => scrollToTarget(event, 'top')} aria-current={activeSection === 'home' ? 'page' : undefined} data-testid="link-home">Home</a>
          <a href="#homepage-features" onClick={(event) => scrollToTarget(event, 'homepage-features')} aria-current={activeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
          <a href="#bangkok-highlights" onClick={(event) => scrollToTarget(event, 'bangkok-highlights')} aria-current={activeSection === 'places' ? 'page' : undefined} data-testid="link-popular-places">Popular places</a>
          {hasTravelerAccess && (
            <>
              <Link href="/dashboard" onClick={() => setMenuOpen(false)} data-testid="link-dashboard">Dashboard</Link>
              <Link href="/trips" onClick={() => setMenuOpen(false)} data-testid="link-plan-trip">Plan a trip</Link>
            </>
          )}
          <LanguageMenu />
          {hasTravelerAccess && <ProfileMenu />}
        </nav>
        {isLoaded && !isSignedIn && (
          <div className="auth-actions" aria-label="Account">
            <Link className="auth-link-sign-in" href="/sign-in" data-testid="link-sign-in">Sign in</Link>
            <Link className="auth-link-sign-up" href="/sign-up" data-testid="link-sign-up">Sign up</Link>
          </div>
        )}
      </header>

      <main className="transit-home__main">
        <section className="transit-hero" aria-labelledby="transit-hero-title">
          <div className="transit-hero__glow transit-hero__glow--blue" aria-hidden="true" />
          <div className="transit-hero__glow transit-hero__glow--pink" aria-hidden="true" />
          <div className="transit-hero__content">
            <span className="transit-hero__badge"><span /> Bangkok travel & transit guide</span>
            <h1 id="transit-hero-title">
              Bangkok Travel &amp;
              <span>Transit Planner</span>
            </h1>
            <p>
              Find your way around Bangkok with transit information, places to visit, food, streets and stays in one guide.
            </p>
            <div className="transit-hero__actions">
              <Link className="transit-button transit-button--light" href={homeHref('/guide/metro', hasTravelerAccess)}>
                <Route size={17} /> Open Metro guide <ArrowRight size={16} />
              </Link>
              <a className="transit-button transit-button--outline" href="#homepage-features" onClick={(event) => scrollToTarget(event, 'homepage-features')}>
                Browse features
              </a>
            </div>
            <div className="transit-hero__network" aria-hidden="true">
              <span className="transit-hero__network-line transit-hero__network-line--pink" />
              <span className="transit-hero__network-line transit-hero__network-line--blue" />
              <i className="transit-hero__station transit-hero__station--one" />
              <i className="transit-hero__station transit-hero__station--two" />
              <i className="transit-hero__station transit-hero__station--three" />
              <span className="transit-hero__network-label">BANGKOK TRANSIT</span>
            </div>
          </div>
          <div className="transit-hero__bottom">
            <span><TrainFront size={15} /> BTS &amp; MRT information</span>
            <span><MapPin size={15} /> Bangkok places and neighborhoods</span>
            <span><Compass size={15} /> Plan at your own pace</span>
          </div>
        </section>

        <section className="transit-features" id="homepage-features" aria-labelledby="transit-features-title">
          <div className="transit-section-heading">
            <span className="transit-section-heading__eyebrow">Explore Bangkok</span>
            <h2 id="transit-features-title">Your guide to the city</h2>
            <p>Open a guide to see the information and tools available for each part of your trip.</p>
          </div>
          <div className="transit-feature-grid">
            {homeFeatures.map((feature) => (
              <Link
                key={feature.href}
                className="transit-feature-card"
                href={homeHref(feature.href, hasTravelerAccess)}
                data-testid={`home-feature-${feature.label.toLowerCase().replace(/ /g, '-')}`}
              >
                <span className={`transit-feature-card__icon transit-feature-card__icon--${feature.tone}`}>{feature.icon}</span>
                <span className="transit-feature-card__title">{feature.label}</span>
                {hasTravelerAccess && <span className="transit-feature-card__description">{feature.description}</span>}
                <span className="transit-feature-card__link">{feature.label === 'Plan a trip' ? 'Start planning' : 'Explore'} <ArrowRight size={15} /></span>
              </Link>
            ))}
          </div>
        </section>

        <section className="transit-route-section" aria-labelledby="transit-route-title">
          <div className="transit-route-section__copy">
            <span className="transit-section-heading__eyebrow">Bangkok rail network</span>
            <h2 id="transit-route-title">Plan a route across the city</h2>
            <p>
              Open the Metro guide to choose your stations and view available route details. Route and fare information stays in the Metro section.
            </p>
            <Link className="transit-button transit-button--blue" href={homeHref('/guide/metro', hasTravelerAccess)}>
              Go to Metro <ArrowRight size={16} />
            </Link>
          </div>
          <div className="transit-route-preview" aria-label="Bangkok transit route preview">
            <div className="transit-route-preview__topline">
              <span><span className="transit-route-preview__live-dot" /> Transit guide</span>
              <span className="transit-route-preview__tag">BANGKOK</span>
            </div>
            <div className="transit-route-preview__journey">
              <span className="transit-route-preview__pin transit-route-preview__pin--start"><MapPin size={18} /></span>
              <div className="transit-route-preview__journey-copy">
                <strong>Choose a starting station</strong>
                <small>Search in the Metro guide</small>
              </div>
            </div>
            <div className="transit-route-preview__line">
              <span className="transit-route-preview__line-pink" />
              <span className="transit-route-preview__line-purple" />
              <span className="transit-route-preview__line-blue" />
            </div>
            <div className="transit-route-preview__journey">
              <span className="transit-route-preview__pin transit-route-preview__pin--end"><MapPin size={18} /></span>
              <div className="transit-route-preview__journey-copy">
                <strong>Choose your destination</strong>
                <small>Compare route details and fare</small>
              </div>
            </div>
            <Link className="transit-route-preview__open" href={homeHref('/guide/metro', hasTravelerAccess)}>
              Open route planner <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="transit-highlights" id="bangkok-highlights" aria-labelledby="transit-highlights-title">
          <div className="transit-section-heading transit-section-heading--row">
            <div>
              <span className="transit-section-heading__eyebrow">Explore Bangkok</span>
              <h2 id="transit-highlights-title">Popular places</h2>
            </div>
            <Link className="transit-text-link" href={homeHref('/guide/places', hasTravelerAccess)}>
              View the guide <ArrowRight size={16} />
            </Link>
          </div>
          {hasTravelerAccess ? (
            <div className="transit-place-grid">
              {highlights.map((place) => (
                <Link
                  key={place.id}
                  className="transit-place-card"
                  href="/guide/places"
                  data-testid={`home-place-${place.id}`}
                >
                  <div className="transit-place-card__image">
                    <img src={place.imageUrl} alt={place.imageAlt || place.name} loading="lazy" decoding="async" />
                    <span>{place.location}</span>
                  </div>
                  <div className="transit-place-card__copy">
                    <h3>{place.name}</h3>
                    <p>{place.detail}</p>
                    <span>View place guide <ArrowRight size={14} /></span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="transit-highlights__guest">
              <span className="transit-feature-card__icon transit-feature-card__icon--blue"><Building2 /></span>
              <div>
                <strong>Explore Bangkok places</strong>
                <p>Sign in to browse place details and save locations to your trip.</p>
              </div>
              <Link className="transit-button transit-button--blue" href="/sign-in?redirect_url=%2Fguide%2Fplaces">Sign in <ArrowRight size={15} /></Link>
            </div>
          )}
        </section>

        <section className="transit-local-section" id="city-notes" aria-labelledby="transit-local-title">
          <div className="transit-local-section__copy">
            <span className="transit-section-heading__eyebrow">Food, streets &amp; stays</span>
            <h2 id="transit-local-title">Make time for the neighborhoods</h2>
            <p>Browse the dedicated guides for Bangkok food, streets and places to stay.</p>
            <div className="transit-local-links">
              <Link href={homeHref('/guide/food', hasTravelerAccess)}><Utensils size={17} /> Eat &amp; drink <ArrowRight size={14} /></Link>
              <Link href={homeHref('/guide/streets', hasTravelerAccess)}><Compass size={17} /> Streets &amp; markets <ArrowRight size={14} /></Link>
              <Link href={homeHref('/guide/hotels', hasTravelerAccess)}><Hotel size={17} /> Hotels &amp; stays <ArrowRight size={14} /></Link>
            </div>
          </div>
          <div className="transit-local-art" aria-hidden="true">
            <div className="transit-local-art__sun" />
            <div className="transit-local-art__building transit-local-art__building--one" />
            <div className="transit-local-art__building transit-local-art__building--two" />
            <div className="transit-local-art__building transit-local-art__building--three" />
            <div className="transit-local-art__river" />
            <span>EXPLORE THE CITY</span>
          </div>
        </section>

        <section className="transit-about">
          <div className="transit-about__mark"><Compass size={26} /></div>
          <span className="transit-section-heading__eyebrow">Bangkok travel guide</span>
          <h2>Plan your days around what you want to see.</h2>
          <p>Use the city guides to explore transit, food, stays and places. Save places and build an itinerary when you sign in.</p>
          <Link className="transit-button transit-button--light" href={hasTravelerAccess ? '/trips' : '/sign-up'}>
            {hasTravelerAccess ? 'Plan a trip' : 'Create an account'} <ArrowRight size={16} />
          </Link>
        </section>
      </main>

      <footer className="transit-footer">
        <div className="transit-footer__brand">
          <span className="transit-footer__logo"><TrainFront size={18} /></span>
          <div><strong>Bangkok Travel Guide</strong><small>Transit, places and city guides</small></div>
        </div>
        <div className="transit-footer__links">
          <Link href={homeHref('/guide/metro', hasTravelerAccess)}>Metro</Link>
          <Link href={homeHref('/guide/places', hasTravelerAccess)}>Popular places</Link>
          <Link href={homeHref('/guide/food', hasTravelerAccess)}>Eat</Link>
          <Link href={homeHref('/guide/hotels', hasTravelerAccess)}>Hotels</Link>
        </div>
        <span className="transit-footer__copyright">Bangkok Travel Guide</span>
      </footer>
    </div>
  );
}
