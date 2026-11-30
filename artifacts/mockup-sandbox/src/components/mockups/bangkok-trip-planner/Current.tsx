import { useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Globe2,
  Menu,
  Plus,
  Settings,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import brandMark from './bangkok-transit-guide-symbol.png';
import './_group.css';

const interests = [
  'Temples & history',
  'Street food',
  'Markets',
  'Riverside',
  'Shopping',
  'Parks',
  'Neighborhood walks',
];

const guideCategories = ['hotels', 'food & drink', 'metro & transit', 'streets & neighborhoods', 'places to see'];
const destinations = [
  ['Map', '/dashboard'],
  ['Hotels', '/guide/hotels'],
  ['Eat', '/guide/food'],
  ['Metro', '/guide/metro'],
  ['Markets', '/guide/streets'],
  ['Attractions', '/guide/places'],
  ['Plan a trip', '/trips'],
];
const footerFeatures = [
  ['Map', '/dashboard'],
  ['Hotels', '/guide/hotels'],
  ['Eat', '/guide/food'],
  ['Metro', '/guide/metro'],
  ['Markets', '/guide/streets'],
  ['Popular places', '/guide/places'],
  ['Plan a trip', '/trips'],
  ['Community', '/community'],
  ['Traveler photos', '/photos'],
  ['About', '/about'],
  ['Privacy Policy', '/privacy-policy'],
  ['Terms of Use', '/terms-of-use'],
];

function LocalLink({ href, children, className, current = false }: {
  href: string;
  children: ReactNode;
  className?: string;
  current?: boolean;
}) {
  return (
    <a
      className={`${className ?? ''}${current ? ' nav-current' : ''}`}
      href={href}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => event.preventDefault()}
    >
      {children}
    </a>
  );
}

function TransitBrandMark() {
  return (
    <img
      className="transit-brand-mark"
      src={brandMark}
      alt=""
      aria-hidden="true"
    />
  );
}

function BrandLockup() {
  return (
    <span className="transit-brand-lockup">
      <span className="brand-logo-mark"><TransitBrandMark /></span>
      <span className="transit-brand-name">Bangkok Transit Guide</span>
    </span>
  );
}

export function Current() {
  const [showCreate, setShowCreate] = useState(true);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [feedback, setFeedback] = useState('');

  const toggleInterest = (interest: string) => {
    setSelectedInterests((selected) =>
      selected.some((item) => item.toLowerCase() === interest.toLowerCase())
        ? selected.filter((item) => item.toLowerCase() !== interest.toLowerCase())
        : [...selected, interest],
    );
  };

  const handleBuild = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback('Itinerary generation and saving are unavailable in this isolated preview.');
  };

  return (
    <div className="trip-planner-current">
      <div className="planner-shell planner-shell--trip-page">
        <header className="planner-topbar">
          <LocalLink className="wordmark" href="/" >
            <BrandLockup />
          </LocalLink>
          <nav
            className={`planner-nav${menuOpen ? ' open' : ''}`}
            id="planner-main-navigation"
            aria-label="Main navigation"
          >
            {destinations.map(([label, href]) => (
              <LocalLink key={href} href={href} current={label === 'Plan a trip'}>
                {label}
              </LocalLink>
            ))}
          </nav>
          <div className="settings-menu">
            <button
              className="settings-menu__trigger"
              type="button"
              aria-label="Profile"
              title="Profile"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((open) => !open)}
            >
              <UserRound size={18} aria-hidden="true" />
            </button>
            {profileOpen && (
              <div className="settings-menu__panel">
                <LocalLink className="settings-menu__item" href="/profile">
                  <UserRound size={16} aria-hidden="true" /><span>Profile</span>
                </LocalLink>
                <LocalLink className="settings-menu__item" href="/settings">
                  <Settings size={16} aria-hidden="true" /><span>Settings</span>
                </LocalLink>
                <div className="settings-menu__language">
                  <span className="settings-menu__language-label"><Globe2 size={16} />Language</span>
                  <span className="settings-menu__language-value">English</span>
                </div>
              </div>
            )}
          </div>
          <button
            className="planner-menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            aria-controls="planner-main-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </header>

        <main className="planner-main" id="main-content" tabIndex={-1}>
          <div className="traveler-hub-content">
            <div className="planner-heading">
              <div>
                <h1>Plan your Bangkok trip.</h1>
                <p>Choose the number of days, your pace, budget and interests. Generate an editable itinerary from guide places, then save or share it.</p>
              </div>
              <div className="planner-heading-actions">
                <button
                  className="button-primary"
                  type="button"
                  onClick={() => setShowCreate((value) => !value)}
                  aria-expanded={showCreate}
                  aria-controls="trip-create-panel"
                  data-testid="button-toggle-trip-planner"
                >
                  {showCreate ? <><X size={15} /> Close planner</> : <><Plus size={15} /> New trip</>}
                </button>
              </div>
            </div>

            <section className="trip-usecase" aria-label="How trip planning works">
              <article className="trip-usecase-step">
                <span>01 · CHOOSE</span>
                <h2>Choose trip details</h2>
                <p>Select the length of your trip, your budget, pace and interests.</p>
              </article>
              <article className="trip-usecase-step">
                <span>02 · BUILD</span>
                <h2>Generate an itinerary</h2>
                <p>Guide places are grouped into days and neighborhoods, with suggested times and transit notes.</p>
              </article>
              <article className="trip-usecase-step">
                <span>03 · EDIT AND SHARE</span>
                <h2>Edit, save and share</h2>
                <p>Change stops and add notes, then keep the itinerary private or share a link.</p>
              </article>
            </section>

            {showCreate ? (
              <section className="create-trip-panel" id="trip-create-panel" aria-labelledby="trip-create-title">
                <div className="form-panel-heading">
                  <div>
                    <span className="mini-label">CREATE A TRIP</span>
                    <h2 id="trip-create-title">How do you want to plan?</h2>
                    <p>Both options create a private itinerary that you can edit later.</p>
                  </div>
                  <button className="text-button" type="button" onClick={() => setShowCreate(false)} data-testid="button-close-trip-planner">Close</button>
                </div>
                <form className="trip-planner-form" onSubmit={handleBuild}>
                  <div className="planner-shared-field">
                    <label htmlFor="planner-trip-title">Trip name <span>Optional for a generated plan</span></label>
                    <input id="planner-trip-title" placeholder="A long weekend in Bangkok" maxLength={120} data-testid="input-trip-title" />
                  </div>
                  <div className="trip-create-columns">
                    <div className="create-option">
                      <span className="option-number">01 · BUILD IT YOURSELF</span>
                      <h3>Build a blank itinerary</h3>
                      <p>Add days, choose neighborhoods and add guide places one stop at a time.</p>
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={() => setFeedback('Trip creation is unavailable in this isolated preview.')}
                        data-testid="button-create-blank-trip"
                      >
                        Create blank trip <ArrowRight size={14} />
                      </button>
                    </div>
                    <div className="create-option generated-option">
                      <span className="option-number">02 · GENERATE AN ITINERARY</span>
                      <h3>Build a day-by-day plan</h3>
                      <p>Choose your trip length, pace, budget and interests. Edit the suggested stops before saving.</p>
                      <div className="form-row">
                        <label>Days
                          <select defaultValue="3" data-testid="select-trip-days">
                            {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => (
                              <option key={number} value={number}>{number} {number === 1 ? 'day' : 'days'}</option>
                            ))}
                          </select>
                        </label>
                        <label>Travel pace
                          <select defaultValue="balanced" data-testid="select-trip-pace">
                            <option value="relaxed">Unhurried</option>
                            <option value="balanced">A bit of both</option>
                            <option value="packed">See more each day</option>
                          </select>
                        </label>
                      </div>
                      <div className="form-row">
                        <label>Budget guide
                          <select defaultValue="midrange" data-testid="select-trip-budget">
                            <option value="budget">Budget-conscious</option>
                            <option value="midrange">Mid-range</option>
                            <option value="luxury">Comfort-first</option>
                          </select>
                        </label>
                        <div className="trip-interest-field">
                          <label htmlFor="input-trip-interests">Interests</label>
                          <input
                            id="input-trip-interests"
                            placeholder="temples, street food, markets"
                            maxLength={600}
                            value={selectedInterests.join(', ')}
                            onChange={(event) => setSelectedInterests(event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
                            data-testid="input-trip-interests"
                          />
                          <div className="trip-interest-picker" role="group" aria-label="Interest options">
                            <div>
                              {interests.map((interest) => {
                                const selected = selectedInterests.some((item) => item.toLowerCase() === interest.toLowerCase());
                                return (
                                  <button
                                    key={interest}
                                    className={`trip-interest-chip${selected ? ' is-selected' : ''}`}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => toggleInterest(interest)}
                                    data-testid={`button-interest-${interest.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                                  >
                                    {interest}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                      {feedback && <p className="form-error" role="status">{feedback}</p>}
                      <button className="button-primary" type="submit" data-testid="button-build-trip-draft">
                        <Sparkles size={15} />Build my itinerary
                      </button>
                      <p className="trip-plan-source">Drafts can include {guideCategories.join(', ')}. Suggested hours and transit details are not live updates.</p>
                    </div>
                  </div>
                </form>
              </section>
            ) : (
              <div className="empty-panel trip-empty">
                <CalendarDays size={27} />
                <span className="mini-label">NO SAVED TRIPS YET</span>
                <h2>Your Bangkok days are still open.</h2>
                <p>Start with a blank plan or let the guide build an editable first draft.</p>
                <button className="button-primary" type="button" onClick={() => setShowCreate(true)} data-testid="button-create-first-trip"><Plus size={15} />Start planning</button>
              </div>
            )}

            <div className="planner-trust-note">
              <Check size={17} />
              <span><b>Your plan stays flexible.</b> Draft stops, times and transit notes are editable—not live schedules, reservations or confirmations. Check current hours, fares and access before setting off.</span>
            </div>
          </div>
        </main>

        <footer className="planner-footer">
          <div className="planner-footer__intro">
            <LocalLink className="planner-footer__brand" href="/" >
              <span className="brand-logo-mark"><TransitBrandMark /></span>
              <strong>Bangkok Transit Guide</strong>
            </LocalLink>
            <strong>Explore the guide</strong>
            <span>Search the map, save places, plan trips and browse traveler photos.</span>
          </div>
          <nav className="planner-footer__features" aria-label="Guide features">
            {footerFeatures.map(([label, href]) => <LocalLink key={href} href={href}>{label}</LocalLink>)}
          </nav>
        </footer>
      </div>
    </div>
  );
}
