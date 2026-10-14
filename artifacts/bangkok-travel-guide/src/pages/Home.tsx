import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { divIcon } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowDown, ArrowRight, Clock3, Compass, LocateFixed, Menu, Search, Star, TrainFront, X } from 'lucide-react';
import { GuideCard } from '../components/GuideCard';
import { categories, guideEntries, type GuideCategory } from '../data/guide';
import { guideCoordinates } from '../data/coordinates';
import { Link, useLocation } from 'wouter';
import { getListFavoritesQueryKey, getListReviewSummariesQueryKey, useGetPersonalizedRecommendations, useListFavorites, useListReviewSummaries, useRemoveFavorite, useSaveFavorite } from '@workspace/api-client-react';
import { BangkokDiorama } from '../components/BangkokDiorama';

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
  const { isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const favoriteQuery = useListFavorites({ query: { enabled: !!isSignedIn, queryKey: getListFavoritesQueryKey() }, request: { credentials: 'include' } });
  const saveFavorite = useSaveFavorite({ request: { credentials: 'include' } });
  const removeFavorite = useRemoveFavorite({ request: { credentials: 'include' } });
  const recommendations = useGetPersonalizedRecommendations({ request: { credentials: 'include' } });
  const [activeCategory, setActiveCategory] = useState<GuideCategory | 'All'>('All');
  const [search, setSearch] = useState('');
  const [selectedArea, setSelectedArea] = useState('');
  const [minimumRating, setMinimumRating] = useState<'any' | '3' | '4'>('any');
  const [sortBy, setSortBy] = useState<'guide' | 'topRated' | 'mostReviewed' | 'name' | 'nearest'>('guide');
  const [menuOpen, setMenuOpen] = useState(false);
  const [dioramaReady, setDioramaReady] = useState(false);
  const handleDioramaReady = useCallback(() => setDioramaReady(true), []);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const reviewSummaries = useListReviewSummaries({ query: { queryKey: getListReviewSummariesQueryKey() }, request: { credentials: 'include' } });
  const summaryByPlace = useMemo(() => new Map((reviewSummaries.data?.summaries ?? []).map((summary) => [summary.placeId, summary])), [reviewSummaries.data?.summaries]);
  const areaOptions = useMemo(() => [...new Set(guideEntries.map((entry) => entry.location.split('·')[0].trim()))].sort((a, b) => a.localeCompare(b)), []);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const results = guideEntries.filter((entry) => {
      const matchesCategory = activeCategory === 'All' || entry.category === activeCategory;
      const matchesArea = !selectedArea || entry.location.split('·')[0].trim() === selectedArea;
      const summary = summaryByPlace.get(entry.id);
      const matchesRating = minimumRating === 'any' || (summary?.averageRating != null && summary.averageRating >= Number(minimumRating));
      const searchable = `${entry.name} ${entry.location} ${entry.detail} ${entry.advice} ${entry.station ?? ''} ${entry.price ?? ''}`.toLowerCase();
      return matchesCategory && matchesArea && matchesRating && (!query || searchable.includes(query));
    });
    return results.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'topRated') {
        const aSummary = summaryByPlace.get(a.id);
        const bSummary = summaryByPlace.get(b.id);
        if (!aSummary && bSummary) return 1;
        if (aSummary && !bSummary) return -1;
        return (bSummary?.averageRating ?? 0) - (aSummary?.averageRating ?? 0) || (bSummary?.total ?? 0) - (aSummary?.total ?? 0);
      }
      if (sortBy === 'mostReviewed') {
        return (summaryByPlace.get(b.id)?.total ?? 0) - (summaryByPlace.get(a.id)?.total ?? 0);
      }
      if (sortBy === 'nearest' && userLocation) {
        const aPoint = guideCoordinates[a.id];
        const bPoint = guideCoordinates[b.id];
        return (aPoint ? distanceKm(userLocation, aPoint) : Infinity) - (bPoint ? distanceKm(userLocation, bPoint) : Infinity);
      }
      return 0;
    });
  }, [activeCategory, minimumRating, search, selectedArea, sortBy, summaryByPlace, userLocation]);

  const clearAndShow = (category: GuideCategory) => {
    setActiveCategory(category);
    setSearch('');
    setSelectedArea('');
    setMinimumRating('any');
    setSortBy('guide');
    setMenuOpen(false);
    document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth' });
  };
  const clearFilters = () => {
    setActiveCategory('All');
    setSearch('');
    setSelectedArea('');
    setMinimumRating('any');
    setSortBy('guide');
  };
  const favoriteIds = useMemo(() => new Set((favoriteQuery.data?.favorites ?? []).map((favorite) => favorite.placeId)), [favoriteQuery.data?.favorites]);
  const toggleFavorite = (placeId: string) => {
    if (!isSignedIn) { navigate('/sign-in'); return; }
    const mutation = favoriteIds.has(placeId) ? removeFavorite : saveFavorite;
    mutation.mutate({ placeId }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListFavoritesQueryKey() }) });
  };
  const showMapPlace = (placeName: string, category: GuideCategory) => {
    setActiveCategory(category);
    setSearch(placeName);
    setSelectedArea('');
    setMinimumRating('any');
    setSortBy('guide');
    document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth' });
  };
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
        if (inBangkok) {
          setUserLocation(point);
          setLocationMessage('Showing guide places closest to you.');
        } else {
          setLocationMessage(
            'Your current location is outside Bangkok, so the map stays centered on the city.',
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
  const mapEntries = filtered.filter(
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

  return (
    <div className="page-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Bangkok, in good company home">
          <span className="mark">B</span>
          <span><strong>Bangkok, in good company</strong><small>A FIELD GUIDE FOR FIRST TIMERS</small></span>
        </a>
        <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} data-testid="button-menu">
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={`top-nav ${menuOpen ? 'open' : ''}`} aria-label="Jump to a guide category">
          {categories.map((category, index) => (
            <a key={category} href={`#${slugFor(category)}`} onClick={() => { setActiveCategory(category); setSearch(''); setMenuOpen(false); }}>
              <span className="nav-index">0{index + 1}</span>{category === 'Food & drink' ? 'Eat' : category === 'Places to see' ? 'See' : category === 'Streets & neighborhoods' ? 'Streets' : category === 'Metro & transit' ? 'Metro' : category}
            </a>
          ))}
          <Link href="/trips"><span className="nav-index">06</span>Plan a trip</Link>
          <Link href="/community"><span className="nav-index">07</span>Community</Link>
          <Link href="/photos"><span className="nav-index">08</span>Traveler photos</Link>
          {isSignedIn ? <Link href="/profile"><span className="nav-index">09</span>Your profile</Link> : <Link className="nav-signin" href="/sign-in"><span className="nav-index">09</span>Sign in</Link>}
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy-block">
            <div className="eyebrow">The city, made a little easier</div>
            <h1 id="hero-title">Bangkok is a lot.<br /><em>Start here.</em></h1>
            <p className="hero-copy">A thoughtful first map to where to stay, what to eat, how to get around and the places worth the heat. No wrong turns required.</p>
            <div className="hero-cta">
              <a className="button-primary" href="#guide">Find your bearings <ArrowRight size={15} /></a>
              <a className="button-quiet" href="#city-notes">Get to know the city</a>
            </div>
          </div>
          <div className={`hero-art${dioramaReady ? ' has-diorama' : ''}`}>
            <img src="/bangkok-river.jpg" aria-hidden={dioramaReady} alt={dioramaReady ? '' : 'Illustrated view of Wat Arun and long-tail boats on the Chao Phraya River at golden hour'} />
            <BangkokDiorama onReady={handleDioramaReady} />
            <span className="diorama-hint" aria-hidden="true">A little city to explore</span>
            <div className="hero-note"><strong>One city.</strong>Many ways in.</div>
            <span className="art-caption">01 / THE RIVER IS YOUR COMPASS</span>
          </div>
        </section>

        <div className="quick-facts" aria-label="Bangkok travel notes">
          <span><Compass size={15} />Neighborhood-first, always</span>
          <span><TrainFront size={15} />BTS + MRT make a great start</span>
          <span><Clock3 size={15} />Check today's hours & fares</span>
        </div>

        <section className="guide-section" id="guide">
          <div className="section-head">
            <div>
              <div className="eyebrow">A good place to begin</div>
              <h2 className="section-title">Find your kind of Bangkok.</h2>
            </div>
            <p className="section-sub">Small, specific recommendations for a city that rewards curiosity. Choose a chapter or search for a place, station or neighborhood.</p>
          </div>
          <div className="explore-bar">
            <div className="explore-main-row">
              <div className="category-tabs" role="group" aria-label="Browse guide categories">
              <button type="button" className={`category-tab ${activeCategory === 'All' ? 'active' : ''}`} onClick={() => setActiveCategory('All')} aria-pressed={activeCategory === 'All'} data-testid="filter-all">All the guide</button>
              {categories.map((category) => (
                <button type="button" className={`category-tab ${activeCategory === category ? 'active' : ''}`} key={category} onClick={() => setActiveCategory(category)} aria-pressed={activeCategory === category} data-testid={`filter-${slugFor(category)}`}>{category}</button>
              ))}
              </div>
              <label className="search-box">
                <Search size={16} aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search places, areas, stations…" aria-label="Search the guide" data-testid="input-search" />
              </label>
            </div>
            <div className="explore-filter-row" aria-label="Filter and sort guide results">
              <label><span>Area</span><select value={selectedArea} onChange={(event) => setSelectedArea(event.target.value)} aria-label="Filter by area" data-testid="filter-area"><option value="">All areas</option>{areaOptions.map((area) => <option key={area} value={area}>{area}</option>)}</select></label>
              <label><span>Traveler rating</span><select value={minimumRating} onChange={(event) => setMinimumRating(event.target.value as 'any' | '3' | '4')} disabled={reviewSummaries.isLoading || reviewSummaries.isError} aria-label="Minimum traveler rating" data-testid="filter-rating"><option value="any">Any rating</option><option value="3">3 stars and up</option><option value="4">4 stars and up</option></select></label>
              <label><span>Sort by</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} aria-label="Sort guide results" data-testid="sort-guide"><option value="guide">Guide order</option><option value="topRated">Highest rated</option><option value="mostReviewed">Most reviewed</option><option value="name">Name A–Z</option><option value="nearest" disabled={!userLocation}>Nearest to me{!userLocation ? ' · share location first' : ''}</option></select></label>
              {(selectedArea || minimumRating !== 'any' || sortBy !== 'guide' || search.trim() || activeCategory !== 'All') && <button className="clear-filters" type="button" onClick={clearFilters} data-testid="button-clear-filters">Clear filters</button>}
            </div>
          </div>
          {reviewSummaries.isError && <p className="rating-load-note" role="status">Traveler ratings are temporarily unavailable; you can still search and browse the guide.</p>}
          {favoriteQuery.isError && <p className="form-error" role="alert">Your saved places are temporarily unavailable. You can still explore the public guide.</p>}
          <p className="results-note" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'recommendation' : 'recommendations'}{search.trim() ? ` matching “${search.trim()}”` : ' in this city guide'}</p>
          <div>
            {sortBy !== 'guide' && filtered.length > 0 ? <div className="guide-grid guide-grid-sorted">
              {filtered.map((entry, index) => <GuideCard key={entry.id} entry={entry} index={index} saved={favoriteIds.has(entry.id)} ratingSummary={reviewSummaries.data ? summaryByPlace.get(entry.id) ?? null : undefined} onToggleSaved={() => toggleFavorite(entry.id)} />)}
            </div> : categories.map((category) => {
              const entries = filtered.filter((entry) => entry.category === category);
              if (!entries.length) return null;
              return (
                <section key={category} id={slugFor(category)} aria-label={category} style={{ marginBottom: 35, scrollMarginTop: 88 }}>
                  <div className="section-kicker" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '0 0 13px' }}>
                    <h3 style={{ margin: 0, color: '#28574f', font: '500 23px/1 var(--app-font-serif)' }}>{category}</h3>
                    <a href="#guide" onClick={() => { setActiveCategory(category); setSearch(''); }} style={{ textDecoration: 'none', color: '#9b664f', font: '10px var(--app-font-mono)' }}>Browse chapter <ArrowDown size={11} style={{ verticalAlign: 'middle' }} /></a>
                  </div>
                  <div className="guide-grid">
                    {entries.map((entry, index) => <GuideCard key={entry.id} entry={entry} index={index} saved={favoriteIds.has(entry.id)} ratingSummary={reviewSummaries.data ? summaryByPlace.get(entry.id) ?? null : undefined} onToggleSaved={() => toggleFavorite(entry.id)} />)}
                  </div>
                </section>
              );
            })}
            {filtered.length === 0 && (
              <div className="empty-state">
                <Compass size={24} />
                <h3>No match on this map.</h3>
                <p>Try another area, rating, station or search term.</p>
                <button className="button-primary" onClick={clearFilters} data-testid="button-clear-search">Clear filters</button>
              </div>
            )}
          </div>
        </section>

        <section className="nearby-section">
          <div className="nearby-copy">
            <div className="eyebrow">A little closer</div>
            <h2>Find your way<br /><em>around the city.</em></h2>
            <p>Explore the guide on a live OpenStreetMap, then choose a pin for local details, transit notes and the provider’s official information.</p>
            <button className="button-secondary" type="button" onClick={locateNearby} disabled={locating}><LocateFixed size={14} />{locating ? 'Finding your location…' : 'Use my location'}</button>
            {locationMessage && <small className="location-message" role="status">{locationMessage}</small>}
          </div>
          <div className="nearby-map-column">
            <div className="nearby-map" aria-label="Interactive map of Bangkok guide places">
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
                        <button type="button" onClick={() => showMapPlace(entry.name, entry.category)}>Open guide details</button>
                        <a href={`https://www.google.com/maps/search/?api=1&query=${position[0]},${position[1]}`} target="_blank" rel="noreferrer">Directions in Maps</a>
                      </div>
                    </Popup>
                  </Marker>;
                })}
                {userLocation && <Marker position={userLocation} icon={travelerPin}><Popup>Your shared location</Popup></Marker>}
              </MapContainer>
            </div>
            <div className="nearby-list">
              <span className="mini-label">{userLocation ? 'CLOSEST TO YOU' : 'CLOSEST TO THE RIVERFRONT'}</span>
              {nearbyEntries.map((entry) => <button key={entry.id} type="button" onClick={() => showMapPlace(entry.name, entry.category)}>
                <span><b>{entry.name}</b><small>{entry.category} · {entry.station ?? entry.location}</small></span>
                <strong>{distanceKm(mapCenter, guideCoordinates[entry.id]).toFixed(1)} km</strong>
              </button>)}
              <small className="map-disclaimer">Pin locations are approximate. Confirm current hours, fares and access with the provider.</small>
            </div>
          </div>
        </section>

        {isSignedIn && <section className="recommendation-strip">
          <div><div className="eyebrow">Your saved places have a pattern</div><h2>A few more corners to consider.</h2><p>Personalized suggestions based on what you have saved. Treat them as a starting point, not a ranking.</p></div>
          <button className="button-primary" onClick={() => recommendations.mutate({ data: { savedPlaceIds: [...favoriteIds], preferences: [] } })} disabled={recommendations.isPending || favoriteIds.size === 0}>{recommendations.isPending ? 'Finding nearby fits…' : 'Suggest a few places'} <ArrowRight size={14} /></button>
          {recommendations.data?.recommendations?.length ? <div className="recommendation-list">{recommendations.data.recommendations.map((suggestion) => { const entry = guideEntries.find((place) => place.id === suggestion.placeId); return entry ? <a key={suggestion.placeId} href="#guide" onClick={() => { setActiveCategory(entry.category); setSearch(entry.name); }}><span>{entry.category}</span><b>{entry.name}</b><small>{suggestion.reason}</small></a> : null; })}</div> : null}
          {favoriteIds.size === 0 && <span className="recommendation-hint">Save a few places first, and we can make the next suggestions more personal.</span>}
        </section>}

        <section className="neighborhood-strip" id="city-notes">
          <div className="eyebrow">The city is a collection of small worlds</div>
          <h2>Pick a neighborhood.<br />Let the day unfold.</h2>
          <p>Bangkok doesn’t fit into one itinerary. The best days often start with a single area and the freedom to follow a side street, a market smell or a river pier.</p>
          <div className="neighborhood-links">
              {['Yaowarat', 'Sukhumvit', 'Khao San & Banglamphu', 'Charoen Krung'].map((name) => (
              <a key={name} href="#guide" onClick={() => { setActiveCategory('Streets & neighborhoods'); setSearch(name.split(' ')[0]); }}>{name}</a>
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
      </main>

      <footer className="footer">
        <span>Bangkok, in good company · An independent city field guide</span>
        <span>Details change. Confirm current hotel rates, opening hours and fares before you go.</span>
        <a href="#top">Back to the beginning ↑</a>
      </footer>
    </div>
  );
}
