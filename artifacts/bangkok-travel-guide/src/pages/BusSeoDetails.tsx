import { AppShell } from '../components/AppShell';
import './BusSeoDetails.css';

export type BusStop = {
  direction: string;
  sequence: number;
  name: string;
  sourceUrl: string;
};

export type BusSummary = {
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

export type BusRoute = {
  code: string;
  detailUrl: string;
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
  relatedRoutes?: BusRoute[];
  stopHref: (name: string) => string;
  routeHref: (code: string) => string;
};

type StopPageProps = PageHeadingProps & {
  stopName: string;
  services: StopService[];
  relatedRoutes?: BusRoute[];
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

function hasSourceValue(value: string) {
  const normalized = value.trim();
  return Boolean(normalized) && !/^(not listed|unspecified|unknown|n\/a)$/i.test(normalized);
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

function RelatedRoutes({ routes, routeHref }: { routes: BusRoute[]; routeHref: (code: string) => string }) {
  const uniqueRoutes = routes.filter((route, index) => routes.findIndex((item) => item.code === route.code) === index);
  if (!uniqueRoutes.length) return null;

  return (
    <section className="bus-seo__section" aria-labelledby="bus-seo-related-title">
      <div className="bus-seo__section-heading">
        <p className="bus-seo__label">More route records</p>
        <h2 id="bus-seo-related-title">Related bus routes</h2>
      </div>
      <ul className="bus-seo__related-list">
        {uniqueRoutes.map((route) => (
          <li key={route.code} data-testid={`record-related-route-${route.code}`}>
            <a href={routeHref(route.code)} data-testid={`link-related-route-${route.code}`}>
              <span className="bus-seo__route-code">{route.code}</span>
              <span>{routeName(route)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BusRouteSeoPage({
  route,
  relatedRoutes = [],
  stopHref,
  routeHref,
  title,
  intro,
  eyebrow = 'Bus route record',
}: RoutePageProps) {
  const groups = stopGroups(route.stops);
  const summary = route.summary;

  return (
    <AppShell
      eyebrow={eyebrow}
      title={title || routeName(route)}
      intro={intro || `Source-based stop and service details for Bangkok bus route ${route.code}.`}
      className="bus-page-shell"
    >
      <div className="bus-seo" data-testid={`record-bus-route-${route.code}`}>
        <section className="bus-seo__overview" aria-labelledby="bus-seo-overview-title">
          <div className="bus-seo__section-heading">
            <p className="bus-seo__label">Route overview</p>
            <h2 id="bus-seo-overview-title">{routeName(route)}</h2>
          </div>
          <dl className="bus-seo__facts">
            <div>
              <dt>Route number</dt>
              <dd className="bus-seo__numeric">{route.code}</dd>
            </div>
            {summary && hasSourceValue(summary.alternateNumber) && (
              <div><dt>Alternate number</dt><dd>{summary.alternateNumber}</dd></div>
            )}
            {summary && hasSourceValue(summary.routeType) && (
              <div><dt>Route type</dt><dd>{summary.routeType}</dd></div>
            )}
            {summary && hasSourceValue(summary.operator) && (
              <div><dt>Operator</dt><dd>{summary.operator}</dd></div>
            )}
            {summary && hasSourceValue(summary.fareNote) && (
              <div><dt>Source-listed fare note</dt><dd>{summary.fareNote}</dd></div>
            )}
            {summary && hasSourceValue(summary.operatingHours) && (
              <div><dt>Source-listed operating hours</dt><dd>{summary.operatingHours}</dd></div>
            )}
            {summary && (
              <div><dt>Listed stop entries</dt><dd className="bus-seo__numeric">{summary.totalStopCount}</dd></div>
            )}
          </dl>
          {summary?.frequent && (
            <p className="bus-seo__source-flag" data-testid={`status-frequent-route-${route.code}`}>
              Marked as frequent in the supplied route data.
            </p>
          )}
          <p className="bus-seo__map-note">
            The supplied stop records do not include route geometry or map coordinates, so this page does not show a map.
          </p>
          {(summary && (hasSourceValue(summary.fareNote) || hasSourceValue(summary.operatingHours))) && (
            <p className="bus-seo__note">Fare and operating-hour values are reproduced from the supplied source data; they are not independently verified for a specific trip.</p>
          )}
          <p className="bus-seo__source-link">
            <a href={route.detailUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-source-route-${route.code}`}>
              View the route record at its listed source
            </a>
          </p>
        </section>

        <section className="bus-seo__section" aria-labelledby="bus-seo-stops-title">
          <div className="bus-seo__section-heading">
            <p className="bus-seo__label">Listed sequence</p>
            <h2 id="bus-seo-stops-title">Stops on this route</h2>
          </div>
          {groups.length ? (
            <>
              {groups.length > 1 && (
                <nav className="bus-seo__direction-nav" aria-label="Jump to route direction">
                  {groups.map(({ direction }) => (
                    <a key={direction} href={`#bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} data-testid={`link-route-direction-${route.code}-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                      {direction === 'Main Route' ? 'Direction not specified' : direction}
                    </a>
                  ))}
                </nav>
              )}
              <div className="bus-seo__direction-grid">
              {groups.map(({ direction, stops }) => (
                <section className="bus-seo__direction" id={`bus-direction-${direction.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} key={direction} aria-label={`${direction} stop sequence`}>
                  <h3>{direction === 'Main Route' ? 'Direction not specified in source' : direction}</h3>
                  {stops.length > 0 && (
                    <p className="bus-seo__end-stops">
                      <span>First listed stop: <a href={stopHref(stops[0].name)} data-testid={`link-route-start-stop-${route.code}-${direction.toLowerCase()}`}>{stops[0].name}</a></span>
                      <span>Final listed stop: <a href={stopHref(stops[stops.length - 1].name)} data-testid={`link-route-end-stop-${route.code}-${direction.toLowerCase()}`}>{stops[stops.length - 1].name}</a></span>
                    </p>
                  )}
                  <ol>
                    {stops.map((stop) => (
                      <li key={`${direction}-${stop.sequence}-${stop.name}`} data-testid={`record-route-stop-${route.code}-${direction.toLowerCase().replace(/\s+/g, '-')}-${stop.sequence}`}>
                        <span className="bus-seo__sequence">{stop.sequence}</span>
                        <a href={stopHref(stop.name)} data-testid={`link-route-stop-${route.code}-${stop.sequence}`}>
                          {stop.name}
                        </a>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
              </div>
            </>
          ) : (
            <p className="bus-seo__note" data-testid={`status-no-route-stops-${route.code}`}>
              No stop entries are present in the supplied record for this route.
            </p>
          )}
        </section>

        <RelatedRoutes routes={relatedRoutes.filter((related) => related.code !== route.code)} routeHref={routeHref} />
      </div>
    </AppShell>
  );
}

export function BusStopSeoPage({
  stopName,
  services,
  relatedRoutes = [],
  stopHref,
  routeHref,
  title,
  intro,
  eyebrow = 'Bus stop record',
}: StopPageProps) {
  const linkedRoutes = services.map((service) => service.route);
  const allRelatedRoutes = [...linkedRoutes, ...relatedRoutes];

  return (
    <AppShell
      eyebrow={eyebrow}
      title={title || stopName}
      intro={intro || `Routes and adjacent listed stops associated with ${stopName}.`}
      className="bus-page-shell"
    >
      <div className="bus-seo" data-testid={`record-bus-stop-${stopName}`}>
        <section className="bus-seo__section" aria-labelledby="bus-seo-service-title">
          <div className="bus-seo__section-heading">
            <p className="bus-seo__label">Source-listed service</p>
            <h2 id="bus-seo-service-title">Routes serving this stop</h2>
          </div>
          {services.length ? (
            <ul className="bus-seo__service-list">
              {services.map((service, index) => (
                <li key={`${service.route.code}-${service.direction}-${service.sequence}-${index}`} data-testid={`record-stop-service-${service.route.code}-${service.direction.toLowerCase()}-${service.sequence}`}>
                  <div className="bus-seo__service-topline">
                    <a href={routeHref(service.route.code)} data-testid={`link-stop-route-${service.route.code}-${service.direction.toLowerCase()}-${service.sequence}`}>
                      <span className="bus-seo__route-code">{service.route.code}</span>
                      <span>{routeName(service.route)}</span>
                    </a>
                    <span className="bus-seo__direction-tag">{service.direction}</span>
                  </div>
                  <p className="bus-seo__stop-position">
                    Listed as stop <span className="bus-seo__sequence">{service.sequence}</span>
                  </p>
                  <nav className="bus-seo__adjacent" aria-label={`Adjacent stops on route ${service.route.code}, ${service.direction}`}>
                    {service.previousStop ? (
                      <span>Previous: <a href={stopHref(service.previousStop.name)} data-testid={`link-previous-stop-${service.route.code}-${service.sequence}`}>{service.previousStop.name}</a></span>
                    ) : <span className="bus-seo__edge-note">No previous stop listed</span>}
                    {service.nextStop ? (
                      <span>Next: <a href={stopHref(service.nextStop.name)} data-testid={`link-next-stop-${service.route.code}-${service.sequence}`}>{service.nextStop.name}</a></span>
                    ) : <span className="bus-seo__edge-note">No next stop listed</span>}
                  </nav>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bus-seo__note" data-testid={`status-no-stop-services-${stopName}`}>
              No route service records for this stop were included in the supplied data.
            </p>
          )}
          <p className="bus-seo__map-note">
            Stop records provide names and sequence context only; map coordinates are not included in this data.
          </p>
        </section>
        <RelatedRoutes routes={allRelatedRoutes} routeHref={routeHref} />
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
    >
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
            <p className="bus-seo__label">Matching records only</p>
            <h2 id="bus-seo-matches-title">Routes with both stops in order</h2>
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
                  <p className="bus-seo__note">Both stops appear in this direction and in the listed sequence. This record does not provide journey time or transfer information.</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bus-seo__note" data-testid="status-no-journey-matches">
              No matching route records were supplied for these stops in the same direction and sequence.
            </p>
          )}
        </section>
        <p className="bus-seo__map-note">
          Route geometry and stop coordinates are not included in the supplied data, so no map is shown.
        </p>
      </div>
    </AppShell>
  );
}
