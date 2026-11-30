import type { CSSProperties } from "react";
import './RouteComparisonPanel.css';

export type RouteMode = 'driving' | 'walking' | 'transit';
export type RouteStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unavailable';

export type RouteComparison = {
  mode: RouteMode;
  status: RouteStatus;
  distanceMeters?: number;
  durationSeconds?: number;
  errorMessage?: string;
  alternatives?: Array<{ distanceMeters?: number; durationSeconds: number }>;
  selectedAlternativeIndex?: number;
  transfers?: number;
  departureTime?: string;
  arrivalTime?: string;
  walkingDurationSeconds?: number;
  waitingDurationSeconds?: number;
  legs?: Array<{
    mode: string;
    fromName: string;
    toName: string;
    routeName: string | null;
    lineColor: string | null;
    departureTime: string;
    arrivalTime: string;
    distanceMeters?: number;
    durationSeconds?: number;
  }>;
  dataNotice?: string | null;
};

type Props = {
  routes: RouteComparison[];
  selectedMode: RouteMode;
  onSelectMode(mode: RouteMode): void;
  onSelectAlternative?(mode: RouteMode, index: number): void;
  scheduleMode: "depart" | "arrive";
  scheduleTime: string;
  onScheduleModeChange(mode: "depart" | "arrive"): void;
  onScheduleTimeChange(time: string): void;
};

const modes: Array<{ mode: RouteMode; label: string; short: string }> = [
  { mode: 'driving', label: 'Driving', short: 'CAR' },
  { mode: 'walking', label: 'Walking', short: 'FOOT' },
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

function formatTime(value?: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: "Asia/Bangkok" });
}

function RouteStatusText({ route }: { route?: RouteComparison }) {
  if (!route || route.status === 'idle') return null;
  if (route.status === 'unavailable') return <span className="route-compare__message route-compare__message--quiet">{route.mode === 'transit' ? 'Transit routing is unavailable until a private MOTIS service is connected.' : 'Routing data unavailable for this mode.'}</span>;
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
      {route.mode === 'transit' && route.transfers !== undefined && <span className="route-compare__metric">
        <small>Transfers</small><strong>{route.transfers}</strong>
      </span>}
      {route.mode === 'transit' && route.walkingDurationSeconds !== undefined && <span className="route-compare__metric">
        <small>Walking</small><strong>{formatDuration(route.walkingDurationSeconds)}</strong>
      </span>}
      {route.mode === 'transit' && route.waitingDurationSeconds !== undefined && <span className="route-compare__metric">
        <small>Waiting</small><strong>{formatDuration(route.waitingDurationSeconds)}</strong>
      </span>}
      {route.mode === 'transit' && (route.departureTime || route.arrivalTime) && <span className="route-compare__metric">
        <small>Scheduled</small><strong>{formatTime(route.departureTime) || "—"} → {formatTime(route.arrivalTime) || "—"}</strong>
      </span>}
    </div>
  );
}

export default function RouteComparisonPanel({
  routes,
  selectedMode,
  onSelectMode,
  onSelectAlternative,
  scheduleMode,
  scheduleTime,
  onScheduleModeChange,
  onScheduleTimeChange,
}: Props) {
  const routeByMode = new Map(routes.map((route) => [route.mode, route]));
  const selectedRoute = routeByMode.get(selectedMode);

  return (
    <section className="route-compare" aria-label="Travel mode and route estimate">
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
                {mode === 'transit' && <svg viewBox="0 0 24 24"><path d="M12 2c-4.4 0-7 1.2-7 4v10c0 1.2.8 2.2 2 2.7L5.5 21h2.2l1.4-2h5.8l1.4 2h2.2L17 18.7c1.2-.5 2-1.5 2-2.7V6c0-2.8-2.6-4-7-4Zm-5 4.5c0-.8 1.7-1.5 5-1.5s5 .7 5 1.5V13H7V6.5Zm1 9.8a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Zm8 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Z" /></svg>}
              </span>
              <span className="route-compare__mode-copy"><small>{short}</small><strong>{label}</strong></span>
              <span className="route-compare__select-indicator" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {selectedMode === "transit" && (
        <div className="route-compare__schedule" aria-label="Transit schedule time">
          <label>
            <span>Plan for</span>
            <select
              value={scheduleMode}
              onChange={(event) => onScheduleModeChange(event.target.value as "depart" | "arrive")}
              data-testid="select-transit-time-mode"
            >
              <option value="depart">Depart at</option>
              <option value="arrive">Arrive by</option>
            </select>
          </label>
          <label>
            <span>Bangkok local time</span>
            <input
              type="datetime-local"
              value={scheduleTime}
              onChange={(event) => onScheduleTimeChange(event.target.value)}
              data-testid="input-transit-time"
            />
          </label>
        </div>
      )}

      {selectedRoute && selectedRoute.status !== 'idle' && (
        <div className="route-compare__result" aria-live="polite">
          <RouteStatusText route={selectedRoute} />
          {selectedRoute.status === 'ready' && selectedRoute.alternatives && selectedRoute.alternatives.length > 1 && (
            <div className="route-compare__alternatives" role="group" aria-label="Route alternatives">
              {selectedRoute.alternatives.map((alternative, index) => (
                <button
                  key={index}
                  type="button"
                  className={`route-compare__alternative${selectedRoute.selectedAlternativeIndex === index ? ' is-selected' : ''}`}
                  aria-pressed={selectedRoute.selectedAlternativeIndex === index}
                  onClick={() => onSelectAlternative?.(selectedMode, index)}
                >
                  <strong>Option {index + 1}</strong>
                  <span>{formatDuration(alternative.durationSeconds)}</span>
                  <small>{formatDistance(alternative.distanceMeters)}</small>
                </button>
              ))}
            </div>
          )}
          {selectedRoute.status === 'ready' && selectedRoute.mode === 'transit' && selectedRoute.legs && selectedRoute.legs.length > 0 && (
            <ol className="route-compare__legs" aria-label="Transit journey steps">
              {selectedRoute.legs.map((leg, index) => {
                const departure = formatTime(leg.departureTime);
                const arrival = formatTime(leg.arrivalTime);
                return <li key={`${leg.fromName}-${leg.toName}-${index}`}>
                  <span className="route-compare__leg-line" style={leg.lineColor ? { "--route-line-color": leg.lineColor } as CSSProperties : undefined} />
                  <span className="route-compare__leg-copy">
                    <strong>{leg.routeName || (leg.mode === "WALK" ? "Walk" : leg.mode)}</strong>
                    <small>{leg.fromName} → {leg.toName}</small>
                    {(departure || arrival) && <small>{departure || "—"} → {arrival || "—"}</small>}
                    {leg.durationSeconds !== undefined && <small>{formatDuration(leg.durationSeconds)}{leg.distanceMeters !== undefined ? ` · ${formatDistance(leg.distanceMeters)}` : ""}</small>}
                  </span>
                </li>;
              })}
            </ol>
          )}
          {selectedRoute.status === 'ready' && selectedRoute.dataNotice && (
            <p className="route-compare__notice">{selectedRoute.dataNotice}</p>
          )}
        </div>
      )}
    </section>
  );
}
