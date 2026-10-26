import { useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import transitNetworkMap from '../assets/bangkok-transit-network.png';
import './MetroMapPlanner.css';

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

export function MetroMapPlanner() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const mapViewportRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
    viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
  }, [zoom]);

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

      <div className="metro-map-planner__map-area">
        <div className="metro-map-planner__zoom" role="group" aria-label="Map zoom controls">
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => setZoom((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP))}
            disabled={zoom <= MIN_ZOOM}
            data-testid="button-metro-zoom-out"
          >
            <Minus size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => setZoom((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP))}
            disabled={zoom >= MAX_ZOOM}
            data-testid="button-metro-zoom-in"
          >
            <Plus size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Reset zoom"
            title="Reset zoom"
            onClick={() => setZoom(MIN_ZOOM)}
            disabled={zoom === MIN_ZOOM}
            data-testid="button-metro-zoom-reset"
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        </div>
        <div
          ref={mapViewportRef}
          className="metro-map-planner__viewport"
          role="region"
          aria-label="Bangkok Metropolitan Rapid Transit Network map, including rail lines, stations, and the map's original attribution."
          tabIndex={0}
          data-testid="region-metro-map"
        >
          <img
            src={transitNetworkMap}
            alt="Bangkok Metropolitan Rapid Transit Network map, including rail lines, stations, and the map's original attribution."
            style={{ height: `${zoom * 100}%` }}
            data-testid="img-bangkok-transit-network"
          />
        </div>
      </div>
    </section>
  );
}
