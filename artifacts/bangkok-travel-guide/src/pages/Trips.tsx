import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Map,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  getListTripsQueryKey,
  listTrips,
  useCreateTrip,
  useGenerateTripPlan,
} from "@workspace/api-client-react";
import type {
  TripDay,
  TripPlannerContext,
  TripPlannerLocation,
} from "@workspace/api-client-react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell, ErrorPanel, LoadingPanel } from "../components/AppShell";
import { Form } from "../components/ui/form";
import { TripLocationSearch } from "../components/TripLocationSearch";
import { useAuth } from "../lib/auth-client";
import { createGuestTrip, readGuestTrips, type GuestTrip } from "../lib/guestTrips";
import { createBasicTripDays } from "../lib/basic-trip-draft";

const plannerSchema = z.object({
  tripTitle: z.string().trim().max(120, "Trip names can be up to 120 characters."),
  planDays: z.number().int().min(1).max(14),
  budgetThb: z.number()
    .int()
    .min(500, "Minimum budget is ฿500.")
    .max(5_000_000)
    .refine((value) => value % 500 === 0, "Use ฿500 increments."),
  style: z.enum(["relaxed", "balanced", "packed"]),
  interests: z.string().max(600).superRefine((value, context) => {
    const interests = value.split(",").map((item) => item.trim()).filter(Boolean);
    if (interests.length > 10) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Choose up to 10 interests." });
    }
    if (interests.some((item) => item.length > 60)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Each interest must be 60 characters or fewer." });
    }
  }),
});

type PlannerValues = z.infer<typeof plannerSchema>;
type DestinationRow = { key: string; location: TripPlannerLocation | null };
type FailedPlanRequest = {
  values: PlannerValues;
  origin: TripPlannerLocation;
  destinations: TripPlannerLocation[];
  interests: string[];
  plannerContext: TripPlannerContext;
};

const suggestedInterests = [
  "Temples & history",
  "Street food",
  "Markets",
  "Riverside",
  "Shopping",
  "Parks",
  "Neighborhood walks",
];

function emptyDay(index: number): TripDay {
  return {
    id: `day-${Date.now()}-${index}`,
    title: `Day ${index + 1}`,
    area: "Choose a neighborhood",
    stops: [],
  };
}

export default function Trips() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, navigate] = useLocation();
  const cache = useQueryClient();
  const [guestTrips, setGuestTrips] = useState<GuestTrip[]>(readGuestTrips);
  const trips = useInfiniteQuery({
    queryKey: getListTripsQueryKey(),
    enabled: !!isSignedIn,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => listTrips(
      { limit: 12, cursor: pageParam },
      { credentials: "include", signal },
    ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const savedTrips = isSignedIn
    ? trips.data?.pages.flatMap((page) => page.trips) ?? []
    : guestTrips.map((trip) => ({
        id: trip.id,
        title: trip.title,
        dayCount: trip.days.length,
        stopCount: trip.days.reduce((count, day) => count + day.stops.length, 0),
        areas: [...new Set(trip.days.map((day) => day.area).filter(Boolean))],
        updatedAt: trip.updatedAt,
      }));
  const createTrip = useCreateTrip({ request: { credentials: "include" } });
  const generate = useGenerateTripPlan({ request: { credentials: "include" } });
  const plannerForm = useForm<PlannerValues>({
    resolver: zodResolver(plannerSchema),
    mode: "onChange",
    defaultValues: {
      tripTitle: "",
      planDays: 3,
      budgetThb: 15_000,
      style: "balanced",
      interests: "",
    },
  });
  const [showCreate, setShowCreate] = useState(true);
  const [planError, setPlanError] = useState("");
  const [failedPlanRequest, setFailedPlanRequest] = useState<FailedPlanRequest | null>(null);
  const [locationError, setLocationError] = useState("");
  const [interestOpen, setInterestOpen] = useState(false);
  const interestFieldRef = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState<TripPlannerLocation | null>(null);
  const [destinationRows, setDestinationRows] = useState<DestinationRow[]>([
    { key: "destination-1", location: null },
  ]);
  const interestValue = plannerForm.watch("interests");
  const selectedInterests = new Set(interestValue.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean));
  const tripCount = savedTrips.length;

  useEffect(() => {
    if (trips.isSuccess && tripCount === 0) setShowCreate(true);
  }, [trips.isSuccess, tripCount]);

  useEffect(() => {
    const closeInterestPickerOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !interestFieldRef.current?.contains(event.target)) {
        setInterestOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeInterestPickerOutside);
    return () => document.removeEventListener("pointerdown", closeInterestPickerOutside);
  }, []);

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  function setDestinationLocation(key: string, location: TripPlannerLocation | null) {
    setDestinationRows((rows) => rows.map((row) => row.key === key ? { ...row, location } : row));
    if (location) setLocationError("");
  }

  function addDestinationAfter(key: string) {
    setDestinationRows((rows) => {
      if (rows.length >= 24) return rows;
      const index = rows.findIndex((row) => row.key === key);
      const newRow = { key: `destination-${Date.now()}-${rows.length}`, location: null };
      if (index < 0) return [...rows, newRow];
      return [...rows.slice(0, index + 1), newRow, ...rows.slice(index + 1)];
    });
  }

  function removeDestination(key: string) {
    setDestinationRows((rows) => rows.length > 1 ? rows.filter((row) => row.key !== key) : rows);
    setLocationError("");
  }

  function focusPlannerLocation(id: string) {
    window.requestAnimationFrame(() => {
      const input = document.getElementById(id);
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
      input?.focus({ preventScroll: true });
    });
  }

  function createBlank() {
    const title = plannerForm.getValues("tripTitle").trim() || "Bangkok trip";
    setPlanError("");
    if (!isSignedIn) {
      const trip = createGuestTrip(title, [emptyDay(0)]);
      if (!trip) {
        setPlanError("This browser could not save your trip. Check available device storage and try again.");
        return;
      }
      setGuestTrips(readGuestTrips());
      navigate(`/plan-a-trip/${trip.id}`);
      return;
    }
    createTrip.reset();
    createTrip.mutate(
      { data: { title, days: [emptyDay(0)] } },
      {
        onSuccess: (trip) => {
          cache.invalidateQueries({ queryKey: getListTripsQueryKey() });
          navigate(`/plan-a-trip/${trip.id}`);
        },
      },
    );
  }

  function makePlan(values: PlannerValues) {
    const selectedDestinations = destinationRows.flatMap((row) => row.location ? [row.location] : []);
    if (!origin || selectedDestinations.length !== destinationRows.length) {
      setLocationError("Choose a Bangkok starting point and every destination from the search results.");
      const missingRow = destinationRows.find((row) => !row.location);
      focusPlannerLocation(!origin ? "trip-origin" : missingRow?.key ?? "trip-origin");
      return;
    }
    const seenLocationIds = new Set([origin.id]);
    const duplicateRow = destinationRows.find((row) => {
      if (!row.location) return false;
      if (seenLocationIds.has(row.location.id)) return true;
      seenLocationIds.add(row.location.id);
      return false;
    });
    if (duplicateRow) {
      setLocationError("Each destination must be unique. Remove duplicates to continue.");
      focusPlannerLocation(duplicateRow.key);
      return;
    }
    setLocationError("");
    setPlanError("");
    generate.reset();
    createTrip.reset();
    const interests = values.interests.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 10);
    const plannerContext: TripPlannerContext = {
      origin,
      destinations: selectedDestinations,
      budgetThb: values.budgetThb,
      durationDays: values.planDays,
      travelStyle: values.style,
      interests,
    };
    setFailedPlanRequest({
      values,
      origin,
      destinations: selectedDestinations,
      interests,
      plannerContext,
    });
    generate.mutate(
      {
        data: {
          origin,
          destinations: selectedDestinations,
          days: values.planDays,
          interests,
          travelStyle: values.style,
          budgetThb: values.budgetThb,
        },
      },
      {
        onSuccess: (plan) => {
          setFailedPlanRequest(null);
          const savedPlannerContext = {
            ...plannerContext,
            hotelOptions: plan.hotelOptions,
            hotelResearchStatus: plan.hotelResearchStatus,
          };
          const days: TripDay[] = plan.days.map((day) => ({
            id: `day-${day.day}-${Date.now()}`,
            title: day.title,
            area: day.area,
            budget: day.budget,
            stops: day.stops.map((stop) => ({
              placeId: stop.placeId,
              title: stop.title,
              time: stop.time,
              note: stop.reason,
              transitTip: stop.transitTip,
            })),
            ...(day.day === 1 ? { plannerContext: savedPlannerContext } : {}),
          }));
          const title = values.tripTitle.trim() || plan.title.trim() || "Bangkok trip";
          if (!isSignedIn) {
            const trip = createGuestTrip(title, days.length ? days : [emptyDay(0)]);
            if (!trip) {
              setFailedPlanRequest(null);
              setPlanError("Your plan is ready, but this browser could not save it. Check available device storage and try again.");
              return;
            }
            setGuestTrips(readGuestTrips());
            navigate(`/plan-a-trip/${trip.id}`);
            return;
          }
          createTrip.mutate(
            {
              data: {
                title,
                days: days.length ? days : [emptyDay(0)],
              },
            },
            {
              onSuccess: (trip) => {
                cache.invalidateQueries({ queryKey: getListTripsQueryKey() });
                navigate(`/plan-a-trip/${trip.id}`);
              },
              onError: () => setPlanError("Your suggested plan was ready, but we could not save it. Please try again."),
            },
          );
        },
        onError: () => setPlanError("The planner could not make a route just now. You can still start with a blank itinerary."),
      },
    );
  }

  function createBasicDraft() {
    if (!failedPlanRequest) return;
    const { values, origin: selectedOrigin, destinations } = failedPlanRequest;
    const title = values.tripTitle.trim() || "Bangkok trip";
    const plannerContext: TripPlannerContext = {
      ...failedPlanRequest.plannerContext,
      hotelOptions: [],
      hotelResearchStatus: "unavailable",
    };
    const days: TripDay[] = createBasicTripDays(selectedOrigin, destinations, values.planDays)
      .map((day, index) => ({
        ...day,
        id: `day-${index + 1}-${Date.now()}`,
        ...(index === 0 ? { plannerContext } : {}),
      }));

    setPlanError("");
    setFailedPlanRequest(null);
    if (!isSignedIn) {
      const trip = createGuestTrip(title, days);
      if (!trip) {
        setPlanError("This browser could not save your basic draft. Check available device storage and try again.");
        return;
      }
      setGuestTrips(readGuestTrips());
      navigate(`/plan-a-trip/${trip.id}`);
      return;
    }

    createTrip.reset();
    createTrip.mutate(
      { data: { title, days } },
      {
        onSuccess: (trip) => {
          cache.invalidateQueries({ queryKey: getListTripsQueryKey() });
          navigate(`/plan-a-trip/${trip.id}`);
        },
        onError: () => setPlanError("We could not save the basic draft. Please try again."),
      },
    );
  }

  function toggleInterest(interest: string) {
    const current = plannerForm.getValues("interests").split(",").map((item) => item.trim()).filter(Boolean);
    const isSelected = current.some((item) => item.toLowerCase() === interest.toLowerCase());
    const next = isSelected
      ? current.filter((item) => item.toLowerCase() !== interest.toLowerCase())
      : [...current, interest];
    plannerForm.setValue("interests", next.join(", "), { shouldDirty: true, shouldValidate: true });
  }

  return (
    <AppShell
      className="trip-planner-page trip-planner-page--signed-in"
      hideHeading
      eyebrow="BANGKOK TRIP BUILDER"
      title="Plan Bangkok, stop by stop."
      intro={isSignedIn
        ? "Choose where you’re starting, add every place you want to visit, then get an editable day-by-day draft."
        : "Plan without an account. Guest itineraries stay in this browser and do not sync to other devices."}
    >
      {showCreate && (
        <section className="trip-builder" id="trip-create-panel" aria-labelledby="trip-create-title">
          <div className="trip-builder-heading">
            <div>
              <span className="mini-label">AI TRIP PLANNER</span>
              <h2 id="trip-create-title">Build your route</h2>
              <p>Location suggestions are limited to Bangkok. Your saved plan stays editable. {!isSignedIn && "Guest trips are saved only in this browser."}</p>
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => setShowCreate(false)}
              data-testid="button-close-trip-planner"
            >
              Close
            </button>
          </div>
          <Form {...plannerForm}>
            <form className="trip-builder-form" onSubmit={plannerForm.handleSubmit(makePlan)}>
              <div className="trip-builder-grid">
                <div className="trip-builder-fields">
                  <section className="trip-builder-card" aria-labelledby="trip-route-title">
                    <div className="trip-builder-card-heading">
                      <span className="trip-builder-step">01</span>
                      <div>
                        <h3 id="trip-route-title">Your route</h3>
                        <p>Search and select real Bangkok locations.</p>
                      </div>
                    </div>
                    <TripLocationSearch
                      id="trip-origin"
                      label="From"
                      value={origin}
                      placeholder="Search a starting point in Bangkok"
                      required
                      onSelect={(location) => {
                        setOrigin(location);
                        if (location) setLocationError("");
                      }}
                    />
                    <div className="trip-destination-list">
                      {destinationRows.map((row, index) => (
                        <div className="trip-destination-row" key={row.key}>
                          <TripLocationSearch
                            id={row.key}
                            label={`Destination ${index + 1}`}
                            value={row.location}
                            placeholder={`Search destination ${index + 1}`}
                            required
                            onSelect={(location) => setDestinationLocation(row.key, location)}
                            onRemove={destinationRows.length > 1 ? () => removeDestination(row.key) : undefined}
                            removeLabel={`Remove destination ${index + 1}`}
                          />
                          <button
                            className="trip-destination-plus"
                            type="button"
                            onClick={() => addDestinationAfter(row.key)}
                            disabled={destinationRows.length >= 24}
                            aria-label="Add another destination"
                            title="Add another destination"
                            data-testid={`button-add-destination-${index + 1}`}
                          >
                            <Plus size={17} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                    {locationError && <p className="trip-field-error" role="alert">{locationError}</p>}
                  </section>

                  <section className="trip-builder-card" aria-labelledby="trip-settings-title">
                    <div className="trip-builder-card-heading">
                      <span className="trip-builder-step">02</span>
                      <div>
                      <h3 id="trip-settings-title">Trip details</h3>
                        <p>Set the length and a total budget for the whole trip.</p>
                      </div>
                    </div>
                    <label className="trip-builder-field" htmlFor="planner-trip-title">
                        Trip name <span>Optional</span>
                      <input
                        id="planner-trip-title"
                        placeholder="A long weekend in Bangkok"
                        maxLength={120}
                        {...plannerForm.register("tripTitle")}
                        data-testid="input-trip-title"
                      />
                    </label>
                    {plannerForm.formState.errors.tripTitle && (
                      <p className="trip-field-error" role="alert">{plannerForm.formState.errors.tripTitle.message}</p>
                    )}
                    <div className="trip-builder-settings">
                      <label className="trip-builder-field" htmlFor="select-trip-days">
                        Number of days
                        <select
                          id="select-trip-days"
                          {...plannerForm.register("planDays", { valueAsNumber: true })}
                          data-testid="select-trip-days"
                        >
                          {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => (
                            <option key={number} value={number}>{number} {number === 1 ? "day" : "days"}</option>
                          ))}
                        </select>
                      </label>
                      <label className="trip-builder-field" htmlFor="input-trip-budget">
                        Total trip budget <span>THB</span>
                        <input
                          id="input-trip-budget"
                          type="number"
                          min={500}
                          max={5_000_000}
                          step={500}
                          aria-describedby="trip-budget-hint"
                          {...plannerForm.register("budgetThb", { valueAsNumber: true })}
                          data-testid="input-trip-budget"
                        />
                        <span className="trip-budget-hint" id="trip-budget-hint">
                          <small>Minimum budget is ฿500.</small>
                          <small>Use ฿500 increments.</small>
                        </span>
                      </label>
                    </div>
                    {plannerForm.formState.errors.budgetThb && (
                      <p className="trip-field-error" role="alert">{plannerForm.formState.errors.budgetThb.message}</p>
                    )}
                    <label className="trip-builder-field" htmlFor="select-trip-pace">
                      Travel pace
                      <select
                        id="select-trip-pace"
                        {...plannerForm.register("style")}
                        data-testid="select-trip-pace"
                      >
                        <option value="relaxed">Unhurried</option>
                        <option value="balanced">A bit of both</option>
                        <option value="packed">See more each day</option>
                      </select>
                    </label>
                    <div className="trip-interest-field" ref={interestFieldRef}>
                      <label htmlFor="input-trip-interests">Interests</label>
                      <input
                        id="input-trip-interests"
                        autoComplete="off"
                        placeholder="temples, street food, markets"
                        maxLength={600}
                        {...plannerForm.register("interests")}
                        onFocus={() => setInterestOpen(true)}
                        onClick={() => setInterestOpen(true)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") setInterestOpen(false);
                        }}
                        aria-expanded={interestOpen}
                        aria-controls="trip-interest-options"
                        data-testid="input-trip-interests"
                      />
                      {interestOpen && (
                        <div id="trip-interest-options" className="trip-interest-picker" role="group" aria-label="Interest options">
                          <p className="trip-interest-picker__hint">Choose one or more interests.</p>
                          <div>
                            {suggestedInterests.map((interest) => {
                              const selected = selectedInterests.has(interest.toLowerCase());
                              return (
                                <button
                                  key={interest}
                                  className={`trip-interest-chip${selected ? " is-selected" : ""}`}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => toggleInterest(interest)}
                                  data-testid={`button-interest-${interest.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                                >
                                  {interest}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                    {plannerForm.formState.errors.interests && (
                      <p className="trip-field-error" role="alert">{plannerForm.formState.errors.interests.message}</p>
                    )}
                  </section>
                </div>

                <aside className="trip-builder-aside" aria-label="Trip plan details">
                  <div className="trip-builder-aside-card">
                    <span className="mini-label">WHAT YOU’LL GET</span>
                    <h3>A route you can change</h3>
                    <ul>
                      <li><Check size={15} /> All selected destinations included</li>
                      <li><Check size={15} /> Day-by-day stop order and visit notes</li>
                      <li><Check size={15} /> General transport suggestions</li>
                      <li><Check size={15} /> Saved as an editable itinerary</li>
                    </ul>
                  </div>
                </aside>
              </div>
              {planError && <div className="trip-planner-error">
                <p className="form-error" role="alert">{planError}</p>
                {failedPlanRequest && (
                  <div className="trip-planner-error__actions">
                    <button
                      className="button-primary"
                      type="button"
                      disabled={generate.isPending || createTrip.isPending}
                      onClick={() => { void plannerForm.handleSubmit(makePlan)(); }}
                      data-testid="button-retry-trip-plan"
                    >
                      Try again
                    </button>
                    <button
                      className="button-secondary"
                      type="button"
                      disabled={createTrip.isPending || generate.isPending}
                      onClick={createBasicDraft}
                      data-testid="button-create-basic-trip-draft"
                    >
                      Use a basic draft
                    </button>
                  </div>
                )}
              </div>}
              {createTrip.isError && !planError && (
                <p className="form-error" role="alert">We could not create this trip just now. Please try again.</p>
              )}
              <div className="trip-builder-actions">
                <button
                  className="button-primary"
                  type="submit"
                  disabled={generate.isPending || createTrip.isPending}
                  data-testid="button-build-trip-draft"
                >
                  <Sparkles size={16} />
                  {generate.isPending
                      ? "Planning your Bangkok route…"
                      : createTrip.isPending
                        ? "Saving your itinerary…"
                        : "Plan my trip"}
                </button>
                <button
                  className="button-secondary"
                  type="button"
                  disabled={createTrip.isPending || generate.isPending}
                  onClick={createBlank}
                  data-testid="button-create-blank-trip"
                >
                  Create a blank trip <ArrowRight size={15} />
                </button>
                <span><CalendarDays size={14} /> Up to 14 days · 24 destinations</span>
              </div>
              <p className="trip-blank-help">Creates an empty editable itinerary. Add days and stops yourself; it does not generate an AI plan.</p>
            </form>
          </Form>
        </section>
      )}

      {isSignedIn && trips.isLoading ? (
        <LoadingPanel label="Finding your itineraries" />
      ) : isSignedIn && trips.isError && !trips.data ? (
        <ErrorPanel message="Your trip list did not load." retry={() => trips.refetch()} />
      ) : tripCount === 0 ? (
        !showCreate && (
          <div className="empty-panel trip-empty">
            <CalendarDays size={27} />
            <span className="mini-label">NO SAVED TRIPS YET</span>
            <h2>Your Bangkok days are still open.</h2>
            <p>Start with a blank plan or let the guide build an editable first draft.</p>
            <button
              className="button-primary"
              type="button"
              onClick={() => setShowCreate(true)}
              data-testid="button-create-first-trip"
            >
              <Plus size={15} /> Start planning
            </button>
          </div>
        )
      ) : (
        <>
          <div className="trip-list-heading">
            <div><span className="mini-label">YOUR SAVED ITINERARIES</span><h2>Your Bangkok trips</h2></div>
            <div className="trip-list-heading-actions">
              <span>{tripCount}{trips.hasNextPage ? "+" : ""} {tripCount === 1 ? "plan" : "plans"}</span>
              {!showCreate && (
                <button
                  className="button-primary"
                  type="button"
                  onClick={() => setShowCreate(true)}
                  aria-expanded={showCreate}
                  aria-controls="trip-create-panel"
                  data-testid="button-toggle-trip-planner"
                >
                  <Plus size={15} aria-hidden="true" /> New trip
                </button>
              )}
            </div>
          </div>
          <div className="trip-list">
            {savedTrips.map((trip, index) => (
              <Link
                className="trip-list-card"
                key={trip.id}
                href={`/plan-a-trip/${trip.id}`}
                data-testid={`card-trip-${trip.id}`}
              >
                <span className="trip-index">{String(index + 1).padStart(2, "0")}</span>
                <div className="trip-card-copy">
                  <span className="mini-label">{trip.dayCount} DAYS · {trip.stopCount} STOPS</span>
                  <h2>{trip.title}</h2>
                  <p>{trip.areas.join("  /  ")}</p>
                  <small>Updated {new Date(trip.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</small>
                </div>
                <Map size={20} className="trip-card-icon" />
                <ArrowRight size={17} className="trip-card-arrow" />
              </Link>
            ))}
          </div>
          {isSignedIn && trips.isFetchNextPageError && <p className="form-error" role="alert">More trips could not load. Try again.</p>}
          {isSignedIn && trips.hasNextPage && (
            <button
              className="button-secondary"
              disabled={trips.isFetching}
              onClick={() => trips.fetchNextPage()}
              data-testid="button-load-more-trips"
            >
              {trips.isFetchingNextPage ? "Loading…" : "Load more trips"}
            </button>
          )}
        </>
      )}

      <div className="planner-trust-note">
        <Check size={17} />
        <span><b>Your plan stays flexible.</b> Draft stops, times and transit notes are editable—not live schedules, reservations or confirmations. {isSignedIn ? '' : 'Guest plans are stored only on this device. '}Check current hours, fares and access before setting off.</span>
      </div>
    </AppShell>
  );
}
