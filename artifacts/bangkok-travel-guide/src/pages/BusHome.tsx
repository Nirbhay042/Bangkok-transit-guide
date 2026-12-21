import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BusFront, ChevronDown, Clock3, ExternalLink, MapPin, Search, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { busRoutePath, buildBusSeoIndex, type BusSeoLinkGroup } from '../lib/bus-seo';
import busRouteDataUrl from '../data/bangkok-bus-routes.json?url';
import './BusHome.css';

type BusStop = { direction: string; sequence: number; name: string; sourceUrl: string };
type BusSummary = {
  displayName: string; alternateNumber: string; operator: string; fareNote: string; routeType: string;
  frequent: boolean; operatingHours: string; inboundStopCount: number; outboundStopCount: number;
  totalStopCount: number; inboundRoute: string; outboundRoute: string;
};
type BusRoute = { code: string; detailUrl: string; summary: BusSummary | null; stops: BusStop[] };
type GuideRow = { topic: string; value: string; notes: string };
type BusData = {
  sourceWorkbook: string; directorySource: string; overviewSource: string; directoryCapturedAt: string;
  directoryCount: number; summaryCount: number; routes: BusRoute[]; operatorGuideRows: GuideRow[];
};
type JourneyMatch = { route: BusRoute; direction: string; fromStop: BusStop; toStop: BusStop };

const notListed = (value: string | number | null | undefined) =>
  value === null || value === undefined || String(value).trim() === '' ? 'Not listed' : String(value);

function normalizeStop(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ').trim();
}
function routeLabel(route: BusRoute) { return route.summary?.displayName || `Bus line ${route.code}`; }

function RouteDetails({ route }: { route: BusRoute }) {
  const summary = route.summary;
  const directions = Array.from(new Set(route.stops.map((stop) => stop.direction)));
  const groups = directions.map((direction) => ({
    direction,
    stops: route.stops.filter((stop) => stop.direction === direction).slice().sort((a, b) => a.sequence - b.sequence),
  }));
  const facts: [string, string | number][] = summary ? [
    ['Display name', summary.displayName], ['Alternate number', summary.alternateNumber],
    ['Operator', summary.operator], ['Fare note', summary.fareNote], ['Route type', summary.routeType],
    ['Frequent in source', summary.frequent ? 'Yes' : 'No'], ['Operating hours', summary.operatingHours],
    ['Inbound stop count', summary.inboundStopCount], ['Outbound stop count', summary.outboundStopCount],
    ['Total stop count', summary.totalStopCount], ['Inbound route', summary.inboundRoute],
    ['Outbound route', summary.outboundRoute],
  ] : [];
  return (
    <div className="bus-route-detail">
      {!summary && <p className="bus-data-note">Summary fields: Not listed in this workbook record. The source record link remains available below.</p>}
      {summary && <dl className="bus-route-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{notListed(value)}</dd></div>)}
      </dl>}
      {groups.length ? <div className="bus-stop-groups">
        {groups.map(({ direction, stops }) => <section className="bus-stop-group" key={direction} aria-label={`${direction} stops`}>
          <h4>{direction} <span>{stops.length} listed entries</span></h4>
          <ol>{stops.map((stop) => <li key={`${direction}-${stop.sequence}-${stop.name}`}>
            <span className="bus-stop-sequence">{stop.sequence}</span>
            <span className="bus-stop-name">{stop.name}</span>
            <a href={stop.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open source record for ${stop.name}, stop ${stop.sequence}`} data-testid={`link-stop-source-${route.code}-${direction.toLowerCase().replace(/\s+/g, '-')}-${stop.sequence}`}>
              Source <ExternalLink size={13} aria-hidden="true" />
            </a>
          </li>)}</ol>
        </section>)}
      </div> : <p className="bus-data-note">Stop entries: Not listed for this route.</p>}
      <p className="bus-data-note">Stop names, direction, order, and source links are listed as supplied. No stop coordinates or route geometry are present, so no map is drawn.</p>
      <a className="bus-source-link" href={route.detailUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-route-source-${route.code}`}>
        Open source route record <ExternalLink size={15} aria-hidden="true" />
      </a>
    </div>
  );
}

function RouteRow({ route }: { route: BusRoute }) {
  const summary = route.summary;
  const [open, setOpen] = useState(false);
  return <article className="bus-route-row" data-testid={`row-bus-route-${route.code}`}>
    <div className="bus-route-row__main">
      <div className="bus-route-identity">
        <span className="bus-route-number">{route.code}</span>
        <div><h3>{routeLabel(route)}</h3><p>{summary ? `Alternate number: ${notListed(summary.alternateNumber)}` : 'Summary: Not listed'}</p></div>
      </div>
      <span className="bus-route-operator">{summary ? notListed(summary.operator) : 'Operator: Not listed'}</span>
      <span className="bus-route-hours"><Clock3 size={15} aria-hidden="true" />{summary ? notListed(summary.operatingHours) : 'Hours: Not listed'}</span>
      <span className="bus-route-stops">{route.stops.length} stop entries</span>
      <button className="bus-route-expand" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} data-testid={`button-bus-details-${route.code}`}>
        {open ? 'Close record' : 'Full record'} <ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
    <div className="bus-route-row__meta">
      {summary ? <><span>{notListed(summary.routeType)}</span><span>{summary.frequent ? 'Frequent flag: Yes' : 'Frequent flag: No'}</span><span className="bus-route-row__fare">Fare note: {notListed(summary.fareNote)}</span></> : <span>Summary details: Not listed in workbook</span>}
      <a className="bus-route-detail-link" href={busRoutePath(route.code)} data-testid={`link-bus-route-page-${route.code}`}>Canonical route page <ArrowUpRight size={14} aria-hidden="true" /></a>
      <a className="bus-route-detail-link" href={route.detailUrl} target="_blank" rel="noopener noreferrer">Workbook source record <ExternalLink size={14} aria-hidden="true" /></a>
    </div>
    {open && <RouteDetails route={route} />}
  </article>;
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
    setRouteData(null); setRouteDataError('');
    fetch(busRouteDataUrl).then((response) => {
      if (!response.ok) throw new Error(`Bus route data request failed: ${response.status}`);
      return response.json() as Promise<BusData>;
    }).then((payload) => {
      if (!Array.isArray(payload.routes) || !Array.isArray(payload.operatorGuideRows)) throw new Error('Unexpected bus data format.');
      if (!cancelled) setRouteData(payload);
    }).catch(() => {
      if (!cancelled) setRouteDataError('Bus route data could not load. Check your connection and try again.');
    });
    return () => { cancelled = true; };
  }, [loadAttempt]);

  const stopNames = useMemo(() => Array.from(new Set((routeData?.routes ?? []).flatMap((route) =>
    route.stops.filter((stop) => stop.direction === 'Inbound' || stop.direction === 'Outbound').map((stop) => stop.name),
  ))).sort((a, b) => a.localeCompare(b)), [routeData]);

  const journeyMatches = useMemo<JourneyMatch[]>(() => {
    if (!journey || !routeData) return [];
    const fromKey = normalizeStop(journey.from); const toKey = normalizeStop(journey.to);
    const matches: JourneyMatch[] = [];
    for (const route of routeData.routes) {
      if (!route.summary) continue;
      for (const direction of ['Inbound', 'Outbound']) {
        const ordered = route.stops.filter((stop) => stop.direction === direction).slice().sort((a, b) => a.sequence - b.sequence);
        const fromStop = ordered.find((stop) => normalizeStop(stop.name) === fromKey);
        const toStop = ordered.find((stop) => normalizeStop(stop.name) === toKey);
        if (fromStop && toStop && fromStop.sequence < toStop.sequence) matches.push({ route, direction, fromStop, toStop });
      }
    }
    return matches;
  }, [journey, routeData]);
  const numberMatches = useMemo(() => {
    const query = numberSearch.trim().toLocaleLowerCase().replace(/\s+/g, '');
    if (!query) return [];
    return (routeData?.routes ?? []).filter((route) => route.code.toLocaleLowerCase().replace(/\s+/g, '').includes(query)
      || (route.summary?.alternateNumber.toLocaleLowerCase().replace(/\s+/g, '').includes(query) ?? false));
  }, [numberSearch, routeData]);
  const frequentRoutes = useMemo(() => (routeData?.routes ?? []).filter((route) => route.summary?.frequent).slice(0, 6), [routeData]);
  const filteredRoutes = useMemo(() => {
    const query = directoryQuery.trim().toLocaleLowerCase();
    return (routeData?.routes ?? []).filter((route) => {
      const summary = route.summary;
      const matchesQuery = !query || route.code.toLocaleLowerCase().includes(query)
        || (summary?.alternateNumber.toLocaleLowerCase().includes(query) ?? false)
        || (summary?.displayName.toLocaleLowerCase().includes(query) ?? false);
      const matchesOperator = operatorFilter === 'All operators' || (operatorFilter === 'Operator not listed'
        ? !summary || summary.operator === 'Unspecified' : summary?.operator === operatorFilter);
      return matchesQuery && matchesOperator && (typeFilter === 'All route types' || summary?.routeType === typeFilter);
    });
  }, [directoryQuery, operatorFilter, typeFilter, routeData]);
  const seoLinkGroups = useMemo<BusSeoLinkGroup[]>(() => routeData ? buildBusSeoIndex(routeData).featuredLinks : [], [routeData]);
  const stopEntryCount = useMemo(() => (routeData?.routes ?? []).reduce((total, route) => total + route.stops.length, 0), [routeData]);

  function handleJourneySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setJourneyError('');
    const from = stopNames.find((stop) => normalizeStop(stop) === normalizeStop(fromInput));
    const to = stopNames.find((stop) => normalizeStop(stop) === normalizeStop(toInput));
    if (!from || !to) { setJourney(null); setJourneyError('Choose both stops from the available stop-name suggestions.'); return; }
    if (normalizeStop(from) === normalizeStop(to)) { setJourney(null); setJourneyError('Choose two different stops.'); return; }
    setJourney({ from, to });
  }
  function handleNumberSubmit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setNumberSearch(numberInput); }

  if (!routeData) return <AppShell eyebrow="Bangkok bus network" title="Find your Bangkok bus" intro="A source-based route directory, with clear boundaries around what is listed." className="bus-page-shell">
    <div className="bus-home"><div className={`bus-empty-state${routeDataError ? ' bus-empty-state--error' : ' bus-loading'}`} role={routeDataError ? 'alert' : 'status'}>
      <span className="bus-kicker">{routeDataError ? 'Directory unavailable' : 'Reading source records'}</span>
      <h2>{routeDataError ? 'Bus data did not load' : 'Loading the route directory'}</h2>
      <p>{routeDataError || 'Preparing routes, stop sequences, and operator guide rows.'}</p>
      {routeDataError && <button className="bus-secondary-button" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} data-testid="button-retry-bus-data">Try again</button>}
    </div></div>
  </AppShell>;

  return <AppShell eyebrow="Bangkok bus network" title="Find your Bangkok bus" intro="Search the routes in the supplied directory. Every result is a source-listed record—not a live service prediction." className="bus-page-shell">
    <div className="bus-home">
      <section className="bus-search-sheet" aria-label="Find a bus">
        <div className="bus-search-sheet__heading">
          <div><p className="bus-section-label">Plan from listed information</p><h2>Start with a stop or route number</h2></div>
          <p className="bus-search-explainer"><ShieldCheck size={17} aria-hidden="true" /> Route matches require both stops in the same direction, with the origin earlier in sequence.</p>
        </div>
        <div className="bus-search-tabs" aria-label="Bus search type">
          <button type="button" aria-pressed={mode === 'journey'} className={mode === 'journey' ? 'is-active' : ''} onClick={() => setMode('journey')} data-testid="tab-bus-journey-search">Search between stops</button>
          <button type="button" aria-pressed={mode === 'number'} className={mode === 'number' ? 'is-active' : ''} onClick={() => setMode('number')} data-testid="tab-bus-number-search">Look up a route</button>
        </div>
        {mode === 'journey' ? <form className="bus-search-form" onSubmit={handleJourneySubmit}>
          <label className="bus-field"><span>From</span><span className="bus-input-wrap"><MapPin size={17} aria-hidden="true" /><input type="text" list="bus-stop-name-options" value={fromInput} onChange={(event) => setFromInput(event.target.value)} placeholder="Select a source-listed stop" autoComplete="off" aria-label="Starting bus stop" data-testid="input-bus-from" /></span></label>
          <ArrowRight className="bus-search-direction" size={20} aria-hidden="true" />
          <label className="bus-field"><span>To</span><span className="bus-input-wrap"><MapPin size={17} aria-hidden="true" /><input type="text" list="bus-stop-name-options" value={toInput} onChange={(event) => setToInput(event.target.value)} placeholder="Select a source-listed stop" autoComplete="off" aria-label="Destination bus stop" data-testid="input-bus-to" /></span></label>
          <datalist id="bus-stop-name-options">{stopNames.map((name) => <option value={name} key={name} />)}</datalist>
          <button className="bus-primary-button" type="submit" data-testid="button-search-bus-journey"><Search size={17} aria-hidden="true" />Find matching routes</button>
          <p className={`bus-form-message${journeyError ? ' bus-form-message--error' : ''}`} role={journeyError ? 'alert' : undefined}>{journeyError || 'Only exact listed stop names are matched. Nearby stops are not inferred.'}</p>
        </form> : <form className="bus-number-form" onSubmit={handleNumberSubmit}>
          <label className="bus-field"><span>Route code or alternate number</span><span className="bus-input-wrap"><BusFront size={17} aria-hidden="true" /><input type="search" value={numberInput} onChange={(event) => setNumberInput(event.target.value)} placeholder="Search the source directory" aria-label="Bus number or alternate number" data-testid="input-bus-number" /></span></label>
          <button className="bus-primary-button" type="submit" data-testid="button-search-bus-number"><Search size={17} aria-hidden="true" />Find route records</button>
          <p className="bus-form-message">Search includes route codes and source-listed alternate numbers.</p>
        </form>}
      </section>

      {journey && mode === 'journey' && <section className="bus-results-section" id="journey-results" aria-live="polite">
        <div className="bus-section-heading"><div><p className="bus-section-label">Matched records</p><h2>{journey.from} <ArrowRight size={20} aria-hidden="true" /> {journey.to}</h2></div><p>{journeyMatches.length} matching route directions</p></div>
        {journeyMatches.length ? <div className="bus-match-list">{journeyMatches.map(({ route, direction, fromStop, toStop }) => <article className="bus-match-row" key={`${route.code}-${direction}`} data-testid={`result-bus-${route.code}-${direction.toLowerCase()}`}>
          <div className="bus-match-route"><span className="bus-route-number">{route.code}</span><h3>{routeLabel(route)}</h3><p>{notListed(route.summary?.operator)}</p></div>
          <span className="bus-match-direction">{direction}</span>
          <div className="bus-match-stops"><span><small>FROM · {fromStop.sequence}</small>{fromStop.name}</span><ArrowRight size={17} aria-hidden="true" /><span><small>TO · {toStop.sequence}</small>{toStop.name}</span></div>
          <div className="bus-match-meta"><span>{notListed(route.summary?.operatingHours)} · source-listed hours</span><span>Fare note: {notListed(route.summary?.fareNote)}</span><a href={busRoutePath(route.code)} data-testid={`link-bus-match-route-${route.code}-${direction.toLowerCase()}`}>Open full route record <ArrowUpRight size={14} aria-hidden="true" /></a></div>
          <details className="bus-match-details"><summary>Show every field and stop entry</summary><RouteDetails route={route} /></details>
        </article>)}</div> : <div className="bus-empty-state" data-testid="status-no-bus-journey-results"><h3>No listed route matches this order</h3><p>The uploaded records contain no route with both selected stops in the same direction and sequence. This does not confirm that no bus operates between them.</p></div>}
      </section>}
      {mode === 'number' && numberSearch.trim() && <section className="bus-results-section" aria-live="polite">
        <div className="bus-section-heading"><div><p className="bus-section-label">Route lookup</p><h2>Matches for “{numberSearch.trim()}”</h2></div><p>{numberMatches.length} directory records</p></div>
        {numberMatches.length ? <div className="bus-route-list">{numberMatches.map((route) => <RouteRow key={route.code} route={route} />)}</div> : <div className="bus-empty-state" data-testid="status-no-bus-number-results"><h3>No matching directory record</h3><p>Try a route code or alternate number as written in the source.</p></div>}
      </section>}

      <section className="bus-data-coverage" aria-label="Dataset coverage" data-testid="bus-source-coverage">
        <div className="bus-coverage-intro"><p className="bus-section-label">What this directory contains</p><h2>Know what the source does—and doesn’t—say.</h2><p>Records are reproduced from the workbook. Missing values remain explicit; no live arrivals, inferred fares, or geographic route paths are added.</p></div>
        <div className="bus-coverage-grid">
          <div><strong>{routeData.directoryCount.toLocaleString()}</strong><span>route records</span></div>
          <div><strong>{routeData.summaryCount.toLocaleString()}</strong><span>records with summaries</span></div>
          <div><strong>{routeData.routes.length - routeData.summaryCount}</strong><span>without summaries</span></div>
          <div><strong>{routeData.routes.filter((route) => route.stops.length > 0).length}</strong><span>with stop rows</span></div>
          <div><strong>{stopEntryCount.toLocaleString()}</strong><span>stop entries</span></div>
          <div><strong>{routeData.operatorGuideRows.length}</strong><span>operator guide rows</span></div>
        </div>
        <div className="bus-coverage-meta">
          <span><b>Workbook</b>{notListed(routeData.sourceWorkbook)}</span>
          <span><b>Directory source</b><a href={routeData.directorySource} target="_blank" rel="noopener noreferrer">{routeData.directorySource}<ExternalLink size={13} aria-hidden="true" /></a></span>
          <span><b>Overview source</b><a href={routeData.overviewSource} target="_blank" rel="noopener noreferrer">{routeData.overviewSource}<ExternalLink size={13} aria-hidden="true" /></a></span>
          <span><b>Directory captured</b>{notListed(routeData.directoryCapturedAt)}</span>
          <span><b>Directory count</b>{routeData.directoryCount}</span>
          <span><b>Summary count</b>{routeData.summaryCount}</span>
        </div>
      </section>

      <section className="bus-frequent-section" aria-labelledby="bus-frequent-title">
        <div className="bus-section-heading"><div><p className="bus-section-label">Flagged in the source</p><h2 id="bus-frequent-title">Frequent routes</h2></div><p>Source flag only. It does not indicate current service or arrival status.</p></div>
        <div className="bus-route-list">{frequentRoutes.map((route) => <RouteRow key={route.code} route={route} />)}</div>
      </section>

      <section className="bus-directory-section" id="bus-directory" aria-labelledby="bus-directory-title">
        <div className="bus-section-heading"><div><p className="bus-section-label">Search all source records</p><h2 id="bus-directory-title">Route directory</h2></div><p>{filteredRoutes.length.toLocaleString()} records</p></div>
        <div className="bus-directory-filters">
          <label className="bus-directory-search"><span className="sr-only">Search bus routes</span><Search size={17} aria-hidden="true" /><input type="search" value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)} placeholder="Route code, alternate number, or display name" data-testid="input-bus-directory-search" /></label>
          <label><span className="sr-only">Filter by operator</span><select value={operatorFilter} onChange={(event) => setOperatorFilter(event.target.value)} data-testid="select-bus-operator"><option>All operators</option><option>BMTA</option><option>TSB</option><option>Operator not listed</option></select></label>
          <label><span className="sr-only">Filter by route type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} data-testid="select-bus-route-type"><option>All route types</option>{[...new Set(routeData.routes.map((route) => route.summary?.routeType).filter((value): value is string => Boolean(value)))].map((type) => <option key={type}>{type}</option>)}</select></label>
        </div>
        {filteredRoutes.length ? <>
          <div className="bus-route-list">{(showAllRoutes ? filteredRoutes : filteredRoutes.slice(0, 8)).map((route) => <RouteRow key={route.code} route={route} />)}</div>
          {filteredRoutes.length > 8 && <button className="bus-secondary-button" type="button" onClick={() => setShowAllRoutes((value) => !value)} data-testid="button-toggle-bus-directory">
            {showAllRoutes ? <>Show fewer records <ArrowUpRight size={15} aria-hidden="true" /></> : <>Browse all {filteredRoutes.length.toLocaleString()} records <ArrowDown size={15} aria-hidden="true" /></>}
          </button>}
        </> : <div className="bus-empty-state"><h3>No route records match these filters</h3><p>Change your search or choose a different operator or route type.</p></div>}
      </section>

      <section className="bus-fare-section" aria-labelledby="bus-fares-title">
        <div className="bus-section-heading"><div><p className="bus-section-label">Workbook reference</p><h2 id="bus-fares-title">Operator guide, as listed</h2></div><p>All rows are shown, including blank value or notes cells as “Not listed”. Guide values are not route-specific fare quotes.</p></div>
        <div className="bus-guide-table-wrap"><table className="bus-guide-table"><thead><tr><th scope="col">Topic</th><th scope="col">Value</th><th scope="col">Notes</th></tr></thead><tbody>
          {routeData.operatorGuideRows.map((row, index) => <tr key={`${row.topic}-${index}`} data-testid={`row-operator-guide-${index}`}>
            <th scope="row">{notListed(row.topic)}</th><td>{notListed(row.value)}</td><td>{notListed(row.notes)}</td>
          </tr>)}
        </tbody></table></div>
        <p className="bus-source-note">Guide source: <a href={routeData.overviewSource} target="_blank" rel="noopener noreferrer">TransitBangkok bus overview <ExternalLink size={14} aria-hidden="true" /></a><span>Snapshot captured {notListed(routeData.directoryCapturedAt)}</span></p>
      </section>

      <section className="bus-seo-link-groups" aria-label="Explore source-derived bus pages">
        <div className="bus-section-heading"><div><p className="bus-section-label">Continue exploring</p><h2>Source-derived route pages</h2></div><p>Built from the route and stop records in this directory.</p></div>
        {seoLinkGroups.map((group) => <div className="bus-seo-link-group" key={group.title}><h3>{group.title}</h3><ul>{group.links.map((item) => <li key={item.path}><a href={item.path}>{item.label}<ArrowUpRight size={14} aria-hidden="true" /></a></li>)}</ul></div>)}
      </section>
    </div>
  </AppShell>;
}
