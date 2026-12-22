import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBTSFare,
  calculateMRTFare,
  calculateMetroAdultFare,
  calculateTransitFare,
} from "../../bangkok-travel-guide/src/lib/metro-fares.ts";

const edge = (line, from, to) => ({ line, color: "#000000", from, to, points: [] });

test("BTS fare follows the supplied zero-origin hop bands and cap", () => {
  assert.equal(calculateBTSFare(0), 17);
  assert.equal(calculateBTSFare(2), 25);
  assert.equal(calculateBTSFare(8), 47);
  assert.equal(calculateBTSFare(12), 47);
  assert.equal(calculateBTSFare(13), 62);
});

test("MRT fare applies the single-line and cross-line caps", () => {
  assert.equal(calculateMRTFare(0), 17);
  assert.equal(calculateMRTFare(20), 45);
  assert.equal(calculateMRTFare(20, true), 63);
  assert.equal(calculateMRTFare(30, true), 71);
});

test("other supplied line formulas and caps are applied", () => {
  assert.equal(calculateTransitFare("pink", 5), 23);
  assert.equal(calculateTransitFare("yellow", 30), 45);
  assert.equal(calculateTransitFare("gold", 8), 15);
  assert.equal(calculateTransitFare("arl", 4), 30);
  assert.equal(calculateTransitFare("dark red", 20), 42);
  assert.equal(calculateTransitFare("light red", 20), 35);
  assert.equal(calculateTransitFare("brt", 5), 19);
  assert.equal(calculateTransitFare("unprovided", 5), null);
});

test("a route adds the separate BTS and MRT fare products", () => {
  const fare = calculateMetroAdultFare([
    edge("Sukhumvit Line", "Nana", "Asok"),
    edge("Sukhumvit Line", "Asok", "Phrom Phong"),
    edge("transfer", "Phrom Phong", "Sukhumvit"),
    edge("MRT Blue Line", "Sukhumvit", "Lumphini"),
  ]);

  assert.deepEqual(fare, {
    status: "available",
    total: 47,
    accuracy: "verified",
    legs: [
      { label: "BTS Sukhumvit / Silom Lines", fare: 25, accuracy: "verified" },
      { label: "MRT Blue / Purple Lines", fare: 22, accuracy: "verified" },
    ],
  });
});

test("cross-line BTS route applies the supplied ฿68 maximum", () => {
  const route = [
    ...Array.from({ length: 7 }, (_, index) =>
      edge("Sukhumvit Line", `S${index}`, `S${index + 1}`),
    ),
    edge("transfer", "S7", "S7"),
    ...Array.from({ length: 7 }, (_, index) =>
      edge("Silom Line", `L${index}`, `L${index + 1}`),
    ),
  ];

  assert.deepEqual(calculateMetroAdultFare(route), {
    status: "available",
    total: 68,
    accuracy: "estimated",
    legs: [{ label: "BTS Sukhumvit / Silom Lines", fare: 68, accuracy: "estimated" }],
  });
});
