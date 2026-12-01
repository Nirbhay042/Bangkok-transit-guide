import { Check, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import './_group.css';
import './InterestDropdown.css';

const suggestedInterests = [
  'Temples & history',
  'Street food',
  'Markets',
  'Riverside',
  'Shopping',
  'Parks',
  'Neighborhood walks',
];

export function InterestDropdown() {
  const [interests, setInterests] = useState<string[]>([]);
  const [interestOpen, setInterestOpen] = useState(true);
  const interestFieldRef = useRef<HTMLDivElement>(null);
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => event.preventDefault();
  const toggleInterest = (interest: string) => {
    setInterests((selected) => selected.some((item) => item.toLowerCase() === interest.toLowerCase())
      ? selected.filter((item) => item.toLowerCase() !== interest.toLowerCase())
      : [...selected, interest]);
    setInterestOpen(true);
  };

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !interestFieldRef.current?.contains(event.target)) {
        setInterestOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  return (
    <main className="trip-details-preview trip-details-preview--dropdown">
      <form onSubmit={handleSubmit}>
        <div className="trip-builder-grid">
          <div className="trip-builder-fields">
            <section className="trip-builder-card" aria-labelledby="trip-settings-title-dropdown">
              <div className="trip-builder-card-heading">
                <span className="trip-builder-step">02</span>
                <div>
                  <h3 id="trip-settings-title-dropdown">Trip details</h3>
                  <p>Set the length and a total budget for the whole trip.</p>
                </div>
              </div>
              <label className="trip-builder-field" htmlFor="planner-trip-title-dropdown">
                Trip name <span>Optional</span>
                <input id="planner-trip-title-dropdown" placeholder="A long weekend in Bangkok" maxLength={120} />
              </label>
              <div className="trip-builder-settings">
                <label className="trip-builder-field" htmlFor="select-trip-days-dropdown">
                  Number of days
                  <select id="select-trip-days-dropdown" defaultValue="3">
                    {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => (
                      <option key={number} value={number}>{number} {number === 1 ? 'day' : 'days'}</option>
                    ))}
                  </select>
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-budget-dropdown">
                  Total trip budget <span>THB</span>
                  <input id="input-trip-budget-dropdown" type="number" min={500} step={500} defaultValue={15000} />
                  <span className="trip-budget-hint"><small>Minimum budget is ฿500.</small><small>Use ฿500 increments.</small></span>
                </label>
              </div>
              <div className="trip-builder-settings trip-builder-settings--stay">
                <label className="trip-builder-field" htmlFor="input-trip-check-in-dropdown">
                  Check-in date
                  <input id="input-trip-check-in-dropdown" type="date" defaultValue="2026-12-12" />
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-check-out-dropdown">
                  Check-out date
                  <input id="input-trip-check-out-dropdown" type="date" defaultValue="2026-12-15" />
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-guests-dropdown">
                  Guests
                  <input id="input-trip-guests-dropdown" type="number" min={1} max={12} defaultValue={2} />
                </label>
              </div>
              <p className="trip-stay-note">Hotel research uses these dates and guest count. Any room availability and final price must be confirmed with the provider.</p>
              <label className="trip-builder-field" htmlFor="select-trip-pace-dropdown">
                Travel pace
                <select id="select-trip-pace-dropdown" defaultValue="balanced">
                  <option value="relaxed">Unhurried</option>
                  <option value="balanced">A bit of both</option>
                  <option value="packed">See more each day</option>
                </select>
              </label>
              <div className="trip-interest-field" ref={interestFieldRef}>
                <label htmlFor="input-trip-interests-dropdown">Interests</label>
                <input
                  id="input-trip-interests-dropdown"
                  placeholder="temples, street food, markets"
                  maxLength={600}
                  value={interests.join(', ')}
                  onChange={(event) => setInterests(event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
                  onFocus={() => setInterestOpen(true)}
                  onClick={() => setInterestOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setInterestOpen(false);
                  }}
                  aria-expanded={interestOpen}
                  aria-controls="trip-interest-options-dropdown"
                  data-testid="input-trip-interests-dropdown"
                />
                {interestOpen && (
                  <div
                    id="trip-interest-options-dropdown"
                    className="trip-interest-picker trip-interest-picker--dropdown"
                    role="group"
                    aria-label="Interest options"
                  >
                    <p className="trip-interest-picker__hint">Choose one or more interests.</p>
                    <div>
                      {suggestedInterests.map((interest) => {
                        const selected = interests.some((item) => item.toLowerCase() === interest.toLowerCase());
                        return (
                          <button
                            key={interest}
                            className={`trip-interest-chip${selected ? ' is-selected' : ''}`}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleInterest(interest)}
                            data-testid={`button-interest-${interest.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                          >
                            {selected && <Check size={12} aria-hidden="true" />}
                            {interest}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="trip-builder-aside" aria-label="Trip plan details">
            <div className="trip-builder-aside-card">
              <span className="mini-label">WHAT YOU’LL GET</span>
              <h3>A route you can change</h3>
              <ul>
                <li><Check size={15} />All selected destinations included</li>
                <li><Check size={15} />Day-by-day stop order and visit notes</li>
                <li><Check size={15} />General transport suggestions</li>
                <li><Check size={15} />Saved as an editable itinerary</li>
              </ul>
            </div>
          </aside>
        </div>
        <div className="trip-builder-actions">
          <button className="button-primary" type="submit"><Sparkles size={16} />Plan my trip</button>
        </div>
      </form>
    </main>
  );
}
