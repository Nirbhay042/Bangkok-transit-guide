import { ArrowLeft } from 'lucide-react';
import { useLocation, useSearch } from 'wouter';
import { AppShell } from '../components/AppShell';
import { goBackOrFallback } from '../lib/bus-navigation';
import './BusSeoDetails.css';

export type BusStop = {
  direction: string;
  sequence: number;
  name: string;
};

export type BusSummary = {
  displayName: string;
  alternateNumber: string;
  operator: string;
  fareNote: string;
  routeType: string;
  frequent: boolean | null;
  operatingHours: string;
  inboundStopCount: number;
  outboundStopCount: number;
  totalStopCount: number;
  inboundRoute: string;
  outboundRoute: string;
};

export type BusRoute = {
  code: string;
  summary: BusSummary | null;
  stops: BusStop[];
};

export type StopService = {
  route: BusRoute;
  direction: string;
  sequence: number;
  previousStop?: BusStop;
  nextStop?: BusStop;
};

export type JourneyService = {
  route: BusRoute;
  direction: string;
  fromStop: BusStop;
  toStop: BusStop;
};

type PageHeadingProps = {
  title?: string;
  intro?: string;
  eyebrow?: string;
};

type RoutePageProps = PageHeadingProps & {
  route: BusRoute;
  stopHref: (name: string) => string;
};

type StopPageProps = PageHeadingProps & {
  stopName: string;
  services: StopService[];
  stopHref: (name: string) => string;
  routeHref: (code: string) => string;
};

type JourneyPageProps = PageHeadingProps & {
  fromStop: BusStop;
  toStop: BusStop;
  matches: JourneyService[];
  stopHref: (name: string) => string;
  routeHref: (code: string) => string;
};

function routeName(route: BusRoute) {
  return route.summary?.displayName || `Bus line ${route.code}`;
}

function hasRecordValue(value: string) {
  const normalized = value.trim();
  return Boolean(normalized) && !/^(not listed|unspecified|unknown|n\/a|-+)$/i.test(normalized);
}

function normalizeStopSearch(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ').trim();
}

function stopGroups(stops: BusStop[]) {
  const directions = Array.from(new Set(stops.map((stop) => stop.direction)));
  return directions.map((direction) => ({
    direction,
    stops: stops
      .filter((stop) => stop.direction === direction)
      .slice()
      .sort((a, b) => a.sequence - b.sequence),
  }));
}

function BusSeoHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return (
    <header className="btg-section-head btg-section-head--record">
      <div>
        <span className="btg-kicker">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
    </header>
  );
}

function BusRouteSeoHero({ route, groups }: { route: BusRoute; groups: ReturnType<typeof stopGroups> }) {
  const [, navigate] = useLocation();
  const endpoints = groups
    .filter(({ stops }) => stops.length > 0)
    .map(({ direction, stops }) => ({
      direction,
      first: stops[0].name,
      last: stops[stops.length - 1].name,
    }));

  return (
    <header className="bus-route-hero" data-testid={`hero-bus-route-${route.code}`}>
      <div className="bus-route-hero__copy">
        <button className="bus-route-hero__back" type="button" onClick={() => goBackOrFallback(navigate, () => navigate('/bus/routes', { replace: true }))} data-testid={`button-back-route-${route.code}`}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button>
        <div className="bus-route-hero__title-row">
          <h1 data-testid={`text-bus-route-name-${route.code}`}>{routeName(route)}</h1>
          <span className="bus-route-hero__badge">Listed route</span>
        </div>
        <p className="bus-route-hero__summary">
          {endpoints.length ? 'Listed endpoints' : 'Stop sequence'}
          {endpoints.map(({ direction, first, last }) => (
            <span className={`bus-route-hero__endpoint${direction === 'Inbound' ? ' is-inbound' : direction === 'Outbound' ? ' is-outbound' : ''}`} key={direction}>
              {endpoints.length > 1 && <small>{direction === 'Main Route' ? 'Listed direction' : direction}</small>}
              <strong>{first}</strong>
              <span className="bus-route-hero__arrow" aria-hidden="true">→</span>
              <strong>{last}</strong>
            </span>
          ))}
          {!endpoints.length && <span className="bus-route-hero__missing">No ordered stops are listed for this route.</span>}
        </p>
        <a className="bus-route-hero__action" href="#bus-seo-stops-title" data-testid={`link-view-stops-${route.code}`}>
          View stops <span aria-hidden="true">↓</span>
        </a>
      </div>
      <div className="bus-route-hero__photo" role="img" aria-label="Bangkok city bus on a city street">
        <img src={`${import.meta.env.BASE_URL}bangkok-bus-hero.jpg`} alt="" />
      </div>
    </header>
  );
}

export function BusRouteSeoPage({
  route,
  stopHref,
  title,
  intro,
  eyebrow = 'Bus route',
}: RoutePageProps) {
  const search = useSearch();
  const groups = stopGroups(route.stops);
  const summary = route.summary;
  const highlightQueries = new URLSearchParams(search).getAll('highlight')
    .map(normalizeStopSearch).filter(Boolean);
  const isSearchMatch = (name: string) => {
    const normalizedName = normalizeStopSearch(name);
    return highlightQueries.some((query) => normalizedName.includes(query));
  };

  return (
    <AppShell
      eyebrow={eyebrow}
      title={title || routeName(route)}
      intro={intro || `Route and stop details for Bangkok bus route ${route.code}.`}
      className="bus-page-shell"
      hideHeading
    >
      <BusRouteSeoHero route={route} groups={groups} />
      <div className="bus-seo" data-testid={`record-bus-route-${route.code}`}>
        <section className="bus-seo__overview" aria-labelledby="bus-seo-overview-title">
          <div className="bus-seo__section-heading bus-seo__section-heading--route">
            <p className="bus-seo__label">Route summary</p>
            <h2 id="bus-seo-overview-title">Route details</h2>
            <p className="bus-seo__section-deck">Route information currently available.</p>
          </div>
          <dl className="bus-seo__facts">
            <div className="bus-seo__fact bus-seo__fact--route-number">
              <dt>Route number</dt>
              <dd className="bus-seo__numeric">{route.code}</dd>
            </div>
            {summary && hasRecordValue(summary.alternateNumber) && (
              <div className="bus-seo__fact bus-seo__fact--alternate"><dt>Alternate number</dt><dd>{summary.alternateNumber}</dd></div>
            )}
            {summary && hasRecordValue(summary.routeType) && (
              <div><dt>Route type</dt><dd>{summary.routeType}</dd></div>
            )}
            {summary && hasRecordValue(summary.operator) && (
              <div><dt>Operator</dt><dd>{summary.operator}</dd></div>
            )}
            {summary && hasRecordValue(summary.fareNote) && (
              <div><dt>Fare note</dt><dd>{summary.fareNote}</dd></div>
            )}
            {summary && hasRecordValue(summary.operatingHours) && (
              <div><dt>Operating hours</dt><dd>{summary.operatingHours}</dd></div>
            )}
            {summary && (
              <div><dt>Stops listed</dt><dd className="bus-seo__numeric">{route.stops.length || summary.totalStopCount}</dd></div>
            )}
            {summary && groups.length > 0
              ? groups.map(({ direction, stops }) => (
                <div key={`stop-count-${direction}`}>
                  <dt>{direction} stops</dt>
                  <dd className="bus-seo__numeric">{stops.length}</dd>
                </div>
              ))
              : summary && (
                <>
                  <div><dt>Inbound stops</dt><dd className="bus-seo__numeric">{summary.inboundStopCount}</dd></div>
                  <div><dt>Outbound stops</dt><dd className="bus-seo__numeric">{summary.outboundStopCount}</dd></div>
                </>
              )}
            {summary && hasRecordValue(summary.inboundRoute) && (
              <div><dt>Inbound route</dt><dd>{summary.inboundRoute}</dd></div>
            )}
            {summary && hasRecordValue(summary.outboundRoute) && (
              <div><dt>Outbound route</dt><dd>{summary.outboundRoute}</dd></div>
            )}
            {summary && typeof summary.frequent === 'boolean' && (
              <div><dt>Frequent route</dt><dd>{summary.frequent ? 'Yes' : 'No'}</dd></div>
            )}
          </dl>
          {(summary && (hasRecordValue(summary.fareNote) || hasRecordValue(summary.operatingHours))) && (
            <p className="bus-seo__note">Fare and operating-hour details are general guidance and may not apply to a specific trip or reflect current service.</p>
          )}
        </section>

        <section className="bus-seo__section" aria-labelledby="bus-seo-stops-title">
          <div className="bus-seo__section-heading bus-seo__section-heading--route">
            <p className="bus-seo__label">Listed sequence</p>
            <h2 id="bus-seo-stops-title">Stops on this route</h2>
            <p className="bus-seo__section-deck">Follow each direction in its recorded stop order.</p>
          </div>
          {groups.length ? (
            <>
              {groups.length > 1 && (
                <nav className="bus-seo__direction-nav" aria-label="Jump to route direction">
                  {groups.map(({ direction }) => (
                    <a className={direction === 'Inbound' ? 'is-inbound' : direction === 'Outbound' ? 'is-outbound' : ''}
                      key={direction} href={`#bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} data-testid={`link-route-direction-${route.code}-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                      {direction === 'Main Route' ? 'Direction not specified' : direction}
                    </a>
                  ))}
                </nav>
              )}
              <div className="bus-seo__direction-grid">
              {groups.map(({ direction, stops }) => (
                <section className={`bus-seo__direction${direction === 'Inbound' ? ' is-inbound' : direction === 'Outbound' ? ' is-outbound' : ''}`}
                  id={`bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} key={direction} aria-label={`${direction} stop sequence`}>
                  <div className="bus-seo__direction-heading">
                    <div>
                      <p className="bus-seo__direction-kicker">Direction</p>
                      <h3>{direction === 'Main Route' ? 'Direction not specified' : direction}</h3>
                    </div>
                    <span className="bus-seo__direction-count">{stops.length} stops</span>
                  </div>
                  {stops.length > 0 && (
                    <p className="bus-seo__end-stops">
                      <span>First listed stop: <a href={`/bus/stops?stop=${encodeURIComponent(stops[0].name)}`} data-testid={`link-route-start-stop-${route.code}-${direction.toLowerCase()}`}>{stops[0].name}</a></span>
                      <span>Final listed stop: <a href={`/bus/stops?stop=${encodeURIComponent(stops[stops.length - 1].name)}`} data-testid={`link-route-end-stop-${route.code}-${direction.toLowerCase()}`}>{stops[stops.length - 1].name}</a></span>
                    </p>
                  )}
                  <ol>
                    {stops.map((stop) => {
                      const highlighted = isSearchMatch(stop.name);
                      return (
                        <li className={highlighted ? 'is-search-highlighted' : undefined}
                          key={`${direction}-${stop.sequence}-${stop.name}`}
                          data-search-match={highlighted ? 'true' : undefined}
                          data-testid={`record-route-stop-${route.code}-${direction.toLowerCase().replace(/\s+/g, '-')}-${stop.sequence}`}>
                          <span className="bus-seo__sequence">{stop.sequence}</span>
                          <a href={`/bus/stops?stop=${encodeURIComponent(stop.name)}`} data-testid={`link-route-stop-${route.code}-${stop.sequence}`}>
                            {stop.name}
                          </a>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
              </div>
            </>
          ) : (
            <p className="bus-seo__note" data-testid={`status-no-route-stops-${route.code}`}>
              No ordered stops are listed for this route.
            </p>
          )}
        </section>

      </div>
    </AppShell>
  );
}

export function BusStopSeoPage({
  stopName,
  services,
  stopHref,
  routeHref,
  title,
  intro,
  eyebrow = 'Bus stop',
}: StopPageProps) {
  return (
    <AppShell
      eyebrow={eyebrow}
      title={title || stopName}
      intro={intro || `See the routes serving ${stopName} and its position on each route.`}
      className="bus-page-shell"
      hideHeading
    >
      <div className="bus-stop-page">
        <header className="bus-stop-hero">
          <div className="bus-stop-hero__texture" aria-hidden="true" />
          <div className="bus-stop-hero__content">
            <nav className="bus-stop-hero__breadcrumbs" aria-label="Breadcrumb">
              <a href="/">Bangkok Transit Guide</a><span aria-hidden="true">/</span><a href="/bus">Bus directory</a><span aria-hidden="true">/</span><span aria-current="page">Stop</span>
            </nav>
            <p className="bus-stop-hero__eyebrow"><span className="bus-stop-hero__pin" aria-hidden="true" />{eyebrow}</p>
            <h1 data-testid={`text-bus-stop-name-${stopName}`}>{title || stopName}</h1>
            <p className="bus-stop-hero__intro">{intro || `See the bus routes serving ${stopName}, with each route’s direction and stop order.`}</p>
            <div className="bus-stop-hero__ledger">
              <span className="bus-stop-hero__ledger-rule" aria-hidden="true" />
              <span>BUS SERVICES AT THIS STOP</span>
              <span className="bus-stop-hero__ledger-rule" aria-hidden="true" />
            </div>
          </div>
          <div className="bus-stop-hero__index" aria-hidden="true">
            <span>STOP</span><strong>{String(services.length).padStart(2, '0')}</strong><small>listed services</small>
          </div>
        </header>
        <div className="bus-seo bus-stop-record" data-testid={`record-bus-stop-${stopName}`}>
          <section className="bus-seo__section bus-stop-services" aria-labelledby="bus-seo-service-title">
            <div className="bus-stop-section-head">
              <div>
                <p className="bus-seo__label">At this stop</p>
                <h2 id="bus-seo-service-title">Routes serving this stop</h2>
                <p className="bus-stop-section-deck">Follow the recorded direction and neighboring stops to place this stop in context.</p>
              </div>
              <span className="bus-stop-count"><strong>{services.length}</strong><span>{services.length === 1 ? 'listed service' : 'listed services'}</span></span>
            </div>
            {services.length ? (
              <ul className="bus-seo__service-list bus-stop-service-list">
                {services.map((service, index) => (
                  <li className="bus-stop-service" key={`${service.route.code}-${service.direction}-${service.sequence}-${index}`} data-testid={`record-stop-service-${service.route.code}-${service.direction.toLowerCase()}-${service.sequence}`}>
                    <div className="bus-stop-service__main">
                      <div className="bus-stop-service__route">
                        <span className="bus-stop-service__ordinal">{String(index + 1).padStart(2, '0')}</span>
                        <a href={routeHref(service.route.code)} data-testid={`link-stop-route-${service.route.code}-${service.direction.toLowerCase()}-${service.sequence}`}>
                          <span className="bus-seo__route-code">{service.route.code}</span>
                          <span>{routeName(service.route)}</span>
                          <span className="bus-stop-service__open" aria-hidden="true">↗</span>
                        </a>
                      </div>
                      <span className="bus-seo__direction-tag">{service.direction}</span>
                    </div>
                    <div className="bus-stop-service__position">
                      <span className="bus-stop-service__position-mark" aria-hidden="true"><i /></span>
                      <span>Listed as stop <strong className="bus-seo__sequence">{service.sequence}</strong></span>
                    </div>
                    <nav className="bus-stop-service__adjacent" aria-label={`Adjacent stops on route ${service.route.code}, ${service.direction}`}>
                      <div className="bus-stop-adjacent">
                        <span className="bus-stop-adjacent__label">Previous stop</span>
                        {service.previousStop ? (
                          <a href={stopHref(service.previousStop.name)} data-testid={`link-previous-stop-${service.route.code}-${service.sequence}`}>{service.previousStop.name}<span aria-hidden="true">↗</span></a>
                        ) : <span className="bus-seo__edge-note">No previous stop listed</span>}
                      </div>
                      <div className="bus-stop-adjacent bus-stop-adjacent--next">
                        <span className="bus-stop-adjacent__label">Next stop</span>
                        {service.nextStop ? (
                          <a href={stopHref(service.nextStop.name)} data-testid={`link-next-stop-${service.route.code}-${service.sequence}`}>{service.nextStop.name}<span aria-hidden="true">↗</span></a>
                        ) : <span className="bus-seo__edge-note">No next stop listed</span>}
                      </div>
                    </nav>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="bus-stop-empty" data-testid={`status-no-stop-services-${stopName}`}>
                <span className="bus-stop-empty__mark" aria-hidden="true">—</span>
                <div><h3>No listed services here</h3><p>No routes are listed for this stop in the current bus directory.</p></div>
              </div>
            )}
            <p className="bus-stop-record-note">Positions and neighboring stops reflect the listed route records. This page does not show live service information.</p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

export function BusJourneySeoPage({
  fromStop,
  toStop,
  matches,
  stopHref,
  routeHref,
  title,
  intro,
  eyebrow = 'Journey detail',
}: JourneyPageProps) {
  const journeyTitle = `${fromStop.name} to ${toStop.name}`;

  return (
    <AppShell
      eyebrow={eyebrow}
      title={title || journeyTitle}
      intro={intro || `Listed route matches between ${fromStop.name} and ${toStop.name}, based on stop direction and sequence.`}
      className="bus-page-shell"
      hideHeading
    >
      <BusSeoHeading
        eyebrow={eyebrow}
        title={title || journeyTitle}
        intro={intro || `Listed route matches between ${fromStop.name} and ${toStop.name}, based on stop direction and sequence.`}
      />
      <div className="bus-seo" data-testid={`record-bus-journey-${fromStop.sequence}-${toStop.sequence}`}>
        <section className="bus-seo__journey" aria-labelledby="bus-seo-journey-title">
          <div className="bus-seo__section-heading">
            <p className="bus-seo__label">Journey endpoints</p>
            <h2 id="bus-seo-journey-title">From one listed stop to another</h2>
          </div>
          <div className="bus-seo__endpoints">
            <a href={stopHref(fromStop.name)} data-testid="link-journey-origin">
              <span>From</span><strong>{fromStop.name}</strong>
            </a>
            <span className="bus-seo__journey-divider" aria-hidden="true" />
            <a href={stopHref(toStop.name)} data-testid="link-journey-destination">
              <span>To</span><strong>{toStop.name}</strong>
            </a>
          </div>
        </section>

        <section className="bus-seo__section" aria-labelledby="bus-seo-matches-title">
          <div className="bus-seo__section-heading">
            <p className="bus-seo__label">Journey search</p>
            <h2 id="bus-seo-matches-title">Routes serving this journey</h2>
          </div>
          {matches.length ? (
            <ul className="bus-seo__match-list">
              {matches.map((match, index) => (
                <li key={`${match.route.code}-${match.direction}-${index}`} data-testid={`record-journey-match-${match.route.code}-${match.direction.toLowerCase()}`}>
                  <div className="bus-seo__match-heading">
                    <a href={routeHref(match.route.code)} data-testid={`link-journey-route-${match.route.code}-${match.direction.toLowerCase()}`}>
                      <span className="bus-seo__route-code">{match.route.code}</span>
                      <span>{routeName(match.route)}</span>
                    </a>
                    <span className="bus-seo__direction-tag">{match.direction}</span>
                  </div>
                  <ol className="bus-seo__journey-stops">
                    <li>
                      <span className="bus-seo__sequence">{match.fromStop.sequence}</span>
                      <a href={stopHref(match.fromStop.name)} data-testid={`link-match-origin-${match.route.code}-${match.direction.toLowerCase()}`}>{match.fromStop.name}</a>
                    </li>
                    <li>
                      <span className="bus-seo__sequence">{match.toStop.sequence}</span>
                      <a href={stopHref(match.toStop.name)} data-testid={`link-match-destination-${match.route.code}-${match.direction.toLowerCase()}`}>{match.toStop.name}</a>
                    </li>
                  </ol>
                  <p className="bus-seo__note">Both stops appear in this direction and in the listed order.</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bus-seo__note" data-testid="status-no-journey-matches">
              No listed route includes both stops in the same direction, with the origin first.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
