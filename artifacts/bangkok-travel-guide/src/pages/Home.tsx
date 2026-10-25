import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '@clerk/react';
import { ArrowRight, Clock3, Compass, Menu, TrainFront, X } from 'lucide-react';
import { ProfileMenu } from '../components/ProfileMenu';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { FeatureGrid } from '../components/FeatureGrid';
import { guideEntries, type GuideCategory } from '../data/guide';
import { Link, useLocation } from 'wouter';
import { getListFavoritesQueryKey, useGetPersonalizedRecommendations, useListFavorites } from '@workspace/api-client-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

const categoryIds: Record<GuideCategory, string> = {
  Hotels: 'hotels',
  'Food & drink': 'food',
  'Metro & transit': 'metro',
  'Streets & neighborhoods': 'streets',
  'Places to see': 'places',
};

function slugFor(category: GuideCategory) {
  return categoryIds[category];
}

const homeGuideEntries = guideEntries.filter((entry) => entry.category !== 'Hotels');

type BangkokAttraction = {
  id: string;
  name: string;
  area: string;
  description: string;
  image: string;
  imageAlt: string;
  photoCredit: string;
  photoSource: string;
  guideCategory: GuideCategory;
};

const bangkokAttractions: BangkokAttraction[] = ([
  {
    id: 'wat-arun',
    name: 'Wat Arun',
    area: 'Riverside · Thonburi',
    description: 'A riverside landmark best known for its porcelain-covered central prang and sunset views.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Templo_Wat_Arun%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_30.jpg/1920px-Templo_Wat_Arun%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_30.jpg',
    imageAlt: 'Wat Arun’s bright orange and white temple roof framed by green trees',
    photoCredit: 'Diego Delso · CC BY-SA 3.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Templo_Wat_Arun,_Bangkok,_Tailandia,_2013-08-22,_DD_30.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'grand-palace',
    name: 'The Grand Palace',
    area: 'Rattanakosin · Old City',
    description: 'An ornate royal complex that includes Wat Phra Kaew; arrive early and dress respectfully.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e8/%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B8%A8%E0%B8%A3%E0%B8%B5%E0%B8%A3%E0%B8%B1%E0%B8%95%E0%B8%99%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%94%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B9%81%E0%B8%81%E0%B9%89%E0%B8%A7_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_-_Wat_Phra_Kaew%2C_Temple_of_Emerald_Buddha%2C_Bangkok%2C_Thailand.jpg/1920px-thumbnail.jpg',
    imageAlt: 'Golden spires and colorful temple roofs at Wat Phra Kaew inside the Grand Palace',
    photoCredit: 'Basile Morin · CC BY-SA 4.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B8%A8%E0%B8%A3%E0%B8%B5%E0%B8%A3%E0%B8%B1%E0%B8%95%E0%B8%99%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%94%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B9%81%E0%B8%81%E0%B9%89%E0%B8%A7_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_-_Wat_Phra_Kaew%2C_Temple_of_Emerald_Buddha%2C_Bangkok%2C_Thailand.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'wat-pho',
    name: 'Wat Pho',
    area: 'Rattanakosin · Old City',
    description: 'Explore the Reclining Buddha and quiet courtyards near the Grand Palace.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/Wat_Pho%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_05.jpg/1920px-Wat_Pho%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_05.jpg',
    imageAlt: 'Wat Pho’s golden reclining Buddha beneath a richly decorated temple ceiling',
    photoCredit: 'Diego Delso · CC BY-SA 3.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Wat_Pho,_Bangkok,_Tailandia,_2013-08-22,_DD_05.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'yaowarat',
    name: 'Yaowarat Road',
    area: 'Chinatown · Samphanthawong',
    description: 'Follow the neon signs and street-food stalls through Chinatown after sunset.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Yaowarat_Road_at_night.jpg/1920px-Yaowarat_Road_at_night.jpg',
    imageAlt: 'Bright neon signs, traffic and storefronts on Yaowarat Road at night',
    photoCredit: 'Christophe95 · CC BY-SA 4.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Yaowarat_Road_at_night.jpg',
    guideCategory: 'Streets & neighborhoods',
  },
  {
    id: 'chatuchak',
    name: 'Chatuchak Weekend Market',
    area: 'Chatuchak · North Bangkok',
    description: 'A large weekend market with food, crafts and clothing stalls. Arrive early and bring water.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Colorful_covered_alley_lined_with_clothing_and_souvenir_stalls_at_Chatuchak_Weekend_Market%2C_Bangkok.jpg/1920px-Colorful_covered_alley_lined_with_clothing_and_souvenir_stalls_at_Chatuchak_Weekend_Market%2C_Bangkok.jpg',
    imageAlt: 'A colorful covered Chatuchak market aisle lined with clothing and souvenir stalls',
    photoCredit: 'Mussi Katz · CC0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Colorful_covered_alley_lined_with_clothing_and_souvenir_stalls_at_Chatuchak_Weekend_Market,_Bangkok.jpg',
    guideCategory: 'Places to see',
  },
] as BangkokAttraction[]).map((attraction) =>
  attraction.id === 'grand-palace'
    ? {
        ...attraction,
        image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/A_roof_of_a_building_at_the_Grand_Palace%2C_Bangkok%2C_sunrise%2C_2017.jpg/1920px-A_roof_of_a_building_at_the_Grand_Palace%2C_Bangkok%2C_sunrise%2C_2017.jpg',
        imageAlt: 'Grand Palace rooftops silhouetted against a warm Bangkok sunrise',
        photoCredit: 'Bjørn Erik Pedersen · CC BY-SA 4.0',
        photoSource: 'https://commons.wikimedia.org/wiki/File:A_roof_of_a_building_at_the_Grand_Palace,_Bangkok,_sunrise,_2017.jpg',
      }
    : attraction,
);

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const { locale } = useLanguage();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);
  const favoriteQuery = useListFavorites({ query: { enabled: hasTravelerAccess, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const recommendations = useGetPersonalizedRecommendations({ request: { credentials: 'include' } });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [activeAttraction, setActiveAttraction] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [activeHomeSection, setActiveHomeSection] = useState<'home' | 'features' | 'places'>('home');
  const currentAttraction = bangkokAttractions[activeAttraction];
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
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);
  useEffect(() => {
    if (prefersReducedMotion) return;
    const timeout = window.setTimeout(() => {
      setActiveAttraction((index) => (index + 1) % bangkokAttractions.length);
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [activeAttraction, prefersReducedMotion]);
  useEffect(() => {
    const nextImage = new Image();
    nextImage.src = bangkokAttractions[(activeAttraction + 1) % bangkokAttractions.length].image;
  }, [activeAttraction]);
  const favoriteIds = useMemo(() => new Set((favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)), [favoriteQuery.data?.favorites]);
  const [pathname, navigate] = useLocation();
  const showMapPlace = (category: GuideCategory) => navigate(`/guide/${slugFor(category)}`);
  const scrollToHomeTarget = (event: MouseEvent<HTMLAnchorElement>, targetId: 'top' | 'homepage-features' | 'bangkok-highlights') => {
    event.preventDefault();
    setMenuOpen(false);
    setActiveHomeSection(targetId === 'top' ? 'home' : targetId === 'homepage-features' ? 'features' : 'places');
    if (window.location.hash !== `#${targetId}`) {
      window.history.pushState(null, '', `#${targetId}`);
    }

    if (targetId === 'top') {
      window.scrollTo({ top: 0, left: 0, behavior: prefersReducedMotion ? 'instant' : 'smooth' });
      return;
    }

    window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      target.classList.add('motion-visible');
       const targetTop = target.getBoundingClientRect().top + window.scrollY;
       const scrollNav = document.querySelector<HTMLElement>('.scroll-nav-fallback');
       const topOffset = Math.max(80, (scrollNav?.offsetHeight ?? 0) + 20);
       const top = Math.max(0, targetTop - topOffset);
      window.scrollTo({ top, left: 0, behavior: prefersReducedMotion ? 'instant' : 'smooth' });
    });
  };
  useEffect(() => {
    const updateActiveHomeSection = () => {
      const features = document.getElementById('homepage-features');
      const highlights = document.getElementById('bangkok-highlights');
      const featureBounds = features?.getBoundingClientRect();
      const highlightBounds = highlights?.getBoundingClientRect();
      if (featureBounds && featureBounds.top <= 150 && featureBounds.bottom > 150) {
        setActiveHomeSection('features');
      } else if (highlightBounds && highlightBounds.top <= 150 && highlightBounds.bottom > 150) {
        setActiveHomeSection('places');
      } else {
        setActiveHomeSection('home');
      }
    };
    updateActiveHomeSection();
    window.addEventListener('scroll', updateActiveHomeSection, { passive: true });
    window.addEventListener('resize', updateActiveHomeSection);
    return () => {
      window.removeEventListener('scroll', updateActiveHomeSection);
      window.removeEventListener('resize', updateActiveHomeSection);
    };
  }, [pathname]);

  return (
    <div className="page-shell" id="top">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Bangkok guide home">
          <span className="mark">B</span>
        </a>
        <button ref={menuToggleRef} className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="home-main-navigation" data-testid="button-menu">
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav ref={navRef} id="home-main-navigation" className={`top-nav ${menuOpen ? 'open' : ''}`} aria-label={isLoaded && isSignedIn ? 'Traveler navigation' : 'Public navigation'}>
          {isLoaded && isSignedIn ? (
            <>
              <a href="#top" onClick={(event) => scrollToHomeTarget(event, 'top')} aria-current={activeHomeSection === 'home' ? 'page' : undefined} data-testid="link-home">Home</a>
              <a href="#homepage-features" onClick={(event) => scrollToHomeTarget(event, 'homepage-features')} aria-current={activeHomeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
              <a href="#bangkok-highlights" onClick={(event) => scrollToHomeTarget(event, 'bangkok-highlights')} aria-current={activeHomeSection === 'places' ? 'page' : undefined} data-testid="link-popular-places">Popular places</a>
              <Link href="/dashboard" onClick={() => setMenuOpen(false)} data-testid="link-dashboard">Dashboard</Link>
              <Link href="/trips" onClick={() => setMenuOpen(false)} data-testid="link-plan-trip">Plan a trip</Link>
              <LanguageMenu />
              <ProfileMenu />
            </>
          ) : (
            <>
              <a href="#top" onClick={(event) => scrollToHomeTarget(event, 'top')} aria-current={activeHomeSection === 'home' ? 'page' : undefined} data-testid="link-home">Home</a>
              <a href="#homepage-features" onClick={(event) => scrollToHomeTarget(event, 'homepage-features')} aria-current={activeHomeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
              <a href="#bangkok-highlights" onClick={(event) => scrollToHomeTarget(event, 'bangkok-highlights')} aria-current={activeHomeSection === 'places' ? 'page' : undefined} data-testid="link-popular-places">Popular places</a>
              <LanguageMenu />
            </>
          )}
        </nav>
        {isLoaded && !isSignedIn && (
          <div className="auth-actions" aria-label="Account">
            <Link className="auth-link-sign-in" href="/sign-in" data-testid="link-sign-in">Sign in</Link>
            <Link className="auth-link-sign-up" href="/sign-up" data-testid="link-sign-up">Sign up</Link>
          </div>
        )}
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy-block">
            <div className="eyebrow">BANGKOK TRAVEL GUIDE</div>
            <h1 id="hero-title">Planning a trip<br /><em>to Bangkok?</em></h1>
            <p className="hero-copy">{hasTravelerAccess ? 'Find hotels, restaurants, transit information and places to visit around Bangkok.' : 'Browse Bangkok guide features, save places and build your itinerary.'}</p>
            <div className="hero-cta">
              {hasTravelerAccess ? (
                <>
                  <a
                    className="button-primary"
                    href="#homepage-features"
                    onClick={(event) => scrollToHomeTarget(event, 'homepage-features')}
                  >
                    Explore features <ArrowRight size={15} />
                  </a>
                  <a className="button-quiet" href="#city-notes">Explore neighborhoods</a>
                </>
              ) : (
                <>
                  <Link className="button-primary" href="/sign-up">Create an account <ArrowRight size={15} /></Link>
                </>
              )}
            </div>
          </div>
          <div className="hero-video" role="img" aria-label="City views supplied for the Bangkok travel guide">
            <video
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              controls={false}
              tabIndex={-1}
              aria-hidden="true"
              poster={`${import.meta.env.BASE_URL}media/bangkok-home-poster.jpg`}
            >
              <source src={`${import.meta.env.BASE_URL}media/bangkok-home-clip.mp4`} type="video/mp4" />
            </video>
          </div>
        </section>

        {hasTravelerAccess && <div className="quick-facts" aria-label="Bangkok travel notes">
          <span><Compass size={15} />Browse by neighborhood</span>
          <span><TrainFront size={15} />BTS and MRT cover central Bangkok</span>
          <span><Clock3 size={15} />Check today's hours & fares</span>
        </div>}

        <section className="showcase-section" id="bangkok-highlights" aria-labelledby="showcase-title">
          <div className="showcase-heading">
            <div>
              <div className="eyebrow">PLACES TO VISIT</div>
              <h2 id="showcase-title">Popular places in Bangkok</h2>
            </div>
            <p>{hasTravelerAccess ? 'See temples, night markets and neighborhoods across the city.' : 'The featured Bangkok photo changes every five seconds.'}</p>
          </div>
          <div
            className="hero-art attraction-carousel"
            role="region"
            aria-label="Bangkok places to visit"
            aria-roledescription="carousel"
            data-testid="carousel-bangkok-attractions"
          >
            <img
              key={currentAttraction.id}
              className="attraction-photo"
              src={currentAttraction.image}
              alt={hasTravelerAccess ? currentAttraction.imageAlt : 'Bangkok travel highlight'}
              data-testid={`img-attraction-${currentAttraction.id}`}
              fetchPriority={activeAttraction === 0 ? 'high' : 'auto'}
            />
            <div className="attraction-scrim" aria-hidden="true" />
            <span className="attraction-kicker">{hasTravelerAccess ? 'Featured place' : 'Bangkok preview'}</span>
            {hasTravelerAccess ? (
              <>
                <div className="attraction-slide-copy" aria-live="off">
                  <p className="attraction-area">{currentAttraction.area}</p>
                  <h2 id={`attraction-title-${currentAttraction.id}`} data-testid={`text-attraction-title-${currentAttraction.id}`}>{currentAttraction.name}</h2>
                  <p className="attraction-description">{currentAttraction.description}</p>
                  <button type="button" className="attraction-guide-link" onClick={() => showMapPlace(currentAttraction.guideCategory)} data-testid="button-find-attraction">
                    Find it in the guide <ArrowRight size={14} />
                  </button>
                </div>
              </>
            ) : (
              <div className="attraction-slide-copy guest-attraction-copy">
                <p className="attraction-area">Bangkok highlight</p>
                <h2>Explore Bangkok highlights.</h2>
                <p className="attraction-description">Sign in to view place details, save locations and plan a trip.</p>
                <Link className="attraction-guide-link" href={`/sign-in?redirect_url=${encodeURIComponent('/guide/places')}`} data-testid="link-sign-in-from-showcase">
                  Sign in to view places <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </section>

        <FeatureGrid hasTravelerAccess={hasTravelerAccess} variant="home" />

        {hasTravelerAccess && <>
        {hasTravelerAccess && <section className="recommendation-strip">
          <div><div className="eyebrow">BASED ON YOUR SAVED PLACES</div><h2>More places to consider</h2><p>Suggestions use the places you saved. Check each place’s details before you go.</p></div>
          <button className="button-primary" onClick={() => recommendations.mutate({ data: { savedPlaceIds: [...favoriteIds], preferences: [] } })} disabled={recommendations.isPending || favoriteIds.size === 0}>{recommendations.isPending ? 'Finding nearby fits…' : 'Suggest a few places'} <ArrowRight size={14} /></button>
          {recommendations.data?.recommendations?.length ? <div className="recommendation-list">{recommendations.data.recommendations.map((suggestion) => { const entry = homeGuideEntries.find((place) => place.id === suggestion.placeId); return entry ? <Link key={suggestion.placeId} href={`/guide/${slugFor(entry.category)}`}><span>{entry.category}</span><b>{entry.name}</b><small>{suggestion.reason}</small></Link> : null; })}</div> : null}
          {favoriteIds.size === 0 && <span className="recommendation-hint">Save places to get suggestions based on your selections.</span>}
        </section>}

        <section className="neighborhood-strip" id="city-notes">
          <div className="eyebrow">BANGKOK NEIGHBORHOODS</div>
          <h2>Choose an area to explore.</h2>
          <p>Bangkok is large, so plan one area at a time. Nearby markets, side streets and river piers make it easy to add stops.</p>
          <div className="neighborhood-links">
              {['Yaowarat', 'Sukhumvit', 'Khao San & Banglamphu', 'Charoen Krung'].map((name) => (
              <Link key={name} href="/guide/streets">{name}</Link>
            ))}
          </div>
        </section>

        <section className="transit-callout" aria-labelledby="transit-heading">
          <div className="transit-map" aria-label="Diagram showing BTS and MRT lines intersecting">
            <div className="route-line" /><div className="route-line blue" />
            <span className="station-dot" style={{ left: '41%', top: '36%' }} /><span className="station-name" style={{ left: '43%', top: '30%' }}>SIAM</span>
            <span className="station-dot" style={{ left: '59%', top: '51%' }} /><span className="station-name" style={{ left: '61%', top: '46%' }}>ASOK / SUKHUMVIT</span>
            <span className="station-dot" style={{ left: '30%', top: '66%' }} /><span className="station-name" style={{ left: '32%', top: '68%' }}>SALA DAENG / SI LOM</span>
            <div className="transit-key"><span><i className="key-dot" />BTS</span><span><i className="key-dot blue" />MRT</span></div>
          </div>
          <div className="transit-copy">
            <div className="eyebrow">BANGKOK TRANSIT</div>
            <h2 id="transit-heading">Getting around by BTS and MRT</h2>
            <p>The BTS Skytrain and MRT subway do the heavy lifting for first-time visitors. Siam is the BTS line change; Asok and Sukhumvit connect BTS to MRT. The river boats open up the old city.</p>
            <div className="transit-tip"><strong>Before you ride:</strong> BTS and MRT use separate tickets. Check current fares, service times and any route changes at the station or operator website.</div>
          </div>
        </section>
        </>}
      </main>

    </div>
  );
}
