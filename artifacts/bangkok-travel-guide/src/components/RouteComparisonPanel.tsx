import './RouteComparisonPanel.css';

export type RouteMode = 'driving' | 'walking' | 'cycling' | 'transit';
export type RouteStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unavailable';

export type RouteComparison = {
  mode: RouteMode;
  status: RouteStatus;
  distanceMeters?: number;
  durationSeconds?: number;
  errorMessage?: string;
};

type Props = {
  routes: RouteComparison[];
  selectedMode: RouteMode;
  onSelectMode(mode: RouteMode): void;
  originLabel?: string;
  destinationLabel?: string;
};

const modes: Array<{ mode: RouteMode; label: string; short: string }> = [
  { mode: 'driving', label: 'Driving', short: 'CAR' },
  { mode: 'walking', label: 'Walking', short: 'FOOT' },
  { mode: 'cycling', label: 'Cycling', short: 'BIKE' },
  { mode: 'transit', label: 'Transit', short: 'RAIL' },
];

function formatDistance(meters?: number) {
  if (meters === undefined || !Number.isFinite(meters) || meters < 0) return 'Distance unavailable';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`;
}

function formatDuration(seconds?: number) {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return 'Duration unavailable';
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${minutes} min`;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

function RouteStatusText({ route }: { route?: RouteComparison }) {
  if (!route || route.status === 'idle') return <span className="route-compare__message">Choose a route to see an estimate.</span>;
  if (route.mode === 'transit') return <span className="route-compare__message route-compare__message--quiet">Bus/train route options and estimated times open in Google Maps.</span>;
  if (route.status === 'unavailable') return <span className="route-compare__message route-compare__message--quiet">Routing data unavailable for this mode.</span>;
  if (route.status === 'loading') {
    return <span className="route-compare__message route-compare__message--loading" role="status">Finding a route estimate…</span>;
  }
  if (route.status === 'error') {
    return <span className="route-compare__message route-compare__message--error" role="status">{route.errorMessage || 'This route estimate could not be loaded.'}</span>;
  }
  return (
    <div className="route-compare__metrics" aria-label="Route estimate">
      <span className="route-compare__metric" data-testid={`route-distance-${route.mode}`}>
        <small>Distance</small><strong>{formatDistance(route.distanceMeters)}</strong>
      </span>
      <span className="route-compare__metric" data-testid={`route-duration-${route.mode}`}>
        <small>Estimated time</small><strong>{formatDuration(route.durationSeconds)}</strong>
      </span>
    </div>
  );
}

export default function RouteComparisonPanel({
  routes,
  selectedMode,
  onSelectMode,
  originLabel,
  destinationLabel,
}: Props) {
  const routeByMode = new Map(routes.map((route) => [route.mode, route]));
  const selectedRoute = routeByMode.get(selectedMode);

  return (
    <section className="route-compare" aria-label="Compare route options">
      <header className="route-compare__header">
        <div>
          <p className="route-compare__eyebrow">MAP ROUTES <span aria-hidden="true">/</span> COMPARE</p>
          <h2>Choose how to get there</h2>
        </div>
        <span className="route-compare__index" aria-hidden="true">01—04</span>
      </header>

      <div className="route-compare__journey" aria-label="Route endpoints">
        <span className="route-compare__endpoint">
          <i aria-hidden="true" /><small>FROM</small>
          <strong data-testid="route-origin">{originLabel?.trim() || 'Starting point'}</strong>
        </span>
        <span className="route-compare__journey-line" aria-hidden="true" />
        <span className="route-compare__endpoint route-compare__endpoint--end">
          <i aria-hidden="true" /><small>TO</small>
          <strong data-testid="route-destination">{destinationLabel?.trim() || 'Choose a destination'}</strong>
        </span>
      </div>

      <div className="route-compare__options" role="group" aria-label="Travel mode">
        {modes.map(({ mode, label, short }) => {
          const active = selectedMode === mode;
          return (
            <button
              key={mode}
              type="button"
              className={`route-compare__option${active ? ' is-selected' : ''}`}
              aria-pressed={active}
              onClick={() => onSelectMode(mode)}
              data-testid={`button-route-mode-${mode}`}
            >
              <span className="route-compare__mode-mark" aria-hidden="true">
                {mode === 'driving' && <svg viewBox="0 0 24 24"><path d="M5 16.5 3.8 14l1.7-6h13l1.7 6-1.2 2.5v3h-2v-2H7v2H5zM5.7 13h12.6l-1.1-3.8H6.8zM7 15.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Zm10 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z" /></svg>}
                {mode === 'walking' && <svg viewBox="0 0 24 24"><path d="M13 5.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2ZM9.7 22l2.2-6.8-2-2-2.1 4.3-3.6-.8-.5 2 5.1 1.1 1.1-2.2-.9 4.4zm8.8-11.7-4.2-3.7a2 2 0 0 0-2.9.4l-2.8 4.2a2 2 0 0 0 .3 2.6l2.5 2.3 1.6 4.4 2-.7-1.8-4.9-2.3-2.2 1.7-2.5 2.8 2.4 3.7.6.3-2z" /></svg>}
                {mode === 'cycling' && <svg viewBox="0 0 24 24"><path d="M6.5 18a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Zm11 0a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7ZM6.5 16a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm11 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8 13l3-5h3l2 3h-2l-1-1-2 3h4l-2-4 2-1 3 5h-2l-1-2h-4l-1 2zM13 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" /></svg>}
                {mode === 'transit' && <svg viewBox="0 0 24 24"><path d="M12 2c-4.4 0-7 1.2-7 4v10c0 1.2.8 2.2 2 2.7L5.5 21h2.2l1.4-2h5.8l1.4 2h2.2L17 18.7c1.2-.5 2-1.5 2-2.7V6c0-2.8-2.6-4-7-4Zm-5 4.5c0-.8 1.7-1.5 5-1.5s5 .7 5 1.5V13H7V6.5Zm1 9.8a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Zm8 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Z" /></svg>}
              </span>
              <span className="route-compare__mode-copy"><small>{short}</small><strong>{label}</strong></span>
              <span className="route-compare__select-indicator" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="route-compare__result" aria-live="polite">
        <div className="route-compare__result-heading">
          <span className="route-compare__result-label">SELECTED ROUTE</span>
          <span className="route-compare__provider">{selectedMode === 'transit' ? 'GOOGLE MAPS · EXTERNAL' : 'OPENSTREETMAP ROUTING'}</span>
        </div>
        <RouteStatusText route={selectedRoute} />
      </div>

      {selectedMode !== 'transit' && <p className="route-compare__note" data-testid="route-estimate-note">
        Estimates are from OpenStreetMap routing and do not include live traffic.
      </p>}
    </section>
  );
}
