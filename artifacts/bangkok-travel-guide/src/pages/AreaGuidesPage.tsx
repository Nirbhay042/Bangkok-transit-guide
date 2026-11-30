import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'wouter';
import { ArrowRight, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useListBangkokAreaGuides, getListBangkokAreaGuidesQueryKey, type AreaGuide } from '@workspace/api-client-react';
import { useLanguage } from '../i18n/LanguageProvider';
import { AppShell, ErrorPanel, LoadingPanel } from '../components/AppShell';

function verificationLabel(status: string) {
  if (status === 'verified') return 'Verified';
  if (status === 'partially-verified') return 'Partially verified';
  return 'Not yet verified';
}

export default function AreaGuidesPage() {
  const [search, setSearch] = useState('');
  const { locale } = useLanguage();
  const areas = useListBangkokAreaGuides({
    query: { queryKey: getListBangkokAreaGuidesQueryKey(), staleTime: 60_000 },
  });
  const getLocalized = (area: AreaGuide) => {
    const translation = area.translations[locale];
    return translation ? { ...area, ...translation } : area;
  };
  const results = useMemo(() => (areas.data?.areas ?? []).filter((area) =>
    `${getLocalized(area).name} ${getLocalized(area).summary} ${getLocalized(area).description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  ).map(getLocalized), [areas.data?.areas, search, locale]);

  return (
    <AppShell eyebrow="Bangkok field guide" title="Choose your Bangkok" intro="A neighborhood is more than a pin. Start with the feel of an area, then see what is mapped nearby." className="area-guides-shell">
      <div className="area-guides-page" data-testid="area-guide-directory">
        <section className="area-directory-intro" aria-label="How to use the area guides">
          <div className="area-directory-intro__stamp"><MapPin size={19} /><span>13°45′N<br />100°30′E</span></div>
          <div><p className="area-kicker">A LOCAL STARTING POINT</p><h2>Find your footing<br /><em>before you go.</em></h2></div>
          <p>Read the practical notes, check the source trail, and use nearby map data as a starting point—not a promise that every venue is open or current.</p>
        </section>

        <div className="area-directory-toolbar">
          <label className="area-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Search area guides</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by area or what you’re looking for" data-testid="input-area-guide-search" />
          </label>
          <span className="area-result-count" data-testid="text-area-guide-count">{areas.data ? `${results.length} ${results.length === 1 ? 'guide' : 'guides'}` : 'Published guides'}</span>
        </div>

        {areas.isLoading ? <LoadingPanel label="Loading published area guides" /> : areas.isError ? (
          <ErrorPanel message="Published area guides could not be loaded." retry={() => void areas.refetch()} />
        ) : results.length ? (
          <section className="area-guide-grid" aria-label="Published Bangkok area guides">
            {results.map((area, index) => (
              <article className="area-guide-card" key={area.slug} data-testid={`card-area-guide-${area.slug}`} style={{ '--card-order': index } as CSSProperties}>
                <div className="area-guide-card__topline"><span className="area-guide-card__number">{String(index + 1).padStart(2, '0')}</span><span className={`area-verification is-${area.verificationStatus}`} data-testid={`status-area-guide-${area.slug}`}><ShieldCheck size={14} />{verificationLabel(area.verificationStatus)}</span></div>
                <h2><Link href={`/guide/areas/${encodeURIComponent(area.slug)}`} data-testid={`link-area-guide-${area.slug}`}>{area.name}</Link></h2>
                <p className="area-guide-card__summary" data-testid={`text-area-summary-${area.slug}`}>{area.summary}</p>
                <div className="area-guide-card__foot"><span><MapPin size={14} />Bangkok · area notes</span><Link href={`/guide/areas/${encodeURIComponent(area.slug)}`} aria-label={`Read the ${area.name} guide`}><ArrowRight size={18} /></Link></div>
              </article>
            ))}
          </section>
        ) : (
          <div className="area-empty-state" data-testid="empty-area-guides">
            <span className="area-empty-state__mark"><MapPin size={20} /></span>
            <h2>{search ? 'No matching areas' : 'Area notes are being prepared'}</h2>
            <p>{search ? 'Try a neighborhood name or a broader search.' : 'Published guides will appear here when local notes are ready.'}</p>
            {search && <button type="button" className="area-text-button" onClick={() => setSearch('')} data-testid="button-clear-area-search">Clear search</button>}
          </div>
        )}
        <aside className="area-data-note"><span className="area-data-note__rule" /><p><strong>Read the source trail.</strong> Every guide separates editorial notes from nearby map records. OpenStreetMap coverage can be incomplete and may not include a data update time.</p></aside>
      </div>
    </AppShell>
  );
}
