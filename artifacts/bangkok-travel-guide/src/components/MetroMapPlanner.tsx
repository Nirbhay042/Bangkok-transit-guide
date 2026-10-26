import { useState } from 'react';
import transitNetworkMap from '../assets/bangkok-transit-network.png';
import './MetroMapPlanner.css';

export function MetroMapPlanner() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  return (
    <section className="metro-map-planner" aria-label="Bangkok transit network map and station search">
      <form className="metro-map-planner__search" onSubmit={(event) => event.preventDefault()}>
        <label className="metro-map-planner__field">
          <span className="metro-map-planner__field-label">
            <span className="metro-map-planner__marker metro-map-planner__marker--from" aria-hidden="true" />
            From
          </span>
          <input
            type="search"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            placeholder="Search a station"
            aria-label="From"
            autoComplete="off"
            data-testid="input-metro-from"
          />
        </label>
        <div className="metro-map-planner__connector" aria-hidden="true" />
        <label className="metro-map-planner__field">
          <span className="metro-map-planner__field-label">
            <span className="metro-map-planner__marker metro-map-planner__marker--to" aria-hidden="true" />
            To
          </span>
          <input
            type="search"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="Search a station"
            aria-label="To"
            autoComplete="off"
            data-testid="input-metro-to"
          />
        </label>
      </form>

      <figure className="metro-map-planner__map">
        <img
          src={transitNetworkMap}
          alt="Bangkok Metropolitan Rapid Transit Network map, including rail lines, stations, and the map's original attribution."
          data-testid="img-bangkok-transit-network"
        />
      </figure>
    </section>
  );
}
