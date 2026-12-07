import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Save, ExternalLink, MapPin, ShieldCheck, Trash2 } from 'lucide-react';
import {
  getGetBangkokAreaGuideQueryKey,
  getListAdminBangkokAreaGuidesQueryKey,
  getListBangkokAreaGuidesQueryKey,
  useListAdminBangkokAreaGuides,
  useUpsertAdminBangkokAreaGuide,
  type AdminAreaGuide,
  type AreaGuideInput,
  type AreaGuideSource,
} from '@workspace/api-client-react';
import { adminErrorMessage } from '../lib/adminErrorMessage';
import { ErrorPanel, LoadingPanel } from '../components/AppShell';
import './AdminAreaGuides.css';

type SourceDraft = { name: string; url: string; checkedAt: string };
type Draft = {
  slug: string; name: string; summary: string; description: string;
  latitude: string; longitude: string; radiusMeters: string;
  transportTips: string; featuredPlaceIds: string; sources: SourceDraft[];
  verificationStatus: AreaGuideInput['verificationStatus']; verifiedAt: string;
  translations: string; published: boolean;
};

const blankDraft = (): Draft => ({
  slug: '', name: '', summary: '', description: '', latitude: '', longitude: '',
  radiusMeters: '800', transportTips: '', featuredPlaceIds: '', sources: [],
  verificationStatus: 'unverified', verifiedAt: '', translations: '{}', published: false,
});
const dateInputValue = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const toDate = (value: string) => value ? new Date(value).toISOString() : null;
const slugify = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function fromGuide(guide: AdminAreaGuide): Draft {
  return {
    slug: guide.slug, name: guide.name, summary: guide.summary, description: guide.description,
    latitude: String(guide.latitude), longitude: String(guide.longitude), radiusMeters: String(guide.radiusMeters),
    transportTips: guide.transportTips.join('\n'), featuredPlaceIds: guide.featuredPlaceIds.join('\n'),
    sources: guide.sources.map((source) => ({ name: source.name, url: source.url ?? '', checkedAt: dateInputValue(source.checkedAt) })),
    verificationStatus: guide.verificationStatus, verifiedAt: dateInputValue(guide.verifiedAt),
    translations: JSON.stringify(guide.translations ?? {}, null, 2), published: guide.published,
  };
}

function getInput(draft: Draft): AreaGuideInput {
  return {
    name: draft.name.trim(), summary: draft.summary.trim(), description: draft.description.trim(),
    latitude: Number(draft.latitude), longitude: Number(draft.longitude), radiusMeters: Number(draft.radiusMeters),
    transportTips: draft.transportTips.split('\n').map((item) => item.trim()).filter(Boolean),
    featuredPlaceIds: draft.featuredPlaceIds.split('\n').map((item) => item.trim()).filter(Boolean),
    sources: draft.sources.filter((source) => source.name.trim()).map((source) => ({
      name: source.name.trim(), url: source.url.trim() || null, checkedAt: toDate(source.checkedAt),
    })) as AreaGuideSource[],
    verificationStatus: draft.verificationStatus, verifiedAt: toDate(draft.verifiedAt),
    translations: JSON.parse(draft.translations || '{}') as AreaGuideInput['translations'],
    published: draft.published,
  };
}

export default function AdminAreaGuides() {
  const queryClient = useQueryClient();
  const list = useListAdminBangkokAreaGuides({
    query: { queryKey: getListAdminBangkokAreaGuidesQueryKey() },
    request: { credentials: 'include' },
  });
  const save = useUpsertAdminBangkokAreaGuide({
    request: { credentials: 'include' },
    mutation: {
      onSuccess: (_saved, variables) => {
        void queryClient.invalidateQueries({ queryKey: getListAdminBangkokAreaGuidesQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getListBangkokAreaGuidesQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetBangkokAreaGuideQueryKey(variables.slug) });
      },
    },
  });
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [savedDraft, setSavedDraft] = useState<Draft>(blankDraft);
  const [formError, setFormError] = useState('');
  const guides = list.data?.areas ?? [];
  const selectedGuide = useMemo(() => guides.find((item) => item.slug === selectedSlug) ?? null, [guides, selectedSlug]);
  const isNew = selectedSlug === null;
  const isDirty = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const canDiscardDraft = () => !isDirty || window.confirm('Discard unsaved area guide changes?');
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setFormError('');
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const beginNew = () => {
    if (save.isPending) return;
    if (!canDiscardDraft()) return;
    const nextDraft = blankDraft();
    setSelectedSlug(null);
    setDraft(nextDraft);
    setSavedDraft(nextDraft);
    setFormError('');
    save.reset();
  };
  const edit = (guide: AdminAreaGuide) => {
    if (save.isPending) return;
    if (guide.slug === selectedSlug || !canDiscardDraft()) return;
    const nextDraft = fromGuide(guide);
    setSelectedSlug(guide.slug);
    setDraft(nextDraft);
    setSavedDraft(nextDraft);
    setFormError('');
    save.reset();
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const slug = isNew ? slugify(draft.slug || draft.name) : draft.slug;
    if (!slug) { setFormError('Add a name so a guide URL can be created.'); return; }
    try {
      const data = getInput(draft);
      if (Number.isNaN(data.latitude) || Number.isNaN(data.longitude) || Number.isNaN(data.radiusMeters)) {
        setFormError('Latitude, longitude and radius must be valid numbers.');
        return;
      }
      save.mutate({ slug, data }, { onSuccess: (saved) => {
        const savedSnapshot = fromGuide(saved);
        setSelectedSlug(saved.slug);
        setDraft(savedSnapshot);
        setSavedDraft(savedSnapshot);
      } });
    } catch {
      setFormError('Translations must be valid JSON. Check the braces and quotation marks, then try again.');
    }
  };
  const updateSource = (index: number, key: keyof SourceDraft, value: string) => {
    setFormError('');
    setDraft((current) => ({
      ...current, sources: current.sources.map((source, sourceIndex) => sourceIndex === index ? { ...source, [key]: value } : source),
    }));
  };

  if (list.isLoading) return <section className="admin-section" aria-label="Area guide management"><LoadingPanel label="Loading area guides" /></section>;
  if (list.isError) return <section className="admin-section" aria-label="Area guide management"><ErrorPanel message={adminErrorMessage(list.error, 'Area guides could not be loaded.')} retry={() => void list.refetch()} /></section>;

  return (
    <section className="admin-section admin-area-workspace" aria-label="Area guide management" data-testid="admin-area-guides">
      <div className="admin-section-heading"><div><span className="mini-label">NEIGHBORHOOD EDITORIAL</span><h2>Area guides</h2></div><button className="admin-action" type="button" disabled={save.isPending} onClick={beginNew} data-testid="button-new-area-guide"><Plus size={15} />New guide</button></div>
      <p className="area-admin-intro">Keep practical local notes and source details together. Draft guides stay private; only published guides appear in the public directory.</p>
      {save.isSuccess && !isDirty && <p className="admin-feedback" role="status" data-testid="status-area-save">{draft.published ? 'Area guide saved and published.' : 'Draft saved. This guide is not public.'}</p>}
      {isDirty && <p className="area-admin-unsaved" role="status">Unsaved changes. Save this guide before switching to another guide.</p>}
      <div className="area-admin-layout">
        <aside className="area-admin-list" aria-label="Existing area guides">
          <div className="area-admin-list__heading"><span>GUIDES</span><span>{guides.length}</span></div>
          {guides.length ? guides.map((guide) => <button key={guide.slug} type="button" disabled={save.isPending} className={`area-admin-row${selectedSlug === guide.slug ? ' is-selected' : ''}`} onClick={() => edit(guide)} data-testid={`button-edit-area-${guide.slug}`}>
            <span className="area-admin-row__icon"><MapPin size={16} /></span><span className="area-admin-row__copy"><strong>{guide.name}</strong><small>{guide.published ? 'Published' : 'Draft'}{guide.isBuiltIn ? ' · Built-in' : ''}</small></span><span className={`area-admin-row__status${guide.published ? ' is-published' : ''}`} aria-label={guide.published ? 'Published' : 'Draft'} />
          </button>) : <p className="area-admin-list__empty">No guides yet. Start with a new area.</p>}
          <a className="area-admin-public-link" href="/guide/areas"><ExternalLink size={14} />View public directory</a>
        </aside>
        <form className="area-admin-form" onSubmit={onSubmit} data-testid="form-area-guide">
          <fieldset className="area-admin-fieldset" disabled={save.isPending}>
          <div className="area-admin-form__header"><div><span className="area-admin-form__eyebrow">{isNew ? 'NEW ENTRY' : selectedGuide?.isBuiltIn ? 'BUILT-IN GUIDE' : 'EDITING'}</span><h3>{isNew ? 'Start a guide' : draft.name || 'Untitled area'}</h3></div><span className={`area-admin-publish-state${draft.published ? ' is-published' : ''}`}><span />{draft.published ? 'Public' : 'Draft'}</span></div>
          <div className="area-admin-fields">
            <label>Area name<input required maxLength={120} value={draft.name} onChange={(event) => { set('name', event.target.value); if (isNew) set('slug', slugify(event.target.value)); }} data-testid="input-area-name" /></label>
            <label>URL slug<input required maxLength={120} value={draft.slug} onChange={(event) => set('slug', slugify(event.target.value))} readOnly={!isNew} placeholder="area-name" data-testid="input-area-slug" /><small>{isNew ? 'Created from the area name; you can refine it.' : 'The existing guide URL is fixed.'}</small></label>
            <label className="area-admin-fields__wide">Short summary<textarea required maxLength={320} rows={2} value={draft.summary} onChange={(event) => set('summary', event.target.value)} data-testid="input-area-summary" /></label>
            <label className="area-admin-fields__wide">Area description<textarea required maxLength={6000} rows={7} value={draft.description} onChange={(event) => set('description', event.target.value)} data-testid="input-area-description" /></label>
            <label>Latitude<input required type="number" step="any" min="13.49" max="14.02" value={draft.latitude} onChange={(event) => set('latitude', event.target.value)} data-testid="input-area-latitude" /></label>
            <label>Longitude<input required type="number" step="any" min="100.32" max="100.95" value={draft.longitude} onChange={(event) => set('longitude', event.target.value)} data-testid="input-area-longitude" /></label>
            <label>Nearby search radius (m)<input required type="number" min="100" max="10000" value={draft.radiusMeters} onChange={(event) => set('radiusMeters', event.target.value)} data-testid="input-area-radius" /></label>
            <label>Verification status<select value={draft.verificationStatus} onChange={(event) => set('verificationStatus', event.target.value as Draft['verificationStatus'])} data-testid="select-area-verification"><option value="unverified">Not yet verified</option><option value="partially-verified">Partially verified</option><option value="verified">Verified</option></select></label>
            <label>Verified on<input type="date" value={draft.verifiedAt.slice(0, 10)} onChange={(event) => set('verifiedAt', event.target.value ? `${event.target.value}T12:00` : '')} data-testid="input-area-verified-at" /><small>Leave blank if no verification date is recorded.</small></label>
            <label className="area-admin-fields__wide">Transport tips <small>One practical note per line.</small><textarea rows={4} value={draft.transportTips} onChange={(event) => set('transportTips', event.target.value)} data-testid="input-area-transport-tips" /></label>
            <label className="area-admin-fields__wide">Featured place IDs <small>Optional IDs, one per line. These are references only; the public response controls place data.</small><textarea rows={3} value={draft.featuredPlaceIds} onChange={(event) => set('featuredPlaceIds', event.target.value)} data-testid="input-area-featured-places" /></label>
          </div>
          <section className="area-admin-sources" aria-labelledby="area-admin-sources-heading">
            <div className="area-admin-subheading"><div><span className="area-admin-form__eyebrow">SOURCE TRAIL</span><h4 id="area-admin-sources-heading">Editorial sources</h4></div><button type="button" className="admin-action" onClick={() => { setFormError(''); setDraft((current) => ({ ...current, sources: [...current.sources, { name: '', url: '', checkedAt: '' }] })); }} data-testid="button-add-area-source"><Plus size={14} />Add source</button></div>
            {draft.sources.length ? draft.sources.map((source, index) => <div className="area-admin-source-row" key={`source-${index}`} data-testid={`row-area-source-${index}`}>
              <label>Source name<input required value={source.name} onChange={(event) => updateSource(index, 'name', event.target.value)} data-testid={`input-area-source-name-${index}`} /></label>
              <label>Source URL<input type="url" value={source.url} onChange={(event) => updateSource(index, 'url', event.target.value)} placeholder="https://" data-testid={`input-area-source-url-${index}`} /></label>
              <label>Checked date<input type="date" value={source.checkedAt.slice(0, 10)} onChange={(event) => updateSource(index, 'checkedAt', event.target.value ? `${event.target.value}T12:00` : '')} data-testid={`input-area-source-date-${index}`} /><small>Blank means the source has no recorded check date.</small></label>
              <button type="button" className="area-admin-remove-source" aria-label={`Remove source ${source.name || index + 1}`} onClick={() => { setFormError(''); setDraft((current) => ({ ...current, sources: current.sources.filter((_, sourceIndex) => sourceIndex !== index) })); }} data-testid={`button-remove-area-source-${index}`}><Trash2 size={16} /></button>
            </div>) : <p className="area-admin-source-empty">Add a source so readers can follow where the area notes came from.</p>}
          </section>
          <label className="area-admin-translations">Translations <small>JSON keyed by locale; each value contains name, summary, description and transportTips.</small><textarea rows={6} spellCheck={false} value={draft.translations} onChange={(event) => set('translations', event.target.value)} data-testid="input-area-translations" /></label>
          <label className="area-admin-publish-toggle"><input type="checkbox" checked={draft.published} onChange={(event) => set('published', event.target.checked)} data-testid="checkbox-area-published" /><span><strong>Publish this area guide</strong><small>When off, this guide is saved as a private draft.</small></span></label>
          {(formError || save.isError) && <p className="area-admin-error" role="alert" data-testid="error-area-save">{formError || adminErrorMessage(save.error, 'The area guide could not be saved.')}</p>}
           <div className="area-admin-form__actions"><button className="admin-action area-admin-save" type="submit" disabled={save.isPending || !isDirty} data-testid="button-save-area-guide"><Save size={15} />{save.isPending ? 'Saving…' : draft.published ? 'Save and publish' : 'Save draft'}</button>{!isNew && <span><ShieldCheck size={14} /> Source and verification details are included in this save.</span>}</div>
          </fieldset>
        </form>
      </div>
    </section>
  );
}
