import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ArrowUpRight, Clock3, ExternalLink, MapPin, Navigation, ShieldCheck, TrainFront, Plane, CalendarDays, Lightbulb } from 'lucide-react';
import { getGetBangkokAreaGuideQueryKey, useGetBangkokAreaGuide } from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel } from '../components/AppShell';
import { useLanguage } from '../i18n/LanguageProvider';
import { getAreaGuideEditorial } from '../data/area-guide-editorial';
import { googleMapsLocationUrl } from '../lib/google-maps-url';

function dateLabel(value?: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toLocaleDateString(undefined, { dateStyle: 'medium' });
}
function verifyText(status: string) {
  return status === 'verified' ? 'Verified' : status === 'partially-verified' ? 'Partially verified' : 'Not yet verified';
}
export default function AreaGuideDetailPage({ slug }: { slug: string }) {
  const { locale } = useLanguage();
  const guide = useGetBangkokAreaGuide(slug, {
    query: { queryKey: getGetBangkokAreaGuideQueryKey(slug), enabled: Boolean(slug), staleTime: 60_000 },
  });
  const [activeCategory, setActiveCategory] = useState('All places');
  const categories = useMemo(() => ['All places', ...new Set((guide.data?.nearbyPlaces ?? []).map((place) => place.category))], [guide.data?.nearbyPlaces]);
  const localized = guide.data ? { ...guide.data, ...(guide.data.translations[locale] ?? {}) } : undefined;
  const editorial = getAreaGuideEditorial(slug);
  const featuredPlaces = useMemo(() => {
    const featuredIds = new Set(guide.data?.featuredPlaceIds ?? []);
    return (guide.data?.nearbyPlaces ?? []).filter((place) =>
      activeCategory === 'All places' || place.category === activeCategory,
    ).sort((left, right) => Number(featuredIds.has(right.id)) - Number(featuredIds.has(left.id)));
  }, [activeCategory, guide.data?.featuredPlaceIds, guide.data?.nearbyPlaces]);

  return (
    <AppShell eyebrow="Bangkok field guide" title="Area field notes" intro="Source-aware local orientation and nearby mapped places." className="area-guides-shell" hideHeading>
      <div className="area-detail-page" data-testid="area-guide-detail" style={editorial ? { '--area-accent': editorial.accent, '--area-accent-soft': editorial.accentSoft } as CSSProperties : undefined}>
        <Link className="area-back-link" href="/guide/areas" data-testid="link-back-area-directory"><ArrowLeft size={16} />All area guides</Link>
        {guide.isLoading ? <LoadingPanel label="Loading area guide and nearby map data" /> : guide.isError || !localized ? (
          <ErrorPanel message="This area guide is unavailable. It may have been unpublished or the request may have failed." retry={() => void guide.refetch()} />
        ) : (
          <>
            <header className="area-detail-header">
              <div>
                <div className="area-detail-meta"><span className={`area-verification is-${localized.verificationStatus}`} data-testid="status-area-verification"><ShieldCheck size={14} />{verifyText(localized.verificationStatus)}</span><span className="area-coordinate" data-testid="text-area-coordinates">{localized.latitude.toFixed(4)}°N · {localized.longitude.toFixed(4)}°E</span></div>
                {editorial && <p className="area-detail-header__label">{editorial.shortLabel}</p>}
                <h2>{localized.name}</h2>
                <p className="area-detail-lede" data-testid="text-area-guide-summary">{localized.summary}</p>
              </div>
              <a className="area-map-link" href={googleMapsLocationUrl({ name: localized.name, address: 'Bangkok, Thailand', position: [localized.latitude, localized.longitude] })} target="_blank" rel="noopener noreferrer" data-testid="link-area-google-maps"><MapPin size={16} />Open in Google Maps <ArrowUpRight size={15} /></a>
            </header>
            {editorial && <section className="area-editorial-hero" aria-label={`${localized.name} local field notes`}>
              <figure className="area-editorial-photo">
                <img src={editorial.image.src} alt={editorial.image.alt} data-testid="img-area-guide-photo" />
              </figure>
              <div className="area-editorial-hero__note">
                <span className="area-editorial-index">FIELD NOTE / {slug.toUpperCase()}</span>
                <p>Start with the station, then make the last stretch on its own terms.</p>
                <div><MapPin size={15} /><span>{localized.latitude.toFixed(4)}°N · {localized.longitude.toFixed(4)}°E</span></div>
              </div>
            </section>}
            {editorial && <div className="area-editorial-grid">
              <section className="area-editorial-panel area-editorial-panel--stations" aria-labelledby="area-stations-heading">
                <div className="area-editorial-panel__heading"><span className="area-editorial-icon"><TrainFront size={17} /></span><div><p className="area-kicker">RAIL FIRST</p><h3 id="area-stations-heading">Nearby stations</h3></div></div>
                <ul className="area-editorial-list">{editorial.stationNotes.map((station) => <li key={station.name}><strong>{station.name}</strong><span className="area-editorial-line">{station.line}</span><p>{station.note}</p></li>)}</ul>
              </section>
              <section className="area-editorial-panel area-editorial-panel--airports" aria-labelledby="area-airports-heading">
                <div className="area-editorial-panel__heading"><span className="area-editorial-icon"><Plane size={17} /></span><div><p className="area-kicker">FROM THE AIRPORT</p><h3 id="area-airports-heading">Arrival routes</h3></div></div>
                <ul className="area-editorial-list">{editorial.airportNotes.map((airport) => <li key={airport.airport}><strong>{airport.airport}</strong><p>{airport.connection}</p></li>)}</ul>
              </section>
              <section className="area-editorial-panel area-editorial-panel--places" aria-labelledby="area-places-heading">
                <div className="area-editorial-panel__heading"><span className="area-editorial-icon"><MapPin size={17} /></span><div><p className="area-kicker">WORTH A LOOK</p><h3 id="area-places-heading">Places to visit</h3></div></div>
                <ul className="area-editorial-place-list">{editorial.places.map((place) => <li key={place.name}><div><strong>{place.name}</strong>{place.link && <a href={place.link} target="_blank" rel="noopener noreferrer" aria-label={`Visit the official site for ${place.name}`}><ArrowUpRight size={14} /></a>}</div><p>{place.note}</p></li>)}</ul>
              </section>
              <section className="area-editorial-panel area-editorial-panel--moment" aria-labelledby="area-moment-heading">
                <div className="area-editorial-panel__heading"><span className="area-editorial-icon"><CalendarDays size={17} /></span><div><p className="area-kicker">TIMING & LOCAL RHYTHM</p><h3 id="area-moment-heading">{editorial.localMoment.title}</h3></div></div>
                <p className="area-editorial-moment-note">{editorial.localMoment.note}</p>
              </section>
              <section className="area-editorial-panel area-editorial-panel--practical" aria-labelledby="area-practical-heading">
                <div className="area-editorial-panel__heading"><span className="area-editorial-icon"><Lightbulb size={17} /></span><div><p className="area-kicker">BEFORE YOU SET OUT</p><h3 id="area-practical-heading">Practical details</h3></div></div>
                <ul className="area-editorial-tips">{editorial.practicalNotes.map((tip) => <li key={tip}>{tip}</li>)}</ul>
              </section>
            </div>}
            <div className="area-detail-columns">
              <div className="area-detail-main">
                <section className="area-detail-section" aria-labelledby="area-about-heading">
                  <p className="area-kicker">THE NEIGHBORHOOD</p><h3 id="area-about-heading">Get oriented</h3>
                  <div className="area-description" data-testid="text-area-guide-description">{localized.description.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
                </section>
                {localized.transportTips.length > 0 && <section className="area-detail-section area-transit-card" aria-labelledby="area-transport-heading">
                  <div className="area-transit-card__icon"><Navigation size={18} /></div><div><p className="area-kicker">GETTING AROUND</p><h3 id="area-transport-heading">Transport notes</h3><ul>{localized.transportTips.map((tip, index) => <li key={`${index}-${tip}`}>{tip}</li>)}</ul></div>
                </section>}
                <section className="area-detail-section" aria-labelledby="nearby-heading">
                  <div className="nearby-heading"><div><p className="area-kicker">OPENSTREETMAP DATA</p><h3 id="nearby-heading">Nearby places</h3></div><span className="nearby-count" data-testid="text-nearby-place-count">{localized.nearbyPlaces.length} mapped</span></div>
                  {localized.nearbyNotice && <p className="nearby-notice" data-testid="notice-nearby-data">{localized.nearbyNotice}</p>}
                  {!localized.nearbyPlaces.length ? <div className="nearby-empty" data-testid="empty-nearby-places"><MapPin size={18} /><p>No nearby places were returned for this area. That does not mean there are no places to visit.</p></div> : <>
                    <div className="nearby-filters" role="group" aria-label="Filter nearby place categories">{categories.map((category) => <button type="button" key={category} className={activeCategory === category ? 'is-active' : ''} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)} data-testid={`filter-nearby-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{category}</button>)}</div>
                    <ul className="nearby-place-list">{featuredPlaces.map((place) => {
                      const isFeatured = localized.featuredPlaceIds.includes(place.id);
                      return <li className={`nearby-place${isFeatured ? ' is-featured' : ''}`} key={place.id} data-testid={`place-nearby-${place.id}`}>
                      <span className="nearby-place__pin"><MapPin size={15} /></span><div className="nearby-place__copy"><div><h4 data-testid={`text-nearby-name-${place.id}`}>{place.name}</h4><span>{place.category}</span>{isFeatured && <span data-testid={`badge-featured-place-${place.id}`}>Featured</span>}</div>{place.description && <p>{place.description}</p>}{place.address && <small>{place.address}</small>}<span className="nearby-place__source">Source: {place.source}</span></div><a href={googleMapsLocationUrl({ name: place.name, address: place.address ?? `${place.category}, Bangkok, Thailand`, position: [place.latitude, place.longitude] })} target="_blank" rel="noopener noreferrer" aria-label={`Open ${place.name} in Google Maps`} data-testid={`link-nearby-google-maps-${place.id}`}><ExternalLink size={15} /></a>
                      </li>;
                    })}</ul>
                  </>}
                  <p className="osm-attribution" data-testid="text-osm-attribution">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>. Records may be partial or out of date.</p>
                  <p className="nearby-timestamp" data-testid="text-nearby-updated"><Clock3 size={13} />{dateLabel(localized.nearbyFetchedAt) ? `Nearby data retrieved ${dateLabel(localized.nearbyFetchedAt)}. OpenStreetMap does not provide a source update timestamp here.` : 'No retrieval time is available, and OpenStreetMap does not provide a source update timestamp here.'}</p>
                </section>
              </div>
              <aside className="area-detail-aside">
                <div className="area-aside-card"><span className="area-aside-card__index">01 / SOURCES</span><h3>Check the trail</h3>
                  {localized.sources.length ? <ul className="area-source-list">{localized.sources.map((source, index) => <li key={`${source.name}-${index}`} data-testid={`source-area-${index}`}><span>{source.name}</span>{source.checkedAt ? <small>Checked {dateLabel(source.checkedAt)}</small> : <small>Source does not provide a checked date.</small>}{source.url && <a href={source.url} target="_blank" rel="noopener noreferrer">Visit source <ArrowUpRight size={13} /></a>}</li>)}</ul> : <p>No editorial sources are listed for this guide yet.</p>}
                  {editorial && <div className="area-reference-trail"><p>LOCAL REFERENCE LINKS</p><ul>{editorial.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}<ArrowUpRight size={13} /></a></li>)}</ul></div>}
                </div>
                <div className="area-aside-card area-aside-card--tint"><span className="area-aside-card__index">02 / LAST REVIEW</span><h3>Guide status</h3><p>{localized.verifiedAt ? `Verification recorded ${dateLabel(localized.verifiedAt)}.` : 'No verification date has been recorded.'}</p><p>Guide updated {dateLabel(localized.updatedAt) ?? 'date unavailable'}.</p></div>
              </aside>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
