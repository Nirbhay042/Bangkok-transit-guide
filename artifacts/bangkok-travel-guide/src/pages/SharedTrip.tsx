import { useMemo, useState } from 'react';
import { useParams } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { ArrowRight, MapPin, PencilLine, TrainFront } from 'lucide-react';
import { useGetSharedTrip, useUpdateSharedTrip, getGetSharedTripQueryKey } from '@workspace/api-client-react';
import type { TripDay } from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { TripDayBudgetCard, TripHotelResearch } from '../components/TripCosts';
import { useLocalCurrency } from '../lib/currencyDisplay';

export default function SharedTripPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { isLoaded, isSignedIn } = useAuth();
  const currency = useLocalCurrency();
  const shared = useGetSharedTrip(token, { query: { enabled: !!token, queryKey: getGetSharedTripQueryKey(token), refetchInterval: 30_000, refetchOnWindowFocus: true }, request: { credentials: 'include' } });
  const update = useUpdateSharedTrip({ request: { credentials: 'include' } });
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState<TripDay[]>([]);
  const [saved, setSaved] = useState(false);
  const data = shared.data;
  const editable = !!data?.trip.shareEditable && !!isSignedIn;
  const areaCount = useMemo(() => new Set(data?.trip.days.map((day) => day.area)).size, [data?.trip.days]);

  if (!isLoaded || shared.isLoading) return <AppShell eyebrow="A shared Bangkok plan" title="Opening your travel companion's map."><LoadingPanel /></AppShell>;
  if (shared.isError || !data) return <AppShell eyebrow="A shared Bangkok plan" title="This link has gone quiet."><ErrorPanel message="This shared trip could not be found. Ask the owner to send you a fresh link." retry={() => shared.refetch()} /></AppShell>;
  function startEditing() { setDays(data!.trip.days.map((day) => ({ ...day, stops: day.stops.map((stop) => ({ ...stop })) }))); setEditing(true); }
  function saveEdits() {
    update.mutate({ token, data: { days } }, {
      onSuccess: () => { shared.refetch(); setEditing(false); setSaved(true); },
      onError: () => setSaved(false),
    });
  }

  return <AppShell eyebrow={`Shared by ${data.ownerName}`} title={data.trip.title} preserveTitle intro={`${data.trip.days.length} days · ${areaCount} areas`} actions={editable && !editing ? <button className="button-primary" onClick={startEditing}><PencilLine size={15} /> Add your notes</button> : undefined}>
    {!isSignedIn && <SignInNudge>Sign in to add notes to this shared plan.</SignInNudge>}
    {saved && <div className="notice-bar" role="status">Your updates are saved for everyone with this link.</div>}
    {update.isError && <div className="error-panel" role="alert"><strong>Changes did not stick.</strong><p>We could not save the shared itinerary. Please try again.</p></div>}
    {editing && <div className="collab-banner"><PencilLine size={16} /><span>You can edit this itinerary. Changes are visible to everyone using the link.</span><button className="button-primary" onClick={saveEdits} disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save shared changes'}</button><button className="text-button" onClick={() => setEditing(false)}>Cancel</button></div>}
    {data.trip.days[0]?.plannerContext && (
      <section className="trip-saved-context" aria-label="AI planner settings">
        <span className="mini-label">AI PLAN SETTINGS</span>
        <p>
          <strong>From:</strong> <span translate="no">{data.trip.days[0].plannerContext.origin.name}</span>
          <span aria-hidden="true"> · </span>
          <strong>Stops:</strong> <span translate="no">{data.trip.days[0].plannerContext.destinations.map((place) => place.name).join(" → ")}</span>
        </p>
        <small>
          {data.trip.days[0].plannerContext.durationDays} days
          <span aria-hidden="true"> · </span>
          Budget target: {currency.format(data.trip.days[0].plannerContext.budgetThb, 'THB') ?? 'Local conversion unavailable'}
        </small>
        <small>Hotel research is not a booking. Rail fares use the site’s formulas, not official live quotes. Food and admission costs are excluded.</small>
      </section>
    )}
    {data.trip.days[0]?.plannerContext && (
      <TripHotelResearch
        options={data.trip.days[0].plannerContext.hotelOptions}
        status={data.trip.days[0].plannerContext.hotelResearchStatus}
        checkIn={data.trip.days[0].plannerContext.checkIn}
        checkOut={data.trip.days[0].plannerContext.checkOut}
        guestCount={data.trip.days[0].plannerContext.guestCount}
      />
    )}
    <div className="shared-trip-overview"><span><MapPin size={15} />{areaCount} neighborhoods</span><span><TrainFront size={15} />Transit notes included</span><span>Shared by {data.ownerName}</span></div>
    <div className="shared-days">{(editing ? days : data.trip.days).map((day, index) => <section className="shared-day" key={day.id}>
      <div className="shared-day-heading"><span className="day-number">{`Day ${String(index + 1).padStart(2, '0')}`}</span><h2 translate="no">{day.title}</h2><span className="area-chip" translate="no">{day.area}</span></div>
      <TripDayBudgetCard budget={day.budget} />
      {(day.stops.length > 0 ? day.stops : [{ placeId: '', title: 'Free time', time: 'Any time', note: 'No stops have been added to this day yet.', transitTip: '' }]).map((stop, stopIndex) => {
        const isFallbackStop = !stop.placeId && stop.title === 'Free time';
        return <article className="shared-stop" key={`${stop.placeId}-${stopIndex}`}>
          <time translate={isFallbackStop ? undefined : 'no'}>{stop.time || '—'}</time><div className="shared-stop-detail">{editing ? <><input value={stop.title} aria-label="Stop title" onChange={(event) => setDays((current) => current.map((item, dayIndex) => dayIndex === index ? { ...item, stops: item.stops.map((place, placeIndex) => placeIndex === stopIndex ? { ...place, title: event.target.value } : place) } : item))} /><textarea value={stop.note} aria-label="Stop note" placeholder="Add a note for the group" onChange={(event) => setDays((current) => current.map((item, dayIndex) => dayIndex === index ? { ...item, stops: item.stops.map((place, placeIndex) => placeIndex === stopIndex ? { ...place, note: event.target.value } : place) } : item))} /></> : <><h3 translate={isFallbackStop ? undefined : 'no'}>{stop.title}</h3>{stop.note && <p translate={isFallbackStop ? undefined : 'no'}>{stop.note}</p>}</>}{stop.transitTip && <small translate="no"><TrainFront size={12} />{stop.transitTip}</small>}</div>
        </article>;
      })}
    </section>)}</div>
    <div className="planner-trust-note"><ArrowRight size={16} /><span><b>Plans can change.</b> Confirm opening times and transit details with the provider or operator before you head out.</span></div>
  </AppShell>;
}
