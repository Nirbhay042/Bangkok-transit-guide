import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateDailyBudget,
  buildDayBudget,
  calculateFareFromTransitLegs,
} from "../src/lib/tripBudget.ts";

function line(id, name, stations) {
  return {
    id,
    name,
    operator: "test",
    color: "#123456",
    sourceName: "test data",
    sourceUrl: "https://example.com",
    stations: stations.map((station, order) => ({ id: `${id}-${order}`, name: station, code: null, order })),
  };
}

function leg(mode, fromName, toName, routeName) {
  return {
    mode,
    fromName,
    toName,
    routeName,
    lineColor: null,
    departureTime: "09:00",
    arrivalTime: "09:05",
  };
}

test("daily budget allocation preserves the total and spreads remainder", () => {
  assert.deepEqual(allocateDailyBudget(10_000, 3), [3334, 3333, 3333]);
  assert.equal(allocateDailyBudget(10_000, 3).reduce((sum, amount) => sum + amount, 0), 10_000);
});

test("daily budget does not claim remaining funds when a component is unknown", () => {
  const budget = buildDayBudget(5_000, null, 80, "available");
  assert.equal(budget.status, "incomplete");
  assert.equal(budget.knownCostThb, 80);
  assert.equal(budget.remainingThb, null);
});

test("BTS fare uses supplied station-hop formulas", () => {
  const lines = [line("bts-1", "Sukhumvit Line", ["Nana", "Asok", "Phrom Phong", "Thong Lo", "Ekkamai"])];
  assert.equal(calculateFareFromTransitLegs([leg("TRANSIT", "Nana", "Ekkamai", "Sukhumvit Line")], lines), 32);
});

test("BTS cross-line fare applies the supplied cross-line cap", () => {
  const sukStops = Array.from({ length: 13 }, (_, index) => `Sukhumvit ${index}`);
  const silomStops = ["Siam", ...Array.from({ length: 13 }, (_, index) => `Silom ${index}`)];
  const lines = [
    line("bts-1", "Sukhumvit Line", [...sukStops, "Siam"]),
    line("bts-2", "Silom Line", silomStops),
  ];
  const route = [
    leg("TRANSIT", "Sukhumvit 0", "Siam", "Sukhumvit Line"),
    leg("TRANSIT", "Siam", "Silom 12", "Silom Line"),
  ];
  assert.equal(calculateFareFromTransitLegs(route, lines), 68);
});

test("MRT hop formula is applied from station order", () => {
  const lines = [line("mrt-blue", "MRT Blue Line", ["Hua Lamphong", "Wat Mangkon", "Sam Yot", "Sanam Chai"])];
  assert.equal(calculateFareFromTransitLegs([leg("TRANSIT", "Hua Lamphong", "Sanam Chai", "MRT Blue Line")], lines), 21);
});

test("unknown route legs remain unpriced instead of receiving an invented fare", () => {
  const lines = [line("bts-1", "Sukhumvit Line", ["Nana", "Asok"])];
  assert.equal(calculateFareFromTransitLegs([leg("TRANSIT", "Nana", "Unknown Station", "Sukhumvit Line")], lines), null);
  assert.equal(calculateFareFromTransitLegs([leg("BUS", "Nana", "Asok", "Local Bus")], lines), null);
  assert.equal(calculateFareFromTransitLegs([leg("WALK", "Nana", "Asok", null)], lines), 0);
});
