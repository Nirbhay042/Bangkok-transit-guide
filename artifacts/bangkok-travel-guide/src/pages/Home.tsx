import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { ArrowRight, Clock3, Compass, Menu, TrainFront, X } from 'lucide-react';
import { ProfileMenu } from '../components/ProfileMenu';
import { FeatureGrid } from '../components/FeatureGrid';
import BangkokInteractiveMap from '../components/BangkokInteractiveMap';
import { guideEntries, type GuideCategory } from '../data/guide';
import { Link, useLocation } from 'wouter';
import { getListFavoritesQueryKey, useGetPersonalizedRecommendations, useListFavorites } from '@workspace/api-client-react';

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

const bangkokAttractions: BangkokAttraction[] = [
  {
    id: 'wat-arun',
    name: 'Wat Arun',
    area: 'Riverside · Thonburi',
    description: 'A riverside landmark best known for its porcelain-covered central prang and sunset views.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Wat_Arun%2C_Temple_of_the_Dawn.jpg/960px-Wat_Arun%2C_Temple_of_the_Dawn.jpg',
    imageAlt: 'Wat Arun, the Temple of the Dawn, beside the Chao Phraya River',
    photoCredit: 'Dina Middin · CC BY 2.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Wat_Arun,_Temple_of_the_Dawn.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'grand-palace',
    name: 'The Grand Palace',
    area: 'Rattanakosin · Old City',
    description: 'An ornate royal complex that includes Wat Phra Kaew; arrive early and dress respectfully.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Grand_Palace_Bangkok.jpg/1280px-Grand_Palace_Bangkok.jpg',
    imageAlt: 'Golden rooftops and chedis inside Bangkok’s Grand Palace complex',
    photoCredit: 'D.Alyoshin · CC BY-SA 3.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Grand_Palace_Bangkok.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'wat-pho',
    name: 'Wat Pho',
    area: 'Rattanakosin · Old City',
    description: 'Explore the Reclining Buddha and quiet courtyards near the Grand Palace.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/Wat_Pho_Temple_Bangkok.jpg/960px-Wat_Pho_Temple_Bangkok.jpg',
    imageAlt: 'Wat Pho temple complex in Bangkok',
    photoCredit: 'Philip Nalangan · CC BY 4.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Wat_Pho_Temple_Bangkok.jpg',
    guideCategory: 'Places to see',
  },
  {
    id: 'yaowarat',
    name: 'Yaowarat Road',
    area: 'Chinatown · Samphanthawong',
    description: 'Follow the neon signs and street-food stalls through Chinatown after sunset.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Yaowarat_Road_Bangkok.jpg/960px-Yaowarat_Road_Bangkok.jpg',
    imageAlt: 'Yaowarat Road running through Bangkok’s Chinatown',
    photoCredit: 'Vyacheslav Argenberg · CC BY 2.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Yaowarat_Road_Bangkok.jpg',
    guideCategory: 'Streets & neighborhoods',
  },
  {
    id: 'chatuchak',
    name: 'Chatuchak Weekend Market',
    area: 'Chatuchak · North Bangkok',
    description: 'A sprawling weekend market for food, crafts and curious finds—go early and bring water.',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/Chatuchak_Weekend_Market%2C_Bangkok%2C_Thailand_%284570440063%29.jpg/960px-Chatuchak_Weekend_Market%2C_Bangkok%2C_Thailand_%284570440063%29.jpg',
    imageAlt: 'A busy aisle inside Chatuchak Weekend Market',
    photoCredit: 'yeowatzup · CC BY 2.0',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Chatuchak_Weekend_Market,_Bangkok,_Thailand_(4570440063).jpg',
    guideCategory: 'Places to see',
  },
];

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const hasTravelerAccess = Boolean(isLoaded && isSignedIn);
  const [, navigate] = useLocation();
  const favoriteQuery = useListFavorites({ query: { enabled: hasTravelerAccess, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const recommendations = useGetPersonalizedRecommendations({ request: { credentials: 'include' } });
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeAttraction, setActiveAttraction] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const currentAttraction = bangkokAttractions[activeAttraction];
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
  const showMapPlace = (category: GuideCategory) => navigate(`/guide/${slugFor(category)}`);

  return (
    <div className="page-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Bangkok guide home">
          <span className="mark">B</span>
          <span><strong>Bangkok</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span>
        </a>
        <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} data-testid="button-menu">
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={`top-nav ${menuOpen ? 'open' : ''}`} aria-label={isLoaded && isSignedIn ? 'Traveler navigation' : 'Public navigation'}>
          {isLoaded && isSignedIn ? (
            <>
              <Link href="/dashboard" onClick={() => setMenuOpen(false)} data-testid="link-dashboard">Dashboard</Link>
              <Link href="/features" onClick={() => setMenuOpen(false)} data-testid="link-features">Features</Link>
              <Link href="/trips" onClick={() => setMenuOpen(false)} data-testid="link-plan-trip">Plan a trip</Link>
              <ProfileMenu />
            </>
          ) : (
            <>
              <a href="#top" onClick={() => setMenuOpen(false)} data-testid="link-home">Home</a>
              <Link href="/features" onClick={() => setMenuOpen(false)} data-testid="link-features">Features</Link>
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

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy-block">
            <div className="eyebrow">The city, made a little easier</div>
            <h1 id="hero-title">Bangkok is a lot.<br /><em>Start here.</em></h1>
            <p className="hero-copy">{hasTravelerAccess ? 'A thoughtful first map to where to stay, what to eat, how to get around and the places worth the heat. No wrong turns required.' : 'Save your favorite finds and plan your Bangkok trip in one place.'}</p>
            <div className="hero-cta">
              {hasTravelerAccess ? (
                <>
                  <Link className="button-primary" href="/features">Explore features <ArrowRight size={15} /></Link>
                  <a className="button-quiet" href="#city-notes">Get to know the city</a>
                </>
              ) : (
                <>
                  <Link className="button-primary" href="/sign-up">Sign up to explore <ArrowRight size={15} /></Link>
                  <Link className="button-quiet" href="/features">See the features</Link>
                </>
              )}
            </div>
          </div>
        </section>

        {hasTravelerAccess && <div className="quick-facts" aria-label="Bangkok travel notes">
          <span><Compass size={15} />Neighborhood-first, always</span>
          <span><TrainFront size={15} />BTS + MRT make a great start</span>
          <span><Clock3 size={15} />Check today's hours & fares</span>
        </div>}

        <section className="showcase-section" id="bangkok-highlights" aria-labelledby="showcase-title">
          <div className="showcase-heading">
            <div>
              <div className="eyebrow">A city worth wandering</div>
              <h2 id="showcase-title">Bangkok, one place at a time.</h2>
            </div>
            <p>{hasTravelerAccess ? 'Temples, night markets and neighborhood streets—let the next stop find you.' : 'A changing visual preview of the city.'}</p>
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
            <span className="attraction-kicker">{hasTravelerAccess ? 'Worth the visit' : 'Bangkok preview'}</span>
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
                <a className="attraction-photo-credit" href={currentAttraction.photoSource} target="_blank" rel="noreferrer" aria-label={`Photo credit: ${currentAttraction.photoCredit}. View source`} data-testid="link-attraction-photo-credit">
                  Photo: {currentAttraction.photoCredit}
                </a>
              </>
            ) : (
              <div className="attraction-slide-copy guest-attraction-copy">
                <p className="attraction-area">A first look at Bangkok</p>
                <h2>Find your next favorite place.</h2>
                <p className="attraction-description">Sign in to unlock the full city guide and practical local details.</p>
                <Link className="attraction-guide-link" href="/sign-in" data-testid="link-sign-in-from-showcase">
                  Sign in to explore <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </section>

        <FeatureGrid hasTravelerAccess={hasTravelerAccess} variant="home" />

        {hasTravelerAccess && <>
        <section className="nearby-section nearby-section--interactive-map" id="bangkok-map">
          <div className="nearby-copy">
            <div className="eyebrow">A little closer</div>
            <h2>Find your way<br /><em>around the city.</em></h2>
            <p>Explore the wider Bangkok area with real OpenStreetMap hotels, traveler-friendly place filters, and directions from your current location.</p>
          </div>
          <BangkokInteractiveMap onOpenGuideCategory={showMapPlace} />
        </section>

        {hasTravelerAccess && <section className="recommendation-strip">
          <div><div className="eyebrow">Your saved places have a pattern</div><h2>A few more corners to consider.</h2><p>Personalized suggestions based on what you have saved. Treat them as a starting point, not a ranking.</p></div>
          <button className="button-primary" onClick={() => recommendations.mutate({ data: { savedPlaceIds: [...favoriteIds], preferences: [] } })} disabled={recommendations.isPending || favoriteIds.size === 0}>{recommendations.isPending ? 'Finding nearby fits…' : 'Suggest a few places'} <ArrowRight size={14} /></button>
          {recommendations.data?.recommendations?.length ? <div className="recommendation-list">{recommendations.data.recommendations.map((suggestion) => { const entry = homeGuideEntries.find((place) => place.id === suggestion.placeId); return entry ? <Link key={suggestion.placeId} href={`/guide/${slugFor(entry.category)}`}><span>{entry.category}</span><b>{entry.name}</b><small>{suggestion.reason}</small></Link> : null; })}</div> : null}
          {favoriteIds.size === 0 && <span className="recommendation-hint">Save a few places first, and we can make the next suggestions more personal.</span>}
        </section>}

        <section className="neighborhood-strip" id="city-notes">
          <div className="eyebrow">The city is a collection of small worlds</div>
          <h2>Pick a neighborhood.<br />Let the day unfold.</h2>
          <p>Bangkok doesn’t fit into one itinerary. The best days often start with a single area and the freedom to follow a side street, a market smell or a river pier.</p>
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
            <div className="eyebrow">One useful thing to know</div>
            <h2 id="transit-heading">Read the rail map.<br />Then look up.</h2>
            <p>The BTS Skytrain and MRT subway do the heavy lifting for first-time visitors. Siam is the BTS line change; Asok and Sukhumvit connect BTS to MRT. The river boats open up the old city.</p>
            <div className="transit-tip"><strong>Before you ride:</strong> BTS and MRT use separate tickets. Check current fares, service times and any route changes at the station or operator website.</div>
          </div>
        </section>
        </>}
      </main>

      <footer className="footer">
        <span>Bangkok, in good company · An independent city field guide</span>
        <span>{hasTravelerAccess ? 'Details can change. Confirm current hotel information, opening hours and fares with providers.' : 'Sign in to explore the full Bangkok guide.'}</span>
        <a href="#top">Back to the beginning ↑</a>
      </footer>
    </div>
  );
}
