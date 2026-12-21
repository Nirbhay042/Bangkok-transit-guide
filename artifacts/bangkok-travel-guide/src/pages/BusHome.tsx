import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BusFront, Check, ChevronDown,
  CircleHelp, Clock3, ExternalLink, FileText, MapPin, Search, ShieldCheck,
} from 'lucide-react';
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
type Match = { route: BusRoute; direction: string; fromStop: BusStop; toStop: BusStop };
type View = 'home' | 'routes' | 'stops' | 'fares' | 'results' | 'detail';
const notListed = (value: string | number | null | undefined) =>
  value === null || value === undefined || String(value).trim() === '' ? 'Not listed' : String(value);
const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ').trim();
const routeName = (route: BusRoute) => route.summary?.displayName || `Bus line ${route.code}`;
const directionSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function RouteRecord({ route }: { route: BusRoute }) {
  const summary = route.summary;
  const summaryFields: [string, string | number][] = [
    ['Display name', summary?.displayName ?? ''], ['Alternate number', summary?.alternateNumber ?? ''],
    ['Operator', summary?.operator ?? ''], ['Fare note', summary?.fareNote ?? ''],
    ['Route type', summary?.routeType ?? ''], ['Frequent in source', summary ? (summary.frequent ? 'Yes' : 'No') : ''],
    ['Operating hours', summary?.operatingHours ?? ''], ['Inbound stop count', summary?.inboundStopCount ?? ''],
    ['Outbound stop count', summary?.outboundStopCount ?? ''], ['Total stop count', summary?.totalStopCount ?? ''],
    ['Inbound route', summary?.inboundRoute ?? ''], ['Outbound route', summary?.outboundRoute ?? ''],
  ];
  const directions = Array.from(new Set(route.stops.map((stop) => stop.direction)));
  return <div className="btg-record">
    <div className="btg-record__intro"><span className="btg-number">{route.code}</span>
      <div><p className="btg-kicker">Source route record</p><h2>{routeName(route)}</h2>
        {route.detailUrl.trim()
          ? <a href={route.detailUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-route-source-${route.code}`}>Open route source <ExternalLink size={14} /></a>
          : <p className="btg-note">Route source URL: Not listed</p>}
      </div>
    </div>
    <h3 className="btg-subhead"><FileText size={17} /> Route summary · all source fields</h3>
    <dl className="btg-facts">{summaryFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{notListed(value)}</dd></div>)}</dl>
    {directions.length ? <div className="btg-directions">
      {directions.map((direction) => {
        const stops = route.stops.filter((stop) => stop.direction === direction).slice().sort((a, b) => a.sequence - b.sequence);
        return <section className="btg-direction" key={direction} aria-label={`${direction} stops`}>
          <header><div><p className="btg-kicker">Listed sequence</p><h3>{direction}</h3></div><span>{stops.length} entries</span></header>
          <ol>{stops.map((stop, index) => <li key={`${direction}-${stop.sequence}-${index}`}>
            <span className="btg-sequence">{stop.sequence}</span><span className="btg-stop-name">{stop.name || 'Not listed'}</span>
            {stop.sourceUrl.trim()
              ? <a href={stop.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Source for stop ${stop.sequence}, ${stop.name || 'Not listed'}`} data-testid={`link-stop-source-${route.code}-${directionSlug(direction)}-${stop.sequence}`}>Source <ExternalLink size={12} /></a>
              : <span className="btg-source-missing">URL: Not listed</span>}
          </li>)}</ol>
        </section>;
      })}
    </div> : <p className="btg-note">Stop entries: Not listed for this route.</p>}
    <p className="btg-note">Stop names, direction, sequence and source links are reproduced as listed. Coordinates and route geometry are not included.</p>
  </div>;
}

function RouteCard({ route, onOpen }: { route: BusRoute; onOpen: (route: BusRoute) => void }) {
  const summary = route.summary;
  return <article className="btg-route-card" data-testid={`card-route-${route.code}`}>
    <button className="btg-route-card__open" type="button" onClick={() => onOpen(route)} data-testid={`button-open-route-${route.code}`}>
      <span className="btg-route-card__top"><b>{route.code}</b><span>{summary?.frequent ? 'Frequent · source flag' : 'Directory record'}</span></span>
      <strong>{routeName(route)}</strong>
      <span className="btg-route-card__meta">{notListed(summary?.alternateNumber)} <i /> {notListed(summary?.operator)}</span>
      <span className="btg-route-card__foot">{route.stops.length} stop entries <ArrowUpRight size={15} /></span>
    </button>
    <a className="btg-canonical-link" href={busRoutePath(route.code)} data-testid={`link-bus-route-page-${route.code}`}>Canonical route page</a>
  </article>;
}

export default function BusHome() {
  const [data, setData] = useState<BusData | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<View>('home');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [journey, setJourney] = useState<{ from: string; to: string } | null>(null);
  const [journeyError, setJourneyError] = useState('');
  const [routeQuery, setRouteQuery] = useState('');
  const [operator, setOperator] = useState('All operators');
  const [routeType, setRouteType] = useState('All route types');
  const [routePage, setRoutePage] = useState(1);
  const [stopQuery, setStopQuery] = useState('');
  const [stopPage, setStopPage] = useState(1);
  const [selectedStop, setSelectedStop] = useState('');
  const [selectedRoute, setSelectedRoute] = useState<BusRoute | null>(null);
  const pageSize = 24;

  useEffect(() => {
    let cancelled = false;
    setData(null); setError('');
    fetch(busRouteDataUrl).then((response) => {
      if (!response.ok) throw new Error('Data could not be loaded');
      return response.json() as Promise<BusData>;
    }).then((payload) => {
      if (!Array.isArray(payload.routes) || !Array.isArray(payload.operatorGuideRows)) throw new Error('Unexpected data format');
      if (!cancelled) setData(payload);
    }).catch(() => { if (!cancelled) setError('The source directory could not be loaded. Check your connection and try again.'); });
    return () => { cancelled = true; };
  }, [retry]);

  const stops = useMemo(() => {
    const groups = new Map<string, { name: string; entries: { route: BusRoute; stop: BusStop }[] }>();
    for (const route of data?.routes ?? []) for (const stop of route.stops) {
      const key = stop.name;
      const group = groups.get(key) ?? { name: stop.name, entries: [] };
      group.entries.push({ route, stop });
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [data]);
  const matches = useMemo<Match[]>(() => {
    if (!journey || !data) return [];
    const a = normalize(journey.from); const b = normalize(journey.to);
    const found: Match[] = [];
    for (const route of data.routes) {
      const directions = [...new Set(route.stops.map((stop) => stop.direction))];
      for (const direction of directions) {
        const ordered = route.stops.filter((stop) => stop.direction === direction).slice().sort((x, y) => x.sequence - y.sequence);
        for (const origin of ordered) {
          if (normalize(origin.name) !== a) continue;
          const destination = ordered.find((stop) => normalize(stop.name) === b && stop.sequence > origin.sequence);
          if (destination) { found.push({ route, direction, fromStop: origin, toStop: destination }); break; }
        }
      }
    }
    return found;
  }, [journey, data]);
  const filteredRoutes = useMemo(() => {
    const query = routeQuery.trim().toLocaleLowerCase();
    return (data?.routes ?? []).filter((route) => {
      const summary = route.summary;
      const queryMatch = !query || [route.code, summary?.alternateNumber, summary?.displayName, summary?.operator, summary?.fareNote]
        .some((field) => field?.toLocaleLowerCase().includes(query));
      const operatorMatch = operator === 'All operators' || (operator === 'Operator not listed'
        ? !summary || !summary.operator.trim() || summary.operator === 'Unspecified' : summary?.operator === operator);
      return queryMatch && operatorMatch && (routeType === 'All route types' || summary?.routeType === routeType);
    });
  }, [data, routeQuery, operator, routeType]);
  const filteredStops = useMemo(() => {
    const query = normalize(stopQuery);
    return stops.filter((group) => !query || normalize(group.name).includes(query)
      || group.entries.some(({ route, stop }) => route.code.toLowerCase().includes(query) || stop.direction.toLowerCase().includes(query)));
  }, [stops, stopQuery]);
  const seoGroups = useMemo<BusSeoLinkGroup[]>(() => data ? buildBusSeoIndex(data).featuredLinks : [], [data]);
  const stopCount = useMemo(() => (data?.routes ?? []).reduce((count, route) => count + route.stops.length, 0), [data]);
  const frequentRoutes = useMemo(() => (data?.routes ?? []).filter((route) => route.summary?.frequent).slice(0, 6), [data]);

  const go = (next: View) => { setView(next); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const openRoute = (route: BusRoute) => { setSelectedRoute(route); go('detail'); };
  const submitJourney = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setJourneyError('');
    const origin = stops.find((entry) => normalize(entry.name) === normalize(from));
    const destination = stops.find((entry) => normalize(entry.name) === normalize(to));
    if (!origin || !destination) { setJourney(null); setJourneyError('Select both stop names from the source-listed suggestions.'); return; }
    if (normalize(origin.name) === normalize(destination.name)) { setJourney(null); setJourneyError('Choose two different stops.'); return; }
    setJourney({ from: origin.name, to: destination.name }); go('results');
  };
  const visibleRoutes = filteredRoutes.slice(0, routePage * pageSize);
  const visibleStops = filteredStops.slice(0, stopPage * pageSize);

  if (!data) return <AppShell eyebrow="Bangkok bus network" title="Find your Bangkok bus" intro="A source-based route directory, with clear boundaries around what is listed." hideHeading className="bus-page-shell">
    <div className="btg-bus"><div className={`btg-state${error ? ' is-error' : ' is-loading'}`} role={error ? 'alert' : 'status'}>
      <span className="btg-kicker">{error ? 'Directory unavailable' : 'Reading source records'}</span><h2>{error ? 'Bus data did not load' : 'Loading the route directory'}</h2>
      <p>{error || 'Preparing route summaries, ordered stops and the operator guide.'}</p>
      {error && <button type="button" className="btg-button btg-button--outline" onClick={() => setRetry((value) => value + 1)} data-testid="button-retry-bus-data">Try again</button>}
    </div></div>
  </AppShell>;

  const tabs: { id: View; label: string; Icon: typeof BusFront }[] = [
    { id: 'home', label: 'Home', Icon: BusFront }, { id: 'routes', label: 'Bus Routes', Icon: Search },
    { id: 'stops', label: 'Bus Stops', Icon: MapPin }, { id: 'fares', label: 'Fares & Operators', Icon: FileText },
  ];
  const activeTab = view === 'results' ? 'home' : view === 'detail' ? 'routes' : view;
  const routeTypes = [...new Set(data.routes.map((route) => route.summary?.routeType).filter((value): value is string => Boolean(value)))].sort();
  const operators = [...new Set(data.routes.map((route) => route.summary?.operator).filter((value): value is string => Boolean(value) && value !== 'Unspecified'))].sort();

  return <AppShell eyebrow="Bangkok bus network" title="Bangkok Transit Guide" intro="A clear, source-based way to search journeys and inspect route, stop, operator and fare records." hideHeading className="bus-page-shell">
    <div className="btg-bus">
      <nav className="btg-page-nav" aria-label="Bus network views" data-testid="bus-page-navigation">
        <div className="btg-page-nav__inner">{tabs.map(({ id, label, Icon }) => <button type="button" key={id} className={activeTab === id ? 'is-active' : ''}
          aria-current={activeTab === id ? 'page' : undefined} onClick={() => go(id)} data-testid={`tab-bus-${id}`}>
          <Icon size={16} aria-hidden="true" /><span>{label}</span>
        </button>)}</div>
      </nav>

      {view === 'home' && <>
        <section className="btg-hero">
          <div className="btg-hero__copy"><p className="btg-kicker">Bangkok, by the listed network</p><h2>Find the right bus.<br /><em>Travel with context.</em></h2>
            <p>Search for a route between two stops, then inspect the sequence and the source record behind it.</p>
            <span className="btg-source-mark"><ShieldCheck size={15} /> Source-based · not live service data</span></div>
          <form className="btg-journey-form" onSubmit={submitJourney}>
            <div className="btg-form-title"><div><span className="btg-kicker">Journey search</span><h3>Where are you going?</h3></div><span className="btg-step">01 / 02</span></div>
            <label><span>From</span><div className="btg-input"><MapPin size={17} /><input list="btg-stop-options" value={from} onChange={(event) => setFrom(event.target.value)} placeholder="Choose a listed stop" autoComplete="off" data-testid="input-bus-from" /></div></label>
            <label><span>To</span><div className="btg-input"><MapPin size={17} /><input list="btg-stop-options" value={to} onChange={(event) => setTo(event.target.value)} placeholder="Choose a listed stop" autoComplete="off" data-testid="input-bus-to" /></div></label>
            <datalist id="btg-stop-options">{stops.map(({ name }) => <option key={name} value={name} />)}</datalist>
            <button className="btg-button btg-button--primary" type="submit" data-testid="button-search-bus-journey">Find matching routes <ArrowRight size={17} /></button>
            <p className={`btg-form-note${journeyError ? ' has-error' : ''}`} role={journeyError ? 'alert' : undefined}>{journeyError || 'Both stops must appear in the same direction, with origin first.'}</p>
          </form>
          <div className="btg-hero__stamp" aria-hidden="true">BKK<br /><span>TRANSIT</span></div>
        </section>
        <div className="btg-quick-nav" aria-label="Explore the bus network">
          <button type="button" onClick={() => go('routes')} data-testid="button-quick-routes"><span className="btg-quick-icon"><BusFront /></span><span><b>Search by bus number</b><small>All directory route codes</small></span><ArrowUpRight /></button>
          <button type="button" onClick={() => go('stops')} data-testid="button-quick-stops"><span className="btg-quick-icon"><MapPin /></span><span><b>Explore bus stops</b><small>Routes and stop order</small></span><ArrowUpRight /></button>
          <button type="button" onClick={() => go('fares')} data-testid="button-quick-fares"><span className="btg-quick-icon"><FileText /></span><span><b>Fares & operators</b><small>Every guide row from source</small></span><ArrowUpRight /></button>
        </div>
        <section className="btg-section">
          <header className="btg-section-head"><div><span className="btg-kicker">Source-flagged selection</span><h2>Popular routes</h2><p>Routes marked frequent in the supplied workbook. This is not a current-service claim.</p></div><button className="btg-text-button" type="button" onClick={() => go('routes')} data-testid="button-view-all-routes">Browse all routes <ArrowRight size={16} /></button></header>
          {frequentRoutes.length ? <div className="btg-route-grid">{frequentRoutes.map((route) => <RouteCard key={route.code} route={route} onOpen={openRoute} />)}</div> :
            <div className="btg-empty"><CircleHelp /><p>No routes are marked frequent in the available source records.</p></div>}
        </section>
        <section className="btg-dataset">
          <div className="btg-dataset__intro"><span className="btg-kicker">The collection at a glance</span><h2>Records, not predictions.</h2><p>Browse the complete directory and see where information is present—or absent—in the source.</p></div>
          <div className="btg-metrics">
            <div><strong>{data.directoryCount.toLocaleString()}</strong><span>route records</span></div><div><strong>{data.summaryCount.toLocaleString()}</strong><span>with summaries</span></div>
            <div><strong>{(data.routes.length - data.summaryCount).toLocaleString()}</strong><span>without summaries</span></div><div><strong>{data.routes.filter((route) => route.stops.length > 0).length.toLocaleString()}</strong><span>with stop rows</span></div>
            <div><strong>{stopCount.toLocaleString()}</strong><span>stop entries</span></div><div><strong>{data.operatorGuideRows.length}</strong><span>operator guide rows</span></div>
          </div>
          <div className="btg-source-meta">
            <span><b>Source workbook</b>{notListed(data.sourceWorkbook)}</span>
            <span><b>Directory source</b><a href={data.directorySource} target="_blank" rel="noopener noreferrer" data-testid="link-bus-directory-source">{notListed(data.directorySource)} <ExternalLink size={13} /></a></span>
            <span><b>Overview source</b><a href={data.overviewSource} target="_blank" rel="noopener noreferrer" data-testid="link-bus-overview-source">{notListed(data.overviewSource)} <ExternalLink size={13} /></a></span>
            <span><b>Captured date</b>{notListed(data.directoryCapturedAt)}</span><span><b>Directory count</b>{notListed(data.directoryCount)}</span><span><b>Summary count</b>{notListed(data.summaryCount)}</span>
          </div>
        </section>
        <section className="btg-seo-links"><header className="btg-section-head"><div><span className="btg-kicker">Keep exploring</span><h2>Source-derived pages</h2></div><p>Existing route links remain available.</p></header>
          <div className="btg-seo-grid">{seoGroups.map((group) => <div key={group.title}><h3>{group.title}</h3>{group.links.map((item) => <a key={item.path} href={item.path} data-testid={`link-bus-seo-${encodeURIComponent(item.path)}`}>{item.label}<ArrowUpRight size={14} /></a>)}</div>)}</div>
        </section>
      </>}

      {view === 'results' && <section className="btg-view">
        <button className="btg-back" type="button" onClick={() => go('home')} data-testid="button-back-bus-home"><ArrowLeft size={16} /> Back to search</button>
        <header className="btg-section-head"><div><span className="btg-kicker">Journey results · ordered matches</span><h2>{journey?.from} <ArrowRight size={22} /> {journey?.to}</h2>
          <p>Matches require both exact listed stop names in one direction, in the requested order.</p></div><strong className="btg-count">{matches.length} route {matches.length === 1 ? 'direction' : 'directions'}</strong></header>
        {matches.length ? <div className="btg-results">{matches.map(({ route, direction, fromStop, toStop }, index) => <article className="btg-result" key={`${route.code}-${direction}-${index}`} data-testid={`result-bus-${route.code}-${directionSlug(direction)}`}>
          <div className="btg-result__route"><span className="btg-number">{route.code}</span><div><h3>{routeName(route)}</h3><p>{notListed(route.summary?.operator)}</p></div></div>
          <span className="btg-direction-tag">{direction}</span>
          <div className="btg-result__stops"><span><small>FROM · {fromStop.sequence}</small>{fromStop.name}</span><ArrowRight size={17} /><span><small>TO · {toStop.sequence}</small>{toStop.name}</span></div>
          <div className="btg-result__meta"><span><Clock3 size={14} /> {notListed(route.summary?.operatingHours)}</span><span>Fare note: {notListed(route.summary?.fareNote)}</span><button type="button" onClick={() => openRoute(route)} data-testid={`button-result-details-${route.code}-${directionSlug(direction)}`}>Inspect route record <ArrowUpRight size={14} /></button></div>
        </article>)}</div> : <div className="btg-empty btg-empty--large" data-testid="status-no-bus-journey-results"><CircleHelp /><h3>No listed route matches this order</h3><p>The collected records do not show both stops in the same direction with the origin first. This does not establish whether other service exists.</p></div>}
      </section>}

      {view === 'detail' && selectedRoute && <section className="btg-view">
        <button className="btg-back" type="button" onClick={() => go('routes')} data-testid="button-back-bus-directory"><ArrowLeft size={16} /> Back to route directory</button>
        <div className="btg-detail-hero"><div><span className="btg-kicker">Route record · {selectedRoute.code}</span><h2>{routeName(selectedRoute)}</h2><p>Inspect every summary field and the source-listed stops for each direction.</p></div>
          {selectedRoute.summary?.frequent && <span className="btg-source-flag"><Check size={14} /> Frequent flag in source</span>}</div>
        <RouteRecord route={selectedRoute} />
      </section>}

      {view === 'routes' && <section className="btg-view">
        <header className="btg-section-head"><div><span className="btg-kicker">All directory records</span><h2>Bus routes</h2><p>Search route codes, alternate numbers, display names, operators and fare notes.</p></div><strong className="btg-count">{filteredRoutes.length.toLocaleString()} records</strong></header>
        <div className="btg-filters">
          <label className="btg-search"><Search size={17} /><input type="search" value={routeQuery} onChange={(event) => { setRouteQuery(event.target.value); setRoutePage(1); }} placeholder="Search any route record" data-testid="input-bus-directory-search" /></label>
          <label><span className="sr-only">Filter by operator</span><select value={operator} onChange={(event) => { setOperator(event.target.value); setRoutePage(1); }} data-testid="select-bus-operator"><option>All operators</option>{operators.map((value) => <option key={value}>{value}</option>)}<option>Operator not listed</option></select></label>
          <label><span className="sr-only">Filter by route type</span><select value={routeType} onChange={(event) => { setRouteType(event.target.value); setRoutePage(1); }} data-testid="select-bus-route-type"><option>All route types</option>{routeTypes.map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        {visibleRoutes.length ? <div className="btg-route-list">{visibleRoutes.map((route) => <RouteCard key={route.code} route={route} onOpen={openRoute} />)}</div> :
          <div className="btg-empty"><CircleHelp /><h3>No route records found</h3><p>Adjust the search or filters to see source records.</p></div>}
        {visibleRoutes.length < filteredRoutes.length && <button className="btg-button btg-button--outline btg-load-more" type="button" onClick={() => setRoutePage((page) => page + 1)} data-testid="button-load-more-routes">Show next {Math.min(pageSize, filteredRoutes.length - visibleRoutes.length)} records <ArrowDown size={16} /></button>}
      </section>}

      {view === 'stops' && <section className="btg-view">
        <header className="btg-section-head"><div><span className="btg-kicker">Stop directory</span><h2>Explore bus stops</h2><p>Each result includes route, direction, stop order and the source record link.</p></div><strong className="btg-count">{filteredStops.length.toLocaleString()} stop names</strong></header>
        <label className="btg-search btg-stop-search"><Search size={17} /><input type="search" value={stopQuery} onChange={(event) => { setStopQuery(event.target.value); setStopPage(1); }} placeholder="Search stop name or route code" data-testid="input-bus-stop-search" /></label>
        <div className="btg-stop-list">{visibleStops.map((group, index) => <article className="btg-stop-entry" key={normalize(group.name)} data-testid={`row-bus-stop-${index}`}>
          <button type="button" className="btg-stop-entry__toggle" aria-expanded={selectedStop === group.name} onClick={() => setSelectedStop((current) => current === group.name ? '' : group.name)} data-testid={`button-toggle-stop-${index}`}>
            <span className="btg-stop-pin"><MapPin size={17} /></span><span><strong>{group.name || 'Not listed'}</strong><small>{group.entries.length} listed {group.entries.length === 1 ? 'entry' : 'entries'}</small></span><ChevronDown size={17} />
          </button>
          {selectedStop === group.name && <div className="btg-stop-services">{group.entries.map(({ route, stop }, serviceIndex) => <div className="btg-stop-service" key={`${route.code}-${stop.direction}-${stop.sequence}-${serviceIndex}`}>
            <span className="btg-number">{route.code}</span><span>{routeName(route)}</span><b>{stop.direction}</b><small>Stop {notListed(stop.sequence)}</small>
            <button type="button" onClick={() => openRoute(route)} data-testid={`button-stop-route-${route.code}-${index}-${serviceIndex}`}>Route record <ArrowUpRight size={13} /></button>
            {stop.sourceUrl.trim()
              ? <a href={stop.sourceUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-stop-entry-source-${route.code}-${index}-${serviceIndex}`}>Stop source <ExternalLink size={13} /></a>
              : <span>Stop source: Not listed</span>}
          </div>)}</div>}
        </article>)}</div>
        {!visibleStops.length && <div className="btg-empty"><CircleHelp /><h3>No matching stop names</h3><p>Try a different name or route code.</p></div>}
        {visibleStops.length < filteredStops.length && <button className="btg-button btg-button--outline btg-load-more" type="button" onClick={() => setStopPage((page) => page + 1)} data-testid="button-load-more-stops">Show next {Math.min(pageSize, filteredStops.length - visibleStops.length)} stop names <ArrowDown size={16} /></button>}
      </section>}

      {view === 'fares' && <section className="btg-view">
        <header className="btg-section-head"><div><span className="btg-kicker">Workbook guide · {data.operatorGuideRows.length} rows</span><h2>Fares & operators</h2><p>Every non-empty operator-guide row is presented with topic, value and notes. Blank workbook cells read “Not listed”.</p></div></header>
        <div className="btg-fare-notice"><ShieldCheck size={19} /><p>These are source-level guide entries, not route-specific fare quotes or confirmation of current terms.</p></div>
        <div className="btg-guide-table-wrap"><table className="btg-guide-table"><thead><tr><th scope="col">Topic</th><th scope="col">Value</th><th scope="col">Notes</th></tr></thead>
          <tbody>{data.operatorGuideRows.map((row, index) => <tr key={`${row.topic}-${index}`} data-testid={`row-operator-guide-${index}`}><th scope="row">{notListed(row.topic)}</th><td>{notListed(row.value)}</td><td>{notListed(row.notes)}</td></tr>)}</tbody>
        </table></div>
        <p className="btg-guide-source">Overview source: <a href={data.overviewSource} target="_blank" rel="noopener noreferrer" data-testid="link-fare-guide-source">{notListed(data.overviewSource)} <ExternalLink size={14} /></a><span>Captured: {notListed(data.directoryCapturedAt)}</span></p>
        <div className="btg-fare-metadata"><span><b>Source workbook</b>{notListed(data.sourceWorkbook)}</span><span><b>Directory source</b><a href={data.directorySource} target="_blank" rel="noopener noreferrer" data-testid="link-fare-directory-source">{notListed(data.directorySource)} <ExternalLink size={13} /></a></span><span><b>Overview source</b><a href={data.overviewSource} target="_blank" rel="noopener noreferrer" data-testid="link-fare-overview-source">{notListed(data.overviewSource)} <ExternalLink size={13} /></a></span></div>
      </section>}
      <footer className="btg-footer">Bangkok Transit Guide <span>·</span> Source records presented as collected; verify with operators before travel.</footer>
    </div>
  </AppShell>;
}
