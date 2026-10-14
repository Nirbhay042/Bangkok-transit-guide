import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { ArrowRight, CalendarDays, Map, Plus, Sparkles } from 'lucide-react';
import { useCreateTrip, useGenerateTripPlan, useListTrips, getListTripsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import type { TripDay } from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';

function emptyDay(index: number): TripDay {
  return { id: `day-${Date.now()}-${index}`, title: `Day ${index + 1}`, area: 'Choose a neighborhood', stops: [] };
}

export default function Trips() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const cache = useQueryClient();
  const trips = useListTrips({ query: { enabled: !!isSignedIn, queryKey: getListTripsQueryKey() }, request: { credentials: 'include' } });
  const createTrip = useCreateTrip({ request: { credentials: 'include' } });
  const generate = useGenerateTripPlan({ request: { credentials: 'include' } });
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [planDays, setPlanDays] = useState('3');
  const [style, setStyle] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [budget, setBudget] = useState<'budget' | 'midrange' | 'luxury'>('midrange');
  const [interests, setInterests] = useState('');
  const [planError, setPlanError] = useState('');

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Plan at your own pace" title="A few good days, in one place." intro="Build an itinerary from trusted guide picks and keep the details close at hand."><SignInNudge>Sign in to create and save private itineraries.</SignInNudge></AppShell>;

  function createBlank() {
    if (!title.trim()) return;
    createTrip.mutate({ data: { title: title.trim(), days: [emptyDay(0)] } }, {
      onSuccess: (trip) => { cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); navigate(`/trips/${trip.id}`); },
    });
  }

  function makePlan() {
    setPlanError('');
    generate.mutate({ data: { days: Math.max(1, Math.min(14, Number(planDays) || 3)), interests: interests.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 10), travelStyle: style, budget } }, {
      onSuccess: (plan) => {
        const days: TripDay[] = plan.days.map((day) => ({
          id: `day-${day.day}-${Date.now()}`, title: day.title, area: day.area,
          stops: day.stops.map((stop) => ({ placeId: stop.placeId, title: stop.title, time: stop.time, note: stop.reason, transitTip: stop.transitTip })),
        }));
        createTrip.mutate({ data: { title: plan.title, days: days.length ? days : [emptyDay(0)] } }, {
          onSuccess: (trip) => { cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); navigate(`/trips/${trip.id}`); },
          onError: () => setPlanError('Your suggested plan was ready, but we could not save it. Please try again.'),
        });
      },
      onError: () => setPlanError('The planner could not make a route just now. You can still start with a blank itinerary.'),
    });
  }

  return (
    <AppShell eyebrow="The days ahead" title="Make a little room for wandering." intro="Group places by neighborhood, add the useful details, then share the plan with your travel crew." actions={<button className="button-primary" onClick={() => setShowCreate((value) => !value)}><Plus size={15} /> New trip</button>}>
      {showCreate && <section className="create-trip-panel">
        <div className="form-panel-heading"><div><span className="mini-label">START WITH A SHAPE</span><h2>How do you want to plan?</h2></div><button className="text-button" onClick={() => setShowCreate(false)}>Close</button></div>
        <div className="trip-create-columns">
          <div className="create-option"><span className="option-number">01</span><h3>Start with a blank plan</h3><p>Name the trip and build your days one neighborhood at a time.</p><label>Trip name<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A long weekend in Bangkok" maxLength={120} /></label>{createTrip.isError && <p className="form-error">We could not create this trip just now. Please try again.</p>}<button className="button-secondary" disabled={!title.trim() || createTrip.isPending} onClick={createBlank}>{createTrip.isPending ? 'Creating…' : 'Create blank trip'} <ArrowRight size={14} /></button></div>
          <div className="create-option generated-option"><span className="option-number">02</span><h3>Ask for a first draft</h3><p>A day-by-day route made from the local guide. Edit every stop to make it yours.</p>
            <div className="form-row"><label>Days<select value={planDays} onChange={(event) => setPlanDays(event.target.value)}>{[1,2,3,4,5,6,7].map((number) => <option key={number}>{number}</option>)}</select></label><label>Travel pace<select value={style} onChange={(event) => setStyle(event.target.value as typeof style)}><option value="relaxed">Unhurried</option><option value="balanced">A bit of both</option><option value="packed">See it all</option></select></label></div>
            <div className="form-row"><label>Budget<select value={budget} onChange={(event) => setBudget(event.target.value as typeof budget)}><option value="budget">Thoughtful spend</option><option value="midrange">Mid-range</option><option value="luxury">A special stay</option></select></label><label>Interests<input value={interests} onChange={(event) => setInterests(event.target.value)} placeholder="temples, street food" /></label></div>
            {planError && <p className="form-error">{planError}</p>}<button className="button-primary" disabled={generate.isPending || createTrip.isPending} onClick={makePlan}><Sparkles size={15} />{generate.isPending ? 'Finding a good route…' : 'Build a first draft'}</button>
          </div>
        </div>
      </section>}
      {trips.isLoading ? <LoadingPanel label="Finding your itineraries" /> : trips.isError ? <ErrorPanel message="Your trip list did not load." retry={() => trips.refetch()} /> : (trips.data?.trips.length ?? 0) === 0 ? <div className="empty-panel trip-empty"><CalendarDays size={27} /><span className="mini-label">NO DATES SET YET</span><h2>Your Bangkok days are still open.</h2><p>Make a flexible plan, not a checklist. Start with one neighborhood and leave space for the city to surprise you.</p><button className="button-primary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create your first trip</button></div> : <div className="trip-list">
        {trips.data?.trips.map((trip, index) => <Link className="trip-list-card" key={trip.id} href={`/trips/${trip.id}`} data-testid={`card-trip-${trip.id}`}>
          <span className="trip-index">0{index + 1}</span><div className="trip-card-copy"><span className="mini-label">{trip.days.length} DAYS · {trip.days.reduce((sum, day) => sum + day.stops.length, 0)} STOPS</span><h2>{trip.title}</h2><p>{trip.days.map((day) => day.area).filter((area, i, all) => all.indexOf(area) === i).slice(0, 3).join('  /  ')}</p><small>Updated {new Date(trip.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div><Map size={20} className="trip-card-icon" /><ArrowRight size={17} className="trip-card-arrow" />
        </Link>)}
      </div>}
      <div className="planner-trust-note"><Sparkles size={17} /><span><b>Just a first draft.</b> Suggested timings and routes are a starting point. Check current hours, fares and access before setting off.</span></div>
    </AppShell>
  );
}
