import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import './_group.css';

type SavedPlace = {
  id: string;
  name: string;
  location: string;
  source: 'guide' | 'map';
};

const initialSavedPlaces: SavedPlace[] = [
  {
    id: 'grand-palace',
    name: 'Grand Palace & Wat Phra Kaew',
    location: 'Phra Nakhon District',
    source: 'guide',
  },
  {
    id: 'wat-pho',
    name: 'Wat Pho (Temple of the Reclining Buddha)',
    location: 'Phra Nakhon · near the Grand Palace',
    source: 'guide',
  },
  {
    id: 'map-sathorn-pier',
    name: 'Sathorn Pier',
    location: 'Bang Rak · Chao Phraya river pier',
    source: 'map',
  },
];

const navigation = [
  ['Dashboard', '/dashboard'],
  ['Hotels', '/guide/hotels'],
  ['Eat', '/guide/food'],
  ['Metro', '/guide/metro'],
  ['Streets', '/guide/streets'],
  ['Popular places', '/guide/places'],
  ['Plan a trip', '/trips'],
];

const footerFeatures = [
  ['Dashboard', '/dashboard'],
  ['Hotels', '/guide/hotels'],
  ['Eat', '/guide/food'],
  ['Metro', '/guide/metro'],
  ['Streets', '/guide/streets'],
  ['Popular places', '/guide/places'],
  ['Plan a trip', '/trips'],
  ['Community', '/community'],
  ['Traveler photos', '/photos'],
];

function MapPreview() {
  return (
    <section className="bangkok-map" aria-label="Bangkok City Map">
      <div className="bangkok-map__toolbar">
        <form className="bangkok-map__search" onSubmit={(event) => event.preventDefault()}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            autoComplete="off"
            placeholder="Search a place, street or address"
            aria-label="Search a place, street or address"
          />
          <button className="bangkok-map__search-submit" type="submit" aria-label="Search Bangkok map">
            <Search size={15} />
          </button>
        </form>
        <div className="bangkok-map__tools">
          <button className="bangkok-map__button" type="button">
            <LocateFixed size={14} />
            Use my location
          </button>
          <button className="bangkok-map__button" type="button">
            <LocateFixed size={14} />
            Start live tracking
          </button>
        </div>
      </div>

      <div className="bangkok-map__workspace" aria-label="Map workspace">
        <div className="bangkok-map__canvas" role="img" aria-label="Static preview of central Bangkok map around the Chao Phraya River">
          <span className="map-preview-waterway" aria-hidden="true" />
          <span className="map-preview-district map-preview-district--oldtown">Rattanakosin</span>
          <span className="map-preview-district map-preview-district--silom">Silom</span>
          <span className="map-preview-district map-preview-district--sukhumvit">Sukhumvit</span>
          <span className="map-preview-pin map-preview-pin--palace" aria-hidden="true"><MapPin size={15} /></span>
          <span className="map-preview-label">Grand Palace &amp; Wat Phra Kaew</span>
          <span className="map-preview-pin map-preview-pin--market" aria-hidden="true"><MapPin size={15} /></span>
          <p className="map-preview-note">
            Static map preview. The interactive Mapbox and live location services are not connected in this sandbox.
          </p>
        </div>
      </div>

      <section className="bangkok-map__route" aria-label="Plan a route">
        <div className="bangkok-map__route-title">
          <Navigation size={16} />
          <span>Plan a route</span>
        </div>
        <div className="bangkok-map__route-fields">
          <label>
            Your location
            <select defaultValue="">
              <option value="">Choose a starting point</option>
              <option>Use my current location</option>
              <option>Sathorn Pier</option>
            </select>
          </label>
          <label>
            Destination
            <select defaultValue="">
              <option value="">Choose any map place</option>
              <option>Grand Palace &amp; Wat Phra Kaew</option>
              <option>Wat Pho (Temple of the Reclining Buddha)</option>
            </select>
          </label>
        </div>
      </section>
    </section>
  );
}

export function Current() {
  const [savedPlaces, setSavedPlaces] = useState(initialSavedPlaces);

  function removeSavedPlace(id: string) {
    setSavedPlaces((places) => places.filter((place) => place.id !== id));
  }

  return (
    <div className="dashboard-current">
      <div className="planner-shell dashboard-polish">
        <header className="planner-topbar">
          <a className="wordmark" href="/" aria-label="Bangkok guide home">
            <span className="mark">B</span>
          </a>
          <nav className="planner-nav" aria-label="Main navigation">
            {navigation.map(([label, href]) => (
              <a className={label === 'Dashboard' ? 'nav-current' : undefined} href={href} key={label}>
                {label}
              </a>
            ))}
            <a href="/profile">Maya</a>
          </nav>
        </header>

        <main className="planner-main">
          <div className="traveler-hub-content">
            <div className="planner-heading">
              <div>
                <h1>Good to see you, Maya.</h1>
                <p>Your saved corners, plans and community contributions live here.</p>
              </div>
            </div>

            <section className="profile-map-section" aria-label="Bangkok map">
              <MapPreview />
            </section>

            <div className="profile-section-head">
              <div>
                <span className="mini-label">SAVED PLACES</span>
                <h2>Your saved places</h2>
              </div>
              <a href="/">Browse the guide <ArrowRight size={15} /></a>
            </div>

            {savedPlaces.length > 0 ? (
              <div className="saved-grid">
                {savedPlaces.map((place) => (
                  <div className="saved-place" key={place.id}>
                    <button type="button" className="saved-place__open">
                      {place.source === 'guide' ? <Bookmark size={15} /> : <MapPin size={15} />}
                      <span>
                        <b>{place.name}</b>
                        <small>{place.location}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="saved-place__remove"
                      aria-label={`Remove ${place.name} from saved places`}
                      title="Remove from saved places"
                      onClick={() => removeSavedPlace(place.id)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-panel">
                <Bookmark size={20} />
                <h3>No saved places yet.</h3>
                <p>Save hotels, restaurants and map locations from the guide.</p>
                <a className="button-secondary" href="/">Browse the guide <ArrowRight size={14} /></a>
              </div>
            )}
          </div>
        </main>

        <footer className="planner-footer">
          <div className="planner-footer__intro">
            <strong>Explore the guide</strong>
            <span>Search the map, save places, plan trips and browse traveler photos.</span>
          </div>
          <nav className="planner-footer__features" aria-label="Guide features">
            {footerFeatures.map(([label, href]) => <a href={href} key={href}>{label}</a>)}
          </nav>
        </footer>
      </div>
    </div>
  );
}
