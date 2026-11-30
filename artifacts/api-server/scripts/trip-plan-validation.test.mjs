import assert from "node:assert/strict";
import test from "node:test";
import { validateGeneratedTripPlan } from "../src/lib/tripPlanValidation.ts";

const origin = {
  id: "photon-node-1",
  name: "Siam BTS Station",
  address: "Pathum Wan, Bangkok",
  category: "Metro stations",
  latitude: 13.7456,
  longitude: 100.5342,
};
const destinations = [
  {
    id: "photon-way-2",
    name: "Siam Paragon",
    address: "Pathum Wan, Bangkok",
    category: "Shopping",
    latitude: 13.7465,
    longitude: 100.5348,
  },
  {
    id: "photon-node-3",
    name: "Wat Pho",
    address: "Phra Nakhon, Bangkok",
    category: "Attractions",
    latitude: 13.7465,
    longitude: 100.4927,
  },
];
const request = {
  origin,
  destinations,
  days: 2,
  interests: ["Temples & history"],
  travelStyle: "balanced",
  budgetThb: 15_000,
};
const rawPlan = {
  title: "Central Bangkok in two days",
  introduction: "A flexible route connecting central shopping and the old city.",
  days: [
    {
      day: 1,
      title: "Siam and the city center",
      area: "Siam",
      stops: [
        {
          placeId: origin.id,
          title: origin.name,
          time: "Start",
          reason: "Starting point selected by the traveler.",
          transitTip: "Confirm current local transport before setting off.",
        },
        {
          placeId: destinations[0].id,
          title: destinations[0].name,
          time: "Late morning",
          reason: "A central shopping and dining destination.",
          transitTip: "Check the closest BTS access and current station exits.",
        },
      ],
    },
    {
      day: 2,
      title: "Old city temples",
      area: "Phra Nakhon",
      stops: [{
        placeId: destinations[1].id,
        title: destinations[1].name,
        time: "Morning",
        reason: "A major temple complex in Bangkok's old city.",
        transitTip: "Check current MRT and walking connections before departure.",
      }],
    },
  ],
};

function parsePlan(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.days)) {
    throw new Error("Invalid trip plan.");
  }
  return value;
}

test("trip planner validation attaches canonical origin, destinations, and budget", () => {
  const plan = validateGeneratedTripPlan(rawPlan, request, ["jay-fai"], parsePlan);
  assert.equal(plan.origin.id, origin.id);
  assert.deepEqual(plan.destinations.map((place) => place.id), destinations.map((place) => place.id));
  assert.equal(plan.budgetThb, request.budgetThb);
});

test("trip planner validation rejects missing selected destinations", () => {
  const planMissingWatPho = {
    ...rawPlan,
    days: [rawPlan.days[0], { ...rawPlan.days[1], stops: [] }],
  };
  assert.throws(
    () => validateGeneratedTripPlan(planMissingWatPho, request, [], parsePlan),
    /empty or out-of-order/,
  );

  const planWithNoWatPho = {
    ...rawPlan,
    days: [
      rawPlan.days[0],
      { ...rawPlan.days[1], stops: [{ ...rawPlan.days[1].stops[0], placeId: origin.id }] },
    ],
  };
  assert.throws(
    () => validateGeneratedTripPlan(planWithNoWatPho, request, [], parsePlan),
    /every selected destination/,
  );
});

test("trip planner validation requires the first stop to be the selected origin", () => {
  const planStartingElsewhere = {
    ...rawPlan,
    days: [
      { ...rawPlan.days[0], stops: rawPlan.days[0].stops.slice(1) },
      rawPlan.days[1],
    ],
  };
  assert.throws(
    () => validateGeneratedTripPlan(planStartingElsewhere, request, [], parsePlan),
    /selected origin/,
  );
});

test("trip planner validation rejects unknown places and incorrect day counts", () => {
  const planWithUnknownPlace = {
    ...rawPlan,
    days: [
      {
        ...rawPlan.days[0],
        stops: [
          rawPlan.days[0].stops[0],
          { ...rawPlan.days[0].stops[1], placeId: "not-a-known-place" },
        ],
      },
      rawPlan.days[1],
    ],
  };
  assert.throws(
    () => validateGeneratedTripPlan(planWithUnknownPlace, request, [], parsePlan),
    /unknown place/,
  );
  assert.throws(
    () => validateGeneratedTripPlan({ ...rawPlan, days: rawPlan.days.slice(0, 1) }, request, [], parsePlan),
    /every requested trip day/,
  );
});
