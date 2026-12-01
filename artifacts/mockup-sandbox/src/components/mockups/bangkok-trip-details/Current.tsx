import { Check, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import './_group.css';

const suggestedInterests = [
  'Temples & history',
  'Street food',
  'Markets',
  'Riverside',
  'Shopping',
  'Parks',
  'Neighborhood walks',
];

export function Current() {
  const [interests, setInterests] = useState<string[]>([]);
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => event.preventDefault();
  const toggleInterest = (interest: string) => {
    setInterests((selected) => selected.some((item) => item.toLowerCase() === interest.toLowerCase())
      ? selected.filter((item) => item.toLowerCase() !== interest.toLowerCase())
      : [...selected, interest]);
  };

  return (
    <main className="trip-details-preview">
      <form onSubmit={handleSubmit}>
        <div className="trip-builder-grid">
          <div className="trip-builder-fields">
            <section className="trip-builder-card" aria-labelledby="trip-settings-title">
              <div className="trip-builder-card-heading">
                <span className="trip-builder-step">02</span>
                <div>
                  <h3 id="trip-settings-title">Trip details</h3>
                  <p>Set the length and a total budget for the whole trip.</p>
                </div>
              </div>
              <label className="trip-builder-field" htmlFor="planner-trip-title-current">
                Trip name <span>Optional</span>
                <input id="planner-trip-title-current" placeholder="A long weekend in Bangkok" maxLength={120} />
              </label>
              <div className="trip-builder-settings">
                <label className="trip-builder-field" htmlFor="select-trip-days-current">
                  Number of days
                  <select id="select-trip-days-current" defaultValue="3">
                    {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => (
                      <option key={number} value={number}>{number} {number === 1 ? 'day' : 'days'}</option>
                    ))}
                  </select>
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-budget-current">
                  Total trip budget <span>THB</span>
                  <input id="input-trip-budget-current" type="number" min={500} step={500} defaultValue={15000} />
                  <span className="trip-budget-hint"><small>Minimum budget is ฿500.</small><small>Use ฿500 increments.</small></span>
                </label>
              </div>
              <div className="trip-builder-settings trip-builder-settings--stay">
                <label className="trip-builder-field" htmlFor="input-trip-check-in-current">
                  Check-in date
                  <input id="input-trip-check-in-current" type="date" defaultValue="2026-12-12" />
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-check-out-current">
                  Check-out date
                  <input id="input-trip-check-out-current" type="date" defaultValue="2026-12-15" />
                </label>
                <label className="trip-builder-field" htmlFor="input-trip-guests-current">
                  Guests
                  <input id="input-trip-guests-current" type="number" min={1} max={12} defaultValue={2} />
                </label>
              </div>
              <p className="trip-stay-note">Hotel research uses these dates and guest count. Any room availability and final price must be confirmed with the provider.</p>
              <label className="trip-builder-field" htmlFor="select-trip-pace-current">
                Travel pace
                <select id="select-trip-pace-current" defaultValue="balanced">
                  <option value="relaxed">Unhurried</option>
                  <option value="balanced">A bit of both</option>
                  <option value="packed">See more each day</option>
                </select>
              </label>
              <div className="trip-interest-field">
                <label htmlFor="input-trip-interests-current">Interests</label>
                <input
                  id="input-trip-interests-current"
                  placeholder="temples, street food, markets"
                  maxLength={600}
                  value={interests.join(', ')}
                  onChange={(event) => setInterests(event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
                />
                <div className="trip-interest-picker" role="group" aria-label="Interest options">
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
                        >
                          {interest}
                        </button>
                      );
                    })}
                  </div>
                </div>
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
            <div className="trip-builder-budget-note">
              <strong>About the budget</strong>
              <p>Your total trip budget is split across days. The plan shows hotel research and the site’s rail fare estimates where available; food and entry costs are not included.</p>
            </div>
            <div className="trip-builder-budget-note">
              <strong>About transport</strong>
              <p>Rail fares use the site’s current formulas when a matching route is available. They are not official live quotes; confirm with the operator before travelling.</p>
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
