import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Bus, ChevronDown, Clock3, ExternalLink, MapPin, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { busRoutePath, buildBusSeoIndex, type BusSeoLinkGroup } from '../lib/bus-seo';
import busRouteDataUrl from '../data/bangkok-bus-routes.json?url';
import './BusHome.css';

type BusStop = {
  direction: string;
  sequence: number;
  name: string;
  sourceUrl: string;
};

type BusSummary = {
  displayName: string;
  alternateNumber: string;
  operator: string;
  fareNote: string;
  routeType: string;
  frequent: boolean;
  operatingHours: string;
  inboundStopCount: number;
  outboundStopCount: number;
  totalStopCount: number;
  inboundRoute: string;
  outboundRoute: string;
};

type BusRoute = {
  code: string;
  detailUrl: string;
  summary: BusSummary | null;
  stops: BusStop[];
};

type BusData = {
  directorySource: string;
  overviewSource: string;
  directoryCapturedAt: string;
  directoryCount: number;
  summaryCount: number;
  routes: BusRoute[];
  operatorGuideRows: { topic: string; value: string; notes: string }[];
};

type JourneyMatch = {
  route: BusRoute;
  direction: string;
  fromStop: BusStop;
  toStop: BusStop;
};

function normalizeStop(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ')
    .trim();
}

function routeLabel(route: BusRoute) {
  return route.summary?.displayName || `Bus line ${route.code}`;
}

function fareLabel(route: BusRoute) {
  if (!route.summary?.fareNote || route.summary.fareNote.startsWith('Not listed')) {
    return 'Not listed';
  }
  return route.summary.fareNote;
}

function RouteDetails({ route }: { route: BusRoute }) {
  const summary = route.summary;
  const groups = ['Inbound', 'Outbound', 'Main Route']
    .map((direction) => ({
      direction,
      stops: route.stops
        .filter((stop) => stop.direction === direction)
        .sort((a, b) => a.sequence - b.sequence),
    }))
    .filter((group) => group.stops.length > 0);

  if (!summary) {
    return (
      <div className="bus-route-detail bus-route-detail--missing">
        <p>Is route ki summary aur stop list uploaded data mein nahi hai.</p>
        <a href={route.detailUrl} target="_blank" rel="noopener noreferrer">
          TransitBangkok par route dekhein <ExternalLink size={15} aria-hidden="true" />
        </a>
      </div>
    );
  }

  return (
    <div className="bus-route-detail">
      <dl className="bus-route-facts">
        <div><dt>Route type</dt><dd>{summary.routeType}</dd></div>
        <div><dt>Operating hours</dt><dd>{summary.operatingHours}</dd></div>
        <div>
          <dt>Operator fare guide</dt>
          <dd>{fareLabel(route)} <span>Operator-level, not a route quote.</span></dd>
        </div>
        <div><dt>Stop entries</dt><dd>{summary.totalStopCount}</dd></div>
      </dl>

      {groups.length > 0 ? (
        <div className="bus-stop-groups">
          {groups.map(({ direction, stops }) => (
            <section className="bus-stop-group" key={direction} aria-label={`${direction} stops`}>
              <h4>{direction === 'Main Route' ? 'Direction not specified in source' : direction}</h4>
              <ol>
                {stops.map((stop) => (
                  <li key={`${direction}-${stop.sequence}-${stop.name}`}>
                    <span className="bus-stop-sequence">{stop.sequence}</span>
                    <span>{stop.name}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <p className="bus-data-note">The uploaded file has no stop list for this route.</p>
      )}

      <p className="bus-data-note">
        Stop names and sequence are available; stop coordinates are not included, so this page does not draw a map route.
      </p>
      <a className="bus-source-link" href={route.detailUrl} target="_blank" rel="noopener noreferrer">
        Open TransitBangkok route page <ExternalLink size={15} aria-hidden="true" />
      </a>
    </div>
  );
}

function RouteRow({ route }: { route: BusRoute }) {
  const summary = route.summary;
  const [open, setOpen] = useState(false);
  return (
    <article className="bus-route-row" data-testid={`row-bus-route-${route.code}`}>
      <div className="bus-route-row__main">
        <div className="bus-route-identity">
          <span className="bus-route-number">{route.code}</span>
          <div>
            <h3>{routeLabel(route)}</h3>
            {summary?.alternateNumber && <p>Alternate number: {summary.alternateNumber}</p>}
            {!summary && <p>Details not present in uploaded file</p>}
          </div>
        </div>
        {summary ? (
          <>
            <span className="bus-route-operator">{summary.operator === 'Unspecified' ? 'Operator not listed' : summary.operator}</span>
            <span className="bus-route-hours"><Clock3 size={15} aria-hidden="true" />{summary.operatingHours}</span>
            <span className="bus-route-stops">{summary.totalStopCount} stop entries</span>
          </>
        ) : (
          <a className="bus-route-source-link" href={route.detailUrl} target="_blank" rel="noopener noreferrer">
            Source page <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
        {summary && (
          <button
            className="bus-route-expand"
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            data-testid={`button-bus-details-${route.code}`}
          >
            {open ? 'Hide details' : 'Route details'}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {summary && (
        <>
          <div className="bus-route-row__meta">
            <span>{summary.routeType}</span>
            {summary.frequent && <span>Frequent route</span>}
            <span className="bus-route-row__fare">Operator fare guide: {fareLabel(route)}</span>
            <a className="bus-route-detail-link" href={busRoutePath(route.code)} data-testid={`link-bus-route-page-${route.code}`}>
              Full bus route page
            </a>
          </div>
          {open && <RouteDetails route={route} />}
        </>
      )}
      {!summary && (
        <div className="bus-route-row__meta">
          <span>No further route details are listed in the workbook.</span>
          <a className="bus-route-detail-link" href={busRoutePath(route.code)} data-testid={`link-bus-route-page-${route.code}`}>
            Open route record
          </a>
        </div>
      )}
    </article>
  );
}

export default function BusHome() {
  const [routeData, setRouteData] = useState<BusData | null>(null);
  const [routeDataError, setRouteDataError] = useState('');
  const [mode, setMode] = useState<'journey' | 'number'>('journey');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [journey, setJourney] = useState<{ from: string; to: string } | null>(null);
  const [journeyError, setJourneyError] = useState('');
  const [numberInput, setNumberInput] = useState('');
  const [numberSearch, setNumberSearch] = useState('');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [operatorFilter, setOperatorFilter] = useState('All operators');
  const [typeFilter, setTypeFilter] = useState('All route types');
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRouteData(null);
    setRouteDataError('');
    fetch(busRouteDataUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Bus route data request failed: ${response.status}`);
        return response.json() as Promise<BusData>;
      })
      .then((payload) => {
        if (!Array.isArray(payload.routes) || !Array.isArray(payload.operatorGuideRows)) {
          throw new Error('Bus route data has an unexpected format.');
        }
        if (!cancelled) setRouteData(payload);
      })
      .catch(() => {
        if (!cancelled) setRouteDataError('Bus route data could not load. Check your connection and try again.');
      });
    return () => { cancelled = true; };
  }, [loadAttempt]);

  const stopNames = useMemo(() => Array.from(new Set(
    (routeData?.routes ?? []).flatMap((route) => route.stops
      .filter((stop) => stop.direction === 'Inbound' || stop.direction === 'Outbound')
      .map((stop) => stop.name)),
  )).sort((a, b) => a.localeCompare(b)), [routeData]);

  const journeyMatches = useMemo<JourneyMatch[]>(() => {
    if (!journey || !routeData) return [];
    const fromKey = normalizeStop(journey.from);
    const toKey = normalizeStop(journey.to);
    const matches: JourneyMatch[] = [];

    for (const route of routeData.routes) {
      if (!route.summary) continue;
      for (const direction of ['Inbound', 'Outbound']) {
        const orderedStops = route.stops
          .filter((stop) => stop.direction === direction)
          .sort((a, b) => a.sequence - b.sequence);
        const fromStop = orderedStops.find((stop) => normalizeStop(stop.name) === fromKey);
        const toStop = orderedStops.find((stop) => normalizeStop(stop.name) === toKey);
        if (fromStop && toStop && fromStop.sequence < toStop.sequence) {
          matches.push({ route, direction, fromStop, toStop });
        }
      }
    }
    return matches;
  }, [journey, routeData]);

  const numberMatches = useMemo(() => {
    const query = numberSearch.trim().toLocaleLowerCase().replace(/\s+/g, '');
    if (!query) return [];
    return (routeData?.routes ?? []).filter((route) => {
      const code = route.code.toLocaleLowerCase().replace(/\s+/g, '');
      const alternate = route.summary?.alternateNumber.toLocaleLowerCase().replace(/\s+/g, '') || '';
      return code.includes(query) || alternate.includes(query);
    });
  }, [numberSearch, routeData]);

  const frequentRoutes = useMemo(
    () => (routeData?.routes ?? []).filter((route) => route.summary?.frequent).slice(0, 6),
    [routeData],
  );

  const filteredRoutes = useMemo(() => {
    const query = directoryQuery.trim().toLocaleLowerCase();
    return (routeData?.routes ?? []).filter((route) => {
      const summary = route.summary;
      const matchesQuery = !query
        || route.code.toLocaleLowerCase().includes(query)
        || (summary?.alternateNumber.toLocaleLowerCase().includes(query) ?? false)
        || (summary?.displayName.toLocaleLowerCase().includes(query) ?? false);
      const matchesOperator = operatorFilter === 'All operators'
        || (operatorFilter === 'Operator not listed'
          ? summary?.operator === 'Unspecified'
          : summary?.operator === operatorFilter);
      const matchesType = typeFilter === 'All route types' || summary?.routeType === typeFilter;
      return matchesQuery && matchesOperator && matchesType;
    });
  }, [directoryQuery, operatorFilter, typeFilter, routeData]);

  const guideValues = useMemo(
    () => new Map((routeData?.operatorGuideRows ?? []).map((row) => [row.topic, row])),
    [routeData],
  );
  const seoLinkGroups = useMemo<BusSeoLinkGroup[]>(
    () => routeData ? buildBusSeoIndex(routeData).featuredLinks : [],
    [routeData],
  );

  function handleJourneySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJourneyError('');
    const from = stopNames.find((stop) => normalizeStop(stop) === normalizeStop(fromInput));
    const to = stopNames.find((stop) => normalizeStop(stop) === normalizeStop(toInput));

    if (!from || !to) {
      setJourney(null);
      setJourneyError('Choose both stops from the available stop-name suggestions.');
      return;
    }
    if (normalizeStop(from) === normalizeStop(to)) {
      setJourney(null);
      setJourneyError('Choose two different stops.');
      return;
    }
    setJourney({ from, to });
  }

  function handleNumberSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNumberSearch(numberInput);
  }

  if (!routeData) {
    return (
      <AppShell
        eyebrow="Bus routes"
        title="Find your Bangkok bus"
        intro="Loading the supplied bus route directory."
        className="bus-page-shell"
      >
        <div className="bus-home">
          <div className={`bus-empty-state${routeDataError ? ' bus-empty-state--error' : ''}`} role={routeDataError ? 'alert' : 'status'}>
            <h2>{routeDataError ? 'Bus data did not load' : 'Loading bus routes'}</h2>
            <p>{routeDataError || 'Reading the route and stop lists from this page’s data file.'}</p>
            {routeDataError && (
              <button className="bus-secondary-button" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                Try again
              </button>
            )}
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      eyebrow="Bus routes"
      title="Find your Bangkok bus"
      intro="Search by listed stop names or look up a bus number. Results use only the supplied route data."
      className="bus-page-shell"
    >
      <div className="bus-home">
        <section className="bus-search-sheet" aria-label="Find a bus">
          <div className="bus-search-sheet__heading">
            <div>
              <p className="bus-section-label">Start with your route</p>
              <h2>Where are you going?</h2>
            </div>
            <p>Search matches stops in the same direction and in stop order.</p>
          </div>

          <div className="bus-search-tabs" aria-label="Bus search type">
            <button
              type="button"
              aria-pressed={mode === 'journey'}
              className={mode === 'journey' ? 'is-active' : ''}
              onClick={() => setMode('journey')}
              data-testid="tab-bus-journey-search"
            >
              From to
            </button>
            <button
              type="button"
              aria-pressed={mode === 'number'}
              className={mode === 'number' ? 'is-active' : ''}
              onClick={() => setMode('number')}
              data-testid="tab-bus-number-search"
            >
              Bus number
            </button>
          </div>

          {mode === 'journey' ? (
            <form className="bus-search-form" onSubmit={handleJourneySubmit}>
              <label className="bus-field">
                <span>Starting point</span>
                <span className="bus-input-wrap">
                  <MapPin size={17} aria-hidden="true" />
                  <input
                    type="text"
                    list="bus-stop-name-options"
                    value={fromInput}
                    onChange={(event) => setFromInput(event.target.value)}
                    placeholder="Choose a listed bus stop"
                    autoComplete="off"
                    aria-label="Starting bus stop"
                    data-testid="input-bus-from"
                  />
                </span>
              </label>
              <ArrowRight className="bus-search-direction" size={20} aria-hidden="true" />
              <label className="bus-field">
                <span>Destination</span>
                <span className="bus-input-wrap">
                  <MapPin size={17} aria-hidden="true" />
                  <input
                    type="text"
                    list="bus-stop-name-options"
                    value={toInput}
                    onChange={(event) => setToInput(event.target.value)}
                    placeholder="Choose a listed bus stop"
                    autoComplete="off"
                    aria-label="Destination bus stop"
                    data-testid="input-bus-to"
                  />
                </span>
              </label>
              <datalist id="bus-stop-name-options">
                {stopNames.map((name) => <option value={name} key={name} />)}
              </datalist>
              <button className="bus-primary-button" type="submit" data-testid="button-search-bus-journey">
                <Search size={17} aria-hidden="true" />
                Search buses
              </button>
              {journeyError && <p className="bus-form-message bus-form-message--error" role="alert">{journeyError}</p>}
              {!journeyError && (
                <p className="bus-form-message">
                  Suggestions come from the uploaded stop list. Place names without a matching stop are not converted to nearby stops.
                </p>
              )}
            </form>
          ) : (
            <form className="bus-number-form" onSubmit={handleNumberSubmit}>
              <label className="bus-field">
                <span>Bus number or alternate number</span>
                <span className="bus-input-wrap">
                  <Bus size={17} aria-hidden="true" />
                  <input
                    type="search"
                    value={numberInput}
                    onChange={(event) => setNumberInput(event.target.value)}
                    placeholder="For example, 3 or 3-35"
                    aria-label="Bus number or alternate number"
                    data-testid="input-bus-number"
                  />
                </span>
              </label>
              <button className="bus-primary-button" type="submit" data-testid="button-search-bus-number">
                <Search size={17} aria-hidden="true" />
                Find route
              </button>
              <p className="bus-form-message">
                Search checks the route number and alternate number in the directory.
              </p>
            </form>
          )}
        </section>

        <section className="bus-seo-link-groups" aria-label="Browse individual bus pages">
          {seoLinkGroups.map((group) => (
            <div className="bus-seo-link-group" key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {group.links.map((item) => (
                  <li key={item.path}><a href={item.path}>{item.label}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {journey && mode === 'journey' && (
          <section className="bus-results-section" id="journey-results" aria-live="polite">
            <div className="bus-section-heading">
              <div>
                <p className="bus-section-label">Journey search</p>
                <h2>{journey.from} <ArrowRight size={20} aria-hidden="true" /> {journey.to}</h2>
              </div>
              <p>{journeyMatches.length} matching route directions</p>
            </div>
            {journeyMatches.length > 0 ? (
              <div className="bus-match-list">
                {journeyMatches.map(({ route, direction, fromStop, toStop }) => (
                  <article className="bus-match-row" key={`${route.code}-${direction}`} data-testid={`result-bus-${route.code}-${direction.toLowerCase()}`}>
                    <div>
                      <span className="bus-route-number">{route.code}</span>
                      <h3>{routeLabel(route)}</h3>
                      {route.summary?.alternateNumber && <p>Alternate number: {route.summary.alternateNumber}</p>}
                    </div>
                    <div className="bus-match-direction">{direction}</div>
                    <div className="bus-match-stops">
                      <span>{fromStop.name} · stop {fromStop.sequence}</span>
                      <ArrowRight size={16} aria-hidden="true" />
                      <span>{toStop.name} · stop {toStop.sequence}</span>
                    </div>
                    <div className="bus-match-meta">
                      <span className="bus-match-status">Available for selected stops</span>
                      <span>{route.summary?.operator === 'Unspecified' ? 'Operator not listed' : route.summary?.operator}</span>
                      <span>{route.summary?.operatingHours}</span>
                      <span>Operator fare guide: {fareLabel(route)}</span>
                      <a href={busRoutePath(route.code)} data-testid={`link-bus-match-route-${route.code}-${direction.toLowerCase()}`}>Full route details</a>
                    </div>
                    <details className="bus-match-details">
                      <summary>Show full stop list</summary>
                      <RouteDetails route={route} />
                    </details>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bus-empty-state" data-testid="status-no-bus-journey-results">
                <h3>No listed bus matches this journey</h3>
                <p>
                  The uploaded data has no route containing both selected stops in the same direction and sequence.
                  This does not confirm that no bus operates between them.
                </p>
              </div>
            )}
          </section>
        )}

        {mode === 'number' && numberSearch.trim() && (
          <section className="bus-results-section" aria-live="polite">
            <div className="bus-section-heading">
              <div>
                <p className="bus-section-label">Bus number search</p>
                <h2>Matches for “{numberSearch.trim()}”</h2>
              </div>
              <p>{numberMatches.length} directory matches</p>
            </div>
            {numberMatches.length > 0 ? (
              <div className="bus-route-list">
                {numberMatches.map((route) => <RouteRow key={route.code} route={route} />)}
              </div>
            ) : (
              <div className="bus-empty-state" data-testid="status-no-bus-number-results">
                <h3>No matching directory entry</h3>
                <p>Try the listed bus number or its alternate number.</p>
              </div>
            )}
          </section>
        )}

        <section className="bus-data-coverage" aria-label="Dataset coverage">
          <p className="bus-section-label">Current dataset</p>
          <div className="bus-coverage-grid">
            <div><strong>{routeData.directoryCount}</strong><span>directory entries</span></div>
            <div><strong>{routeData.summaryCount}</strong><span>route summaries</span></div>
            <div><strong>{routeData.routes.filter((route) => route.stops.length > 0).length}</strong><span>routes with stop rows</span></div>
          </div>
          <p>
            Some directory entries have no summary in the uploaded file. Stop coordinates are not included, so no map route is drawn.
            Missing hours, stops, or route fares are not inferred.
          </p>
        </section>

        <section className="bus-frequent-section" aria-labelledby="bus-frequent-title">
          <div className="bus-section-heading">
            <div>
              <p className="bus-section-label">Marked frequent in the source</p>
              <h2 id="bus-frequent-title">Frequent routes</h2>
            </div>
            <p>Source flag only; not a live service or arrival status.</p>
          </div>
          <div className="bus-route-list">
            {frequentRoutes.map((route) => <RouteRow key={route.code} route={route} />)}
          </div>
        </section>

        <section className="bus-directory-section" id="bus-directory" aria-labelledby="bus-directory-title">
          <div className="bus-section-heading">
            <div>
              <p className="bus-section-label">Browse the directory</p>
              <h2 id="bus-directory-title">All bus routes</h2>
            </div>
            <p>{filteredRoutes.length} entries</p>
          </div>
          <div className="bus-directory-filters">
            <label className="bus-directory-search">
              <span className="sr-only">Search bus routes</span>
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={directoryQuery}
                onChange={(event) => setDirectoryQuery(event.target.value)}
                placeholder="Search bus number or alternate number"
                data-testid="input-bus-directory-search"
              />
            </label>
            <label>
              <span className="sr-only">Filter by operator</span>
              <select value={operatorFilter} onChange={(event) => setOperatorFilter(event.target.value)} data-testid="select-bus-operator">
                <option>All operators</option>
                <option>BMTA</option>
                <option>TSB</option>
                <option>Operator not listed</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by route type</span>
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} data-testid="select-bus-route-type">
                <option>All route types</option>
                {[...new Set(routeData.routes.map((route) => route.summary?.routeType).filter((value): value is string => Boolean(value)))].map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
          </div>
          {filteredRoutes.length > 0 ? (
            <>
              <div className="bus-route-list">
                {(showAllRoutes ? filteredRoutes : filteredRoutes.slice(0, 9)).map((route) => (
                  <RouteRow key={route.code} route={route} />
                ))}
              </div>
              {filteredRoutes.length > 9 && (
                <button
                  className="bus-secondary-button"
                  type="button"
                  onClick={() => setShowAllRoutes((value) => !value)}
                  data-testid="button-toggle-bus-directory"
                >
                  {showAllRoutes ? 'Show fewer routes' : `Show all ${filteredRoutes.length} routes`}
                </button>
              )}
            </>
          ) : (
            <div className="bus-empty-state">
              <h3>No routes match these filters</h3>
              <p>Change the number, operator, or route type filter.</p>
            </div>
          )}
        </section>

        <section className="bus-fare-section" aria-labelledby="bus-fares-title">
          <div className="bus-section-heading">
            <div>
              <p className="bus-section-label">From the uploaded operator guide</p>
              <h2 id="bus-fares-title">Fares and operators</h2>
            </div>
            <p>These are operator-level guide values, not confirmed fares for an individual route.</p>
          </div>
          <div className="bus-operator-grid">
            {[
              {
                name: 'BMTA',
                fields: ['Regular Bus Fare', 'Air-Conditioned (AC) Bus Fare', 'Weekly Advance Ticket (Regular)', 'Weekly Advance Ticket (AC)', 'Monthly Advance Ticket (Regular)', 'Monthly Advance Ticket (AC)'],
              },
              {
                name: 'Thai Smile Bus',
                fields: ['Single Journey Fare', 'Daily Maximum Fare Cap (Bus)', 'Daily Maximum Fare Cap (Bus + Boat)', 'HOP Card'],
              },
            ].map((operator) => (
              <article className="bus-operator-entry" key={operator.name}>
                <h3>{operator.name}</h3>
                <dl>
                  {operator.fields.map((field) => {
                    const row = guideValues.get(field);
                    return row ? (
                      <div key={field}>
                        <dt>{field}</dt>
                        <dd>{row.value}</dd>
                        {row.notes && <p>{row.notes}</p>}
                      </div>
                    ) : null;
                  })}
                </dl>
              </article>
            ))}
          </div>
          <p className="bus-source-note">
            Source: <a href={routeData.overviewSource} target="_blank" rel="noopener noreferrer">TransitBangkok bus guide <ExternalLink size={14} aria-hidden="true" /></a>
            <span>Directory snapshot: {routeData.directoryCapturedAt}</span>
          </p>
        </section>
      </div>
    </AppShell>
  );
}
