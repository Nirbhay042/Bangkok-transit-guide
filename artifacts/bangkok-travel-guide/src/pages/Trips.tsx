import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ArrowRight, CalendarDays, Check, Map, Plus, Sparkles, X } from 'lucide-react';
import { useCreateTrip, useGenerateTripPlan, listTrips, getListTripsQueryKey } from '@workspace/api-client-react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { TripDay } from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { Form } from '../components/ui/form';
import { categories as guideCategories } from '../data/guide';

const plannerSchema = z.object({
  tripTitle: z.string().trim().max(120, 'Trip names can be up to 120 characters.'),
  planDays: z.number().int().min(1).max(14),
  style: z.enum(['relaxed', 'balanced', 'packed']),
  budget: z.enum(['budget', 'midrange', 'luxury']),
  interests: z.string().max(600).superRefine((value, context) => {
    const interests = value.split(',').map((item) => item.trim()).filter(Boolean);
    if (interests.length > 10) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Choose up to 10 interests.' });
    }
    if (interests.some((item) => item.length > 60)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Each interest must be 60 characters or fewer.' });
    }
  }),
});

type PlannerValues = z.infer<typeof plannerSchema>;

const suggestedInterests = [
  'Temples & history',
  'Street food',
  'Markets',
  'Riverside',
  'Shopping',
  'Parks',
  'Neighborhood walks',
];

function emptyDay(index: number): TripDay {
  return { id: `day-${Date.now()}-${index}`, title: `Day ${index + 1}`, area: 'Choose a neighborhood', stops: [] };
}

export default function Trips() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const cache = useQueryClient();
  const trips = useInfiniteQuery({
    queryKey: getListTripsQueryKey(),
    enabled: !!isSignedIn,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => listTrips({ limit: 12, cursor: pageParam }, { credentials: 'include', signal }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const savedTrips = trips.data?.pages.flatMap((page) => page.trips) ?? [];
  const createTrip = useCreateTrip({ request: { credentials: 'include' } });
  const generate = useGenerateTripPlan({ request: { credentials: 'include' } });
  const plannerForm = useForm<PlannerValues>({
    resolver: zodResolver(plannerSchema),
    mode: 'onChange',
    defaultValues: { tripTitle: '', planDays: 3, style: 'balanced', budget: 'midrange', interests: '' },
  });
  const [showCreate, setShowCreate] = useState(false);
  const [planError, setPlanError] = useState('');
  const interestValue = plannerForm.watch('interests');
  const selectedInterests = new Set(interestValue.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean));
  const tripCount = savedTrips.length;

  useEffect(() => {
    if (trips.isSuccess && tripCount === 0) setShowCreate(true);
  }, [trips.isSuccess, tripCount]);

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Plan a trip" title="Create a Bangkok itinerary." intro="Sign in to build and save a trip from places in the guide."><SignInNudge>Sign in to create and save private itineraries.</SignInNudge></AppShell>;

  function createBlank(values: PlannerValues) {
    if (!values.tripTitle.trim()) {
      plannerForm.setError('tripTitle', { type: 'required', message: 'Add a trip name to start a blank itinerary.' });
      return;
    }
    setPlanError('');
    createTrip.reset();
    createTrip.mutate({ data: { title: values.tripTitle.trim(), days: [emptyDay(0)] } }, {
      onSuccess: (trip) => { cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); navigate(`/trips/${trip.id}`); },
    });
  }

  function makePlan(values: PlannerValues) {
    setPlanError('');
    generate.reset();
    createTrip.reset();
    const interests = values.interests.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 10);
    generate.mutate({ data: { days: values.planDays, interests, travelStyle: values.style, budget: values.budget } }, {
      onSuccess: (plan) => {
        const days: TripDay[] = plan.days.map((day) => ({
          id: `day-${day.day}-${Date.now()}`, title: day.title, area: day.area,
          stops: day.stops.map((stop) => ({ placeId: stop.placeId, title: stop.title, time: stop.time, note: stop.reason, transitTip: stop.transitTip })),
        }));
        createTrip.mutate({ data: { title: values.tripTitle.trim() || plan.title.trim() || 'Bangkok trip', days: days.length ? days : [emptyDay(0)] } }, {
          onSuccess: (trip) => { cache.invalidateQueries({ queryKey: getListTripsQueryKey() }); navigate(`/trips/${trip.id}`); },
          onError: () => setPlanError('Your suggested plan was ready, but we could not save it. Please try again.'),
        });
      },
      onError: () => setPlanError('The planner could not make a route just now. You can still start with a blank itinerary.'),
    });
  }

  function toggleInterest(interest: string) {
    const current = plannerForm.getValues('interests').split(',').map((item) => item.trim()).filter(Boolean);
    const isSelected = current.some((item) => item.toLowerCase() === interest.toLowerCase());
    const next = isSelected
      ? current.filter((item) => item.toLowerCase() !== interest.toLowerCase())
      : [...current, interest];
    plannerForm.setValue('interests', next.join(', '), { shouldDirty: true, shouldValidate: true });
  }

  return (
    <AppShell
      eyebrow=""
      title="Plan your Bangkok trip."
      intro="Choose the number of days, your pace, budget and interests. Generate an editable itinerary from guide places, then save or share it."
      actions={<button className="button-primary" type="button" onClick={() => setShowCreate((value) => !value)} aria-expanded={showCreate} aria-controls="trip-create-panel" data-testid="button-toggle-trip-planner">{showCreate ? <><X size={15} /> Close planner</> : <><Plus size={15} /> New trip</>}</button>}
    >
      <section className="trip-usecase" aria-label="How trip planning works">
        <article className="trip-usecase-step"><span>01 · CHOOSE</span><h2>Choose trip details</h2><p>Select the length of your trip, your budget, pace and interests.</p></article>
        <article className="trip-usecase-step"><span>02 · BUILD</span><h2>Generate an itinerary</h2><p>Guide places are grouped into days and neighborhoods, with suggested times and transit notes.</p></article>
        <article className="trip-usecase-step"><span>03 · EDIT AND SHARE</span><h2>Edit, save and share</h2><p>Change stops and add notes, then keep the itinerary private or share a link.</p></article>
      </section>

      {showCreate && <section className="create-trip-panel" id="trip-create-panel" aria-labelledby="trip-create-title">
        <div className="form-panel-heading"><div><span className="mini-label">CREATE A TRIP</span><h2 id="trip-create-title">How do you want to plan?</h2><p>Both options create a private itinerary that you can edit later.</p></div><button className="text-button" type="button" onClick={() => setShowCreate(false)} data-testid="button-close-trip-planner">Close</button></div>
        <Form {...plannerForm}>
          <form className="trip-planner-form" onSubmit={plannerForm.handleSubmit(makePlan)}>
          <div className="planner-shared-field">
            <label htmlFor="planner-trip-title">Trip name <span>Optional for a generated plan</span></label>
            <input id="planner-trip-title" placeholder="A long weekend in Bangkok" maxLength={120} {...plannerForm.register('tripTitle')} data-testid="input-trip-title" />
            {plannerForm.formState.errors.tripTitle && <p className="trip-field-error" role="alert">{plannerForm.formState.errors.tripTitle.message}</p>}
          </div>
          <div className="trip-create-columns">
            <div className="create-option">
              <span className="option-number">01 · BUILD IT YOURSELF</span>
              <h3>Build a blank itinerary</h3>
              <p>Add days, choose neighborhoods and add guide places one stop at a time.</p>
              {createTrip.isError && <p className="form-error" role="alert">We could not create this trip just now. Please try again.</p>}
              <button className="button-secondary" type="button" disabled={createTrip.isPending || generate.isPending} onClick={plannerForm.handleSubmit(createBlank)} data-testid="button-create-blank-trip">
                {createTrip.isPending && !generate.isPending ? 'Creating…' : 'Create blank trip'} <ArrowRight size={14} />
              </button>
            </div>
            <div className="create-option generated-option">
              <span className="option-number">02 · GENERATE AN ITINERARY</span>
              <h3>Build a day-by-day plan</h3>
              <p>Choose your trip length, pace, budget and interests. Edit the suggested stops before saving.</p>
              <div className="form-row">
                <label>Days
                  <select {...plannerForm.register('planDays', { valueAsNumber: true })} data-testid="select-trip-days">
                    {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{number} {number === 1 ? 'day' : 'days'}</option>)}
                  </select>
                </label>
                <label>Travel pace
                  <select {...plannerForm.register('style')} data-testid="select-trip-pace">
                    <option value="relaxed">Unhurried</option><option value="balanced">A bit of both</option><option value="packed">See more each day</option>
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label>Budget guide
                  <select {...plannerForm.register('budget')} data-testid="select-trip-budget">
                    <option value="budget">Budget-conscious</option><option value="midrange">Mid-range</option><option value="luxury">Comfort-first</option>
                  </select>
                </label>
                <div className="trip-interest-field">
                  <label htmlFor="input-trip-interests">Interests</label>
                  <input id="input-trip-interests" placeholder="temples, street food, markets" maxLength={600} {...plannerForm.register('interests')} data-testid="input-trip-interests" />
                  <div className="trip-interest-picker" role="group" aria-label="Interest options">
                    <div>{suggestedInterests.map((interest) => {
                      const selected = selectedInterests.has(interest.toLowerCase());
                      return <button key={interest} className={`trip-interest-chip${selected ? ' is-selected' : ''}`} type="button" aria-pressed={selected} onClick={() => toggleInterest(interest)} data-testid={`button-interest-${interest.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{interest}</button>;
                    })}</div>
                  </div>
                </div>
              </div>
              {plannerForm.formState.errors.interests && <p className="trip-field-error" role="alert">{plannerForm.formState.errors.interests.message}</p>}
              {planError && <p className="form-error" role="alert">{planError}</p>}
              <button className="button-primary" type="submit" disabled={generate.isPending || createTrip.isPending} data-testid="button-build-trip-draft">
                <Sparkles size={15} />{generate.isPending ? 'Finding a good route…' : createTrip.isPending ? 'Saving your itinerary…' : 'Build my itinerary'}
              </button>
              <p className="trip-plan-source">Drafts can include {guideCategories.join(', ')}. Suggested hours and transit details are not live updates.</p>
            </div>
          </div>
          </form>
        </Form>
      </section>}

      {trips.isLoading ? <LoadingPanel label="Finding your itineraries" /> : trips.isError && !trips.data ? <ErrorPanel message="Your trip list did not load." retry={() => trips.refetch()} /> : tripCount === 0 ? (
        !showCreate && <div className="empty-panel trip-empty"><CalendarDays size={27} /><span className="mini-label">NO SAVED TRIPS YET</span><h2>Your Bangkok days are still open.</h2><p>Start with a blank plan or let the guide build an editable first draft.</p><button className="button-primary" type="button" onClick={() => setShowCreate(true)} data-testid="button-create-first-trip"><Plus size={15} /> Start planning</button></div>
      ) : (
        <>
          <div className="trip-list-heading"><div><span className="mini-label">YOUR SAVED ITINERARIES</span><h2>Your Bangkok trips</h2></div><span>{tripCount}{trips.hasNextPage ? '+' : ''} {tripCount === 1 ? 'plan' : 'plans'}</span></div>
          <div className="trip-list">
            {savedTrips.map((trip, index) => <Link className="trip-list-card" key={trip.id} href={`/trips/${trip.id}`} data-testid={`card-trip-${trip.id}`}>
              <span className="trip-index">{String(index + 1).padStart(2, '0')}</span><div className="trip-card-copy"><span className="mini-label">{trip.dayCount} DAYS · {trip.stopCount} STOPS</span><h2>{trip.title}</h2><p>{trip.areas.join('  /  ')}</p><small>Updated {new Date(trip.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div><Map size={20} className="trip-card-icon" /><ArrowRight size={17} className="trip-card-arrow" />
            </Link>)}
          </div>
          {trips.isFetchNextPageError && <p className="form-error" role="alert">More trips could not load. Try again.</p>}
          {trips.hasNextPage && <button className="button-secondary" disabled={trips.isFetching} onClick={() => trips.fetchNextPage()}>{trips.isFetchingNextPage ? 'Loading…' : 'Load more trips'}</button>}
        </>
      )}
      <div className="planner-trust-note"><Check size={17} /><span><b>Your plan stays flexible.</b> Draft stops, times and transit notes are editable—not live schedules, reservations or confirmations. Check current hours, fares and access before setting off.</span></div>
    </AppShell>
  );
}
