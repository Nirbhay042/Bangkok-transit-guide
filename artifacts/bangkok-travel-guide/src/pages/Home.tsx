import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { divIcon } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowRight, Clock3, Compass, LocateFixed, Menu, Navigation, TrainFront, X } from 'lucide-react';
import { ProfileMenu } from '../components/ProfileMenu';
import { FeatureGrid } from '../components/FeatureGrid';
import { guideEntries, type GuideCategory } from '../data/guide';
import { guideCoordinates } from '../data/coordinates';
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

type TravelMode = 'driving' | 'walking' | 'transit' | 'bicycling';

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

function distanceKm(from: [number, number], to: [number, number]) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const [lat1, lon1] = from.map(radians);
  const [lat2, lon2] = to.map(radians);
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const value =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

const guidePin = divIcon({
  className: 'guide-pin',
  html: '<span></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
const travelerPin = divIcon({
  className: 'traveler-pin',
  html: '<span></span>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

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
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [routeOrigin, setRouteOrigin] = useState<[number, number] | null>(null);
  const [selectedDestinationId, setSelectedDestinationId] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('transit');
  const [mapView, setMapView] = useState<'google' | 'guide'>('google');
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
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
  const locateNearby = () => {
    if (!navigator.geolocation) {
      setLocationMessage('Your browser does not support location sharing.');
      return;
    }
    setLocating(true);
    setLocationMessage('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        const inBangkok =
          point[0] >= 13.45 &&
          point[0] <= 14.05 &&
          point[1] >= 100.25 &&
          point[1] <= 100.95;
        setRouteOrigin(point);
        if (inBangkok) {
          setUserLocation(point);
          setLocationMessage('Your location is ready for directions and nearby places.');
        } else {
          setLocationMessage(
            'Your location is ready for directions; the guide map will stay centered on Bangkok.',
          );
        }
        setLocating(false);
      },
      () => {
        setLocationMessage(
          'Location was not shared. You can still browse the Bangkok map.',
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, maximumAge: 120_000, timeout: 12_000 },
    );
  };
  const mapEntries = homeGuideEntries.filter(
    (entry) => guideCoordinates[entry.id] != null,
  );
  const mapCenter: [number, number] = userLocation ?? [13.744, 100.505];
  const nearbyEntries = [...mapEntries]
    .sort(
      (a, b) =>
        distanceKm(mapCenter, guideCoordinates[a.id]) -
        distanceKm(mapCenter, guideCoordinates[b.id]),
    )
    .slice(0, 3);
  const googleMapsEmbedApiKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY?.trim();
  const googleMapEmbedUrl = googleMapsEmbedApiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleMapsEmbedApiKey)}&q=Bangkok%2C%20Thailand&zoom=12`
    : '';
  const selectedDestination = mapEntries.find((entry) => entry.id === selectedDestinationId);
  const directionsUrl = selectedDestination && routeOrigin
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${routeOrigin[0]},${routeOrigin[1]}`)}&destination=${encodeURIComponent(`${selectedDestination.name}, ${selectedDestination.location}, Bangkok, Thailand`)}&travelmode=${travelMode}&dir_action=navigate`
    : '';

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
        <section className="nearby-section">
          <div className="nearby-copy">
            <div className="eyebrow">A little closer</div>
            <h2>Find your way<br /><em>around the city.</em></h2>
            <p>Explore Bangkok on Google Maps, or switch to guide pins for selected places, transit notes and local details.</p>
            <button className="button-secondary" type="button" onClick={locateNearby} disabled={locating}><LocateFixed size={14} />{locating ? 'Finding your location…' : 'Use my location'}</button>
            {locationMessage && <small className="location-message" role="status">{locationMessage}</small>}
          </div>
          <div className="nearby-map-column">
            <div className="nearby-map-tools" role="group" aria-label="Choose map view">
              <button
                className={`map-view-button${mapView === 'google' ? ' active' : ''}`}
                type="button"
                aria-pressed={mapView === 'google'}
                onClick={() => setMapView('google')}
              >
                Google Maps
              </button>
              <button
                className={`map-view-button${mapView === 'guide' ? ' active' : ''}`}
                type="button"
                aria-pressed={mapView === 'guide'}
                onClick={() => setMapView('guide')}
              >
                Guide pins
              </button>
            </div>
            <div className="nearby-map" aria-label="Interactive map of Bangkok guide places">
              {mapView === 'google' ? (
                googleMapEmbedUrl ? (
                  <iframe
                    className="google-map-frame"
                    title="Google Maps of Bangkok, Thailand"
                    src={googleMapEmbedUrl}
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : (
                  <div className="google-map-missing-key">
                    <strong>Google Maps setup needed</strong>
                    <span>Add a restricted Maps Embed API key to load the interactive Bangkok map here.</span>
                    <a href="https://www.google.com/maps/search/?api=1&query=Bangkok%2C+Thailand" target="_blank" rel="noopener noreferrer">
                      Open Bangkok in Google Maps <ArrowRight size={13} />
                    </a>
                  </div>
                )
              ) : (
                <MapContainer key={userLocation ? userLocation.join(',') : 'bangkok'} center={mapCenter} zoom={userLocation ? 13 : 12} scrollWheelZoom={false}>
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {mapEntries.map((entry) => {
                    const position = guideCoordinates[entry.id];
                    return <Marker key={entry.id} position={position} icon={guidePin}>
                      <Popup>
                        <div className="map-popup">
                          <small>{entry.category}</small>
                          <strong>{entry.name}</strong>
                          <span>{entry.location}</span>
                          {entry.station && <span>Transit: {entry.station}</span>}
                          <button type="button" onClick={() => showMapPlace(entry.category)}>Open guide details</button>
                          <button type="button" onClick={() => setSelectedDestinationId(entry.id)}>
                            {selectedDestinationId === entry.id ? 'Destination selected' : 'Set as destination'}
                          </button>
                        </div>
                      </Popup>
                    </Marker>;
                  })}
                  {userLocation && <Marker position={userLocation} icon={travelerPin}><Popup>Your shared location</Popup></Marker>}
                </MapContainer>
              )}
            </div>
            <div className="nearby-list">
              <span className="mini-label">{userLocation ? 'CLOSEST TO YOU' : 'CLOSEST TO THE RIVERFRONT'}</span>
              {nearbyEntries.map((entry) => <button key={entry.id} type="button" onClick={() => showMapPlace(entry.category)}>
                <span><b>{entry.name}</b><small>{entry.category} · {entry.station ?? entry.location}</small></span>
                <strong>{distanceKm(mapCenter, guideCoordinates[entry.id]).toFixed(1)} km</strong>
              </button>)}
              <small className="map-disclaimer">Pin locations are approximate. Confirm current hours, fares and access with the provider.</small>
            </div>
            <section className="map-route-panel" aria-labelledby="map-route-title">
              <div className="map-route-heading">
                <Navigation size={16} />
                <div>
                  <span className="mini-label">GETTING THERE</span>
                  <h3 id="map-route-title">Route from your location</h3>
                </div>
              </div>
              <div className="map-route-fields">
                <label>
                  From
                  <span className="map-route-origin">
                    <LocateFixed size={14} />
                    {routeOrigin ? 'Your current location' : 'Share your location first'}
                  </span>
                </label>
                <label>
                  Destination
                  <select value={selectedDestinationId} onChange={(event) => setSelectedDestinationId(event.target.value)}>
                    <option value="">Choose a guide place</option>
                    {mapEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                  </select>
                </label>
                <label>
                  Travel by
                  <select value={travelMode} onChange={(event) => setTravelMode(event.target.value as TravelMode)}>
                    <option value="transit">Public transit</option>
                    <option value="walking">Walking</option>
                    <option value="driving">Driving</option>
                    <option value="bicycling">Bicycling</option>
                  </select>
                </label>
                <div className="map-route-action">
                  {!routeOrigin ? (
                    <button className="button-secondary" type="button" onClick={locateNearby} disabled={locating}>
                      <LocateFixed size={14} />{locating ? 'Finding your location…' : 'Use my location'}
                    </button>
                  ) : directionsUrl ? (
                    <a className="button-primary" href={directionsUrl} target="_blank" rel="noopener noreferrer">
                      Open directions in Google Maps <ArrowRight size={14} />
                    </a>
                  ) : (
                    <span className="map-route-hint">Choose a destination to build your route.</span>
                  )}
                </div>
              </div>
              <small className="map-route-note">
                Your browser asks before sharing location. Google Maps opens only when you choose the directions link.
              </small>
            </section>
          </div>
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
