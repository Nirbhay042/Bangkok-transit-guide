import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateDailyBudget,
  buildDayBudget,
  calculateFareFromTransitLegs,
  GUIDE_HOTEL_SOURCE_TITLE,
  researchHotelOptions,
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

test("Gemini hotel results must map to a grounded source and never invent rates", async () => {
  const result = await researchHotelOptions(
    {
      checkIn: "2027-02-11",
      checkOut: "2027-02-13",
      guestCount: 2,
      budgetThb: 9000,
      days: 2,
    },
    "Sukhumvit",
    [],
    async () => ({
      text: JSON.stringify({
        options: [{ name: "Example Hotel", area: "Sukhumvit", sourceTitle: "example hotel booking" }],
      }),
      groundingChunks: [
        { web: { title: "Example Hotel Booking", uri: "https://hotels.example/hotel/1" } },
      ],
    }),
  );

  assert.equal(result.status, "available");
  assert.equal(result.options.length, 1);
  assert.equal(result.options[0].sourceUrl, "https://hotels.example/hotel/1");
  assert.equal(result.options[0].nightlyPriceThb, null);
  assert.equal(result.options[0].stayTotalThb, null);
  assert.equal(result.options[0].priceMatchedDates, false);
});

test("hotel search falls back to curated guide hotels when Gemini is unavailable", async () => {
  const hotels = [{
    id: "ad-lib",
    name: "Ad Lib Bangkok",
    category: "Hotels",
    area: "Nana · Sukhumvit Soi 1",
    detail: "Green, tucked-away hotel close to the Sukhumvit corridor.",
    station: "BTS Nana / Phloen Chit",
    coordinates: [13.7473, 100.5518],
  }];
  const result = await researchHotelOptions(
    {
      checkIn: "2027-02-21",
      checkOut: "2027-02-23",
      guestCount: 1,
      budgetThb: 4000,
      days: 2,
    },
    "Sukhumvit",
    hotels,
    async () => {
      throw new Error("Gemini unavailable");
    },
  );

  assert.equal(result.status, "available");
  assert.equal(result.options.length, 1);
  assert.equal(result.options[0].name, "Ad Lib Bangkok");
  assert.equal(result.options[0].sourceTitle, GUIDE_HOTEL_SOURCE_TITLE);
  assert.equal(result.options[0].nightlyPriceThb, null);
  assert.match(result.options[0].sourceUrl, /^https:\/\/www\.google\.com\/search\?/);
});

test("hotel research is unavailable when Gemini and the guide catalog have no results", async () => {
  const result = await researchHotelOptions(
    {
      checkIn: "2027-03-01",
      checkOut: "2027-03-02",
      guestCount: 1,
      budgetThb: 3000,
      days: 1,
    },
    "Sukhumvit",
    [],
    async () => {
      throw new Error("Gemini unavailable");
    },
  );

  assert.deepEqual(result, { options: [], status: "unavailable" });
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
