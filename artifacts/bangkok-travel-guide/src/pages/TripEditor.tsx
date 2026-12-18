import { useEffect, useState } from 'react';
import { useParams, Link, useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { ArrowLeft, ArrowUpRight, Check, Copy, Plus, Share2, Trash2 } from 'lucide-react';
import { useDeleteTrip, useGetTrip, useRevokeTripShare, useShareTrip, useUpdateTrip, getGetTripQueryKey, getListTripsQueryKey } from '@workspace/api-client-react';
import type { TripDay, TripStop } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { guideEntries } from '../data/guide';
import { TripDayBudgetCard, TripHotelResearch } from '../components/TripCosts';
import { useLocalCurrency } from '../lib/currencyDisplay';
import { deleteGuestTrip, getGuestTrip, updateGuestTrip, type GuestTrip } from '../lib/guestTrips';

function newDay(index: number): TripDay { return { id: `day-${Date.now()}-${index}`, title: `Day ${index + 1}`, area: 'Choose an area', stops: [] }; }
function newStop(placeId: string, title: string): TripStop { return { placeId, title, time: '10:00', note: '', transitTip: '' }; }

export default function TripEditor() {
  const params = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const isGuestTrip = params.id.startsWith('guest-');
  const id = Number(params.id);
  const { isLoaded, isSignedIn } = useAuth();
  const currency = useLocalCurrency();
  const cache = useQueryClient();
  const tripQuery = useGetTrip(id, { query: { enabled: !!isSignedIn && !isGuestTrip && Number.isFinite(id), queryKey: getGetTripQueryKey(id) }, request: { credentials: 'include' } });
  const updateTrip = useUpdateTrip({ request: { credentials: 'include' } });
  const deleteTrip = useDeleteTrip({ request: { credentials: 'include' } });
  const shareTrip = useShareTrip({ request: { credentials: 'include' } });
  const revokeTripShare = useRevokeTripShare({ request: { credentials: 'include' } });
  const [title, setTitle] = useState('');
  const [days, setDays] = useState<TripDay[]>([]);
  const [dirty, setDirty] = useState(false);
  const [shareEditable, setShareEditable] = useState(false);
  const [notice, setNotice] = useState('');
  const [guestTrip, setGuestTrip] = useState<GuestTrip | null>(() => isGuestTrip ? getGuestTrip(params.id) : null);
  const trip = isGuestTrip ? guestTrip : tripQuery.data;

  useEffect(() => {
    setGuestTrip(isGuestTrip ? getGuestTrip(params.id) : null);
  }, [isGuestTrip, params.id]);

  useEffect(() => {
    if (!trip) return;
    setTitle(trip.title);
    setDays(trip.days);
    setShareEditable(trip.shareEditable);
    setDirty(false);
  }, [trip?.id, trip?.updatedAt]);

  function save() {
    if (isGuestTrip) {
      const saved = updateGuestTrip(params.id, { title: title.trim(), days });
      if (!saved) {
        setNotice('This browser could not save your changes. Check available device storage and try again.');
        return;
      }
      setGuestTrip(saved);
      setDirty(false);
      setNotice('Your changes are saved on this device.');
      return;
    }
    updateTrip.mutate({ id, data: { title: title.trim(), days } }, {
      onSuccess: (saved) => { cache.setQueryData(getGetTripQueryKey(id), saved); cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); setDirty(false); setNotice('Your changes are saved.'); },
      onError: () => setNotice('We could not save these changes. Please try again.'),
    });
  }
  function deleteCurrentTrip() {
    if (!window.confirm('Delete this trip and its itinerary? This cannot be undone.')) return;
    if (isGuestTrip) {
      if (!deleteGuestTrip(params.id)) {
        setNotice('This browser could not delete the trip. Please try again.');
        return;
      }
      navigate('/plan-a-trip');
      return;
    }
    deleteTrip.mutate({ id }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); navigate('/plan-a-trip'); } });
  }
  function changeDay(index: number, changes: Partial<TripDay>) {
    setDays((current) => current.map((day, i) => i === index ? { ...day, ...changes } : day)); setDirty(true);
  }
  function changeStop(dayIndex: number, stopIndex: number, changes: Partial<TripStop>) {
    setDays((current) => current.map((day, i) => i === dayIndex ? { ...day, stops: day.stops.map((stop, j) => j === stopIndex ? { ...stop, ...changes } : stop) } : day)); setDirty(true);
  }
  function removeStop(dayIndex: number, stopIndex: number) {
    setDays((current) => current.map((day, i) => i === dayIndex ? { ...day, stops: day.stops.filter((_, j) => j !== stopIndex) } : day)); setDirty(true);
  }
  function share() {
    shareTrip.mutate({ id, data: { allowEdits: shareEditable } }, {
      onSuccess: (result) => { cache.setQueryData(getGetTripQueryKey(id), (old: typeof trip) => old ? { ...old, ...result } : old); cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); setShareEditable(result.shareEditable); setNotice('A new sharing link is ready. The previous link no longer works.'); },
      onError: () => setNotice('Sharing could not be updated. Please try again.'),
    });
  }
  function revokeShare() {
    if (!window.confirm('Anyone who has this link will lose access. Revoke the sharing link?')) return;
    revokeTripShare.mutate({ id }, {
      onSuccess: (result) => { cache.setQueryData(getGetTripQueryKey(id), (old: typeof trip) => old ? { ...old, ...result } : old); cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); setShareEditable(false); setNotice('The sharing link was revoked. Anyone using it can no longer view or edit this trip.'); },
      onError: () => setNotice('The sharing link could not be revoked. Please try again.'),
    });
  }
  async function copyLink() {
    if (!trip?.shareToken) return;
    await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/shared-trips/${trip.shareToken}`);
    setNotice('Trip link copied. Share it with your travel crew.');
  }

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isGuestTrip && !isSignedIn) return <AppShell eyebrow="Trip itinerary" title="Sign in to view this trip." intro="This itinerary is private to its traveler."><SignInNudge>Sign in to view and edit this private trip.</SignInNudge></AppShell>;
  if (!isGuestTrip && tripQuery.isLoading) return <AppShell eyebrow="Your itinerary" title="Loading trip…"><LoadingPanel /></AppShell>;
  if (isGuestTrip && !trip) return <AppShell eyebrow="Your itinerary" title="Trip not found."><ErrorPanel message="This guest trip is not available in this browser. It may have been removed or the browser's local data may have been cleared." /><Link className="button-secondary" href="/plan-a-trip">Back to trips</Link></AppShell>;
  if (!isGuestTrip && (tripQuery.isError || !trip)) return <AppShell eyebrow="Your itinerary" title="Trip not found."><ErrorPanel message="We could not find this trip. It may have been deleted or may not belong to this account." retry={() => tripQuery.refetch()} /><Link className="button-secondary" href="/plan-a-trip">Back to trips</Link></AppShell>;
  if (!trip) return <AppShell eyebrow="Your itinerary" title="Loading trip…"><LoadingPanel /></AppShell>;

  return <AppShell className="trip-editor-page" eyebrow="Trip editor" title="Edit your itinerary." intro={isGuestTrip ? "This guest itinerary is stored only in this browser." : "Group stops by area, set times and add notes for each day."} actions={<Link className="button-quiet" href="/plan-a-trip"><ArrowLeft size={14} /> All trips</Link>}>
    <section className="trip-editor-overview" aria-label="Itinerary overview">
      <div className="trip-editor-overview__copy">
        <span className="mini-label">WORKING ITINERARY</span>
        <strong>{title || trip.title}</strong>
        <span>Changes stay here until you save.</span>
      </div>
      <div className="trip-editor-overview__stats">
        <span><b>{days.length}</b><small>{days.length === 1 ? 'day' : 'days'}</small></span>
        <span><b>{days.reduce((count, day) => count + day.stops.length, 0)}</b><small>stops</small></span>
      </div>
      <span className={`trip-editor-save-state${dirty ? ' is-dirty' : ''}`} role="status">
        <span aria-hidden="true" />{dirty ? 'Edits to save' : 'Up to date'}
      </span>
    </section>
    <div className="editor-toolbar"><label className="trip-title-field"><span className="mini-label">ITINERARY TITLE</span><input value={title} maxLength={120} onChange={(event) => { setTitle(event.target.value); setDirty(true); }} /></label><div className="toolbar-actions"><button className="button-secondary" onClick={deleteCurrentTrip} disabled={deleteTrip.isPending}><Trash2 size={14} /> Delete</button><button className="button-primary" disabled={!dirty || (!isGuestTrip && updateTrip.isPending) || !title.trim()} onClick={save}>{!isGuestTrip && updateTrip.isPending ? 'Saving…' : <><Check size={14} /> Save plan</>}</button></div></div>
    {notice && <div className="notice-bar" role="status">{notice}</div>}
    {deleteTrip.isError && <p className="form-error">This trip could not be deleted. Please try again.</p>}
    {trip.days[0]?.plannerContext && (
      <section className="trip-saved-context" aria-label="AI planner settings">
        <span className="mini-label">AI PLAN SETTINGS</span>
        <p>
          <strong>From:</strong> <span translate="no">{trip.days[0].plannerContext.origin.name}</span>
          <span aria-hidden="true"> · </span>
          <strong>Stops:</strong> <span translate="no">{trip.days[0].plannerContext.destinations.map((place) => place.name).join(" → ")}</span>
        </p>
        <small>
          {trip.days[0].plannerContext.durationDays} days
          <span aria-hidden="true"> · </span>
          Budget target: {currency.format(trip.days[0].plannerContext.budgetThb, 'THB') ?? 'Local conversion unavailable'}
        </small>
        <small>Hotel research is not a booking. Rail fares use the site’s formulas, not official live quotes. Food and admission costs are excluded.</small>
      </section>
    )}
    {trip.days[0]?.plannerContext && (
      <TripHotelResearch
        options={trip.days[0].plannerContext.hotelOptions}
        status={trip.days[0].plannerContext.hotelResearchStatus}
        checkIn={trip.days[0].plannerContext.checkIn}
        checkOut={trip.days[0].plannerContext.checkOut}
        guestCount={trip.days[0].plannerContext.guestCount}
      />
    )}
    {!isGuestTrip && <section className="share-panel"><div className="share-icon"><Share2 size={18} /></div><div className="share-copy"><span className="mini-label">SHARE ITINERARY</span><h2>Invite people to this trip.</h2><p>Signed-in travelers with the link can view the itinerary. Replacing or revoking the link ends access through the old URL.</p>{trip.shareToken && <p className="share-access-status" role="status">Current link: <strong>{trip.shareEditable ? 'Editable' : 'Read-only'}</strong></p>}</div><label className="toggle-label"><input type="checkbox" checked={shareEditable} onChange={(event) => setShareEditable(event.target.checked)} /> Allow collaborators to edit</label><button className="button-secondary" onClick={share} disabled={shareTrip.isPending || revokeTripShare.isPending}>{shareTrip.isPending ? 'Creating…' : trip.shareToken ? 'Replace link' : 'Create link'} <ArrowUpRight size={14} /></button>{trip.shareToken && <><button className="icon-button" onClick={copyLink} aria-label="Copy sharing link"><Copy size={16} /></button><button className="text-button" onClick={revokeShare} disabled={revokeTripShare.isPending || shareTrip.isPending}>{revokeTripShare.isPending ? 'Revoking…' : 'Revoke link'}</button></>}</section>}
    <div className="days-list">
      {days.map((day, dayIndex) => <section className="day-card" key={day.id}>
        <div className="day-head"><span className="day-number">DAY {String(dayIndex + 1).padStart(2, '0')}</span><button className="text-button remove-day" onClick={() => { if (days.length < 2) return; setDays((items) => items.filter((_, index) => index !== dayIndex)); setDirty(true); }}>Remove day</button></div>
        <div className="day-fields"><label>Day title<input value={day.title} onChange={(event) => changeDay(dayIndex, { title: event.target.value })} /></label><label>Neighborhood / area<input value={day.area} onChange={(event) => changeDay(dayIndex, { area: event.target.value })} /></label></div>
        <TripDayBudgetCard budget={day.budget} />
        <div className="stops-list">{day.stops.map((stop, stopIndex) => <article className="stop-row" key={`${stop.placeId}-${stopIndex}`}>
          <div className="stop-time"><input aria-label="Stop time" value={stop.time} onChange={(event) => changeStop(dayIndex, stopIndex, { time: event.target.value })} /></div><div className="stop-form">
            <label>Place<select value={stop.placeId} onChange={(event) => { const entry = guideEntries.find((item) => item.id === event.target.value); changeStop(dayIndex, stopIndex, { placeId: event.target.value, title: entry?.name ?? event.target.value }); }}><option value={stop.placeId}>{stop.title}</option>{guideEntries.filter((entry) => entry.id !== stop.placeId).map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.category}</option>)}</select></label>
            <label>Why this stop<input value={stop.note} placeholder="What you want to remember" onChange={(event) => changeStop(dayIndex, stopIndex, { note: event.target.value })} /></label>
            <label>Getting there<input value={stop.transitTip} placeholder="Station, pier or helpful note" onChange={(event) => changeStop(dayIndex, stopIndex, { transitTip: event.target.value })} /></label>
          </div><button className="icon-button stop-remove" onClick={() => removeStop(dayIndex, stopIndex)} aria-label={`Remove ${stop.title}`}><Trash2 size={15} /></button>
        </article>)}</div>
        <div className="add-stop-row"><label>Add a guide place<select defaultValue="" onChange={(event) => { if (!event.target.value) return; const entry = guideEntries.find((place) => place.id === event.target.value); if (!entry) return; changeDay(dayIndex, { stops: [...day.stops, newStop(entry.id, entry.name)] }); event.target.value = ''; }}><option value="">Choose a place to add…</option>{guideEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.category}</option>)}</select></label><span>Keep the route easy; travel time can grow quickly at busy hours.</span></div>
      </section>)}
      <button className="add-day-button" onClick={() => { if (days.length >= 14) return; setDays((current) => [...current, newDay(current.length)]); setDirty(true); }} disabled={days.length >= 14}><Plus size={15} /> Add another day</button>
    </div>
    <div className="editor-bottom"><span>{dirty ? 'Unsaved changes' : 'All changes saved'}</span><button className="button-primary" disabled={!dirty || (!isGuestTrip && updateTrip.isPending)} onClick={save}>{!isGuestTrip && updateTrip.isPending ? 'Saving…' : 'Save itinerary'}</button></div>
  </AppShell>;
}
