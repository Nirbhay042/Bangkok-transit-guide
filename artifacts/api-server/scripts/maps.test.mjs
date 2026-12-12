import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeValhallaPolyline,
  calculateMotisTransitRoute,
  getBangkokMapPlaces,
  getMapProviderReadiness,
  isNearbyCategory,
  isValidCoordinate,
  mapCategoryFromOsm,
  parseMapRouteRequest,
  parseMapSearchParams,
  parseNearbyMapQuery,
  parseReverseGeocodeQuery,
  searchMapLocations,
} from "../src/lib/mapProviders.ts";

function encodePolyline(points, precision = 6) {
  let previousLatitude = 0;
  let previousLongitude = 0;
  let encoded = "";
  const encodeValue = (value) => {
    let result = value < 0 ? ~(value << 1) : value << 1;
    while (result >= 0x20) {
      encoded += String.fromCharCode((0x20 | (result & 0x1f)) + 63);
      result >>= 5;
    }
    encoded += String.fromCharCode(result + 63);
  };
  for (const [latitude, longitude] of points) {
    const scaledLatitude = Math.round(latitude * 10 ** precision);
    const scaledLongitude = Math.round(longitude * 10 ** precision);
    encodeValue(scaledLatitude - previousLatitude);
    encodeValue(scaledLongitude - previousLongitude);
    previousLatitude = scaledLatitude;
    previousLongitude = scaledLongitude;
  }
  return encoded;
}

test("map coordinate validation accepts zero and rejects invalid ranges", () => {
  assert.equal(isValidCoordinate(0, 0), true);
  assert.equal(isValidCoordinate(90, 180), true);
  assert.equal(isValidCoordinate(90.01, 0), false);
  assert.equal(isValidCoordinate(13, Number.NaN), false);
});

test("map provider readiness never treats public defaults or missing route engines as production-ready", () => {
  const readiness = getMapProviderReadiness({});
  assert.equal(readiness.readyForProduction, false);
  assert.deepEqual(readiness.services.map((service) => service.status), [
    "public-default",
    "public-default",
    "not-configured",
    "not-configured",
  ]);
  const configured = getMapProviderReadiness({
    PHOTON_BASE_URL: "https://photon.example.test",
    OVERPASS_BASE_URL: "https://overpass.example.test/api/interpreter",
    VALHALLA_BASE_URL: "https://valhalla.example.test",
    MOTIS_BASE_URL: "https://motis.example.test",
  });
  assert.equal(configured.readyForProduction, true);
  assert.ok(configured.services.every((service) => service.productionReady));
});

test("map provider readiness rejects malformed or unsupported endpoint URLs", () => {
  const readiness = getMapProviderReadiness({
    PHOTON_BASE_URL: "not-a-url",
    OVERPASS_BASE_URL: "ftp://overpass.example.test",
    VALHALLA_BASE_URL: "/relative/path",
    MOTIS_BASE_URL: "https://[invalid",
  });
  assert.equal(readiness.readyForProduction, false);
  assert.deepEqual(readiness.services.map((service) => service.status), [
    "not-configured",
    "not-configured",
    "not-configured",
    "not-configured",
  ]);
  assert.ok(readiness.services.every((service) => service.detail.includes("invalid")));
});

test("map provider readiness recognizes Transitous subdomains without matching lookalike hosts", () => {
  const shared = getMapProviderReadiness({ MOTIS_BASE_URL: "https://api.transitous.org" });
  assert.equal(shared.services.find((service) => service.id === "motis")?.status, "public-default");
  const lookalike = getMapProviderReadiness({ MOTIS_BASE_URL: "https://nottransitous.org" });
  assert.equal(lookalike.services.find((service) => service.id === "motis")?.status, "configured");
});

test("Photon classifies mapped train-station buildings without relabeling bus stops", () => {
  assert.equal(mapCategoryFromOsm("building", "train_station"), "Metro stations");
  assert.equal(mapCategoryFromOsm("public_transport", "station"), "Metro stations");
  assert.notEqual(mapCategoryFromOsm("highway", "bus_stop"), "Metro stations");
});

test("Photon search parameters are trimmed and bounded", () => {
  assert.deepEqual(parseMapSearchParams({
    query: "  Siam BTS  ",
    scope: "bangkok",
    latitude: "13.75",
    longitude: "100.5",
    language: "en",
    category: "Metro stations",
  }), {
    query: "Siam BTS",
    scope: "bangkok",
    latitude: 13.75,
    longitude: 100.5,
    language: "en",
    category: "Metro stations",
  });
  assert.equal(parseMapSearchParams({ query: "ok" }), null);
  assert.equal(parseMapSearchParams({ query: "Siam", category: "unknown" }), null);
});

test("route, reverse-geocode, and nearby query inputs are validated", () => {
  assert.deepEqual(parseMapRouteRequest({
    origin: { latitude: "13.7", longitude: "100.5" },
    destination: { latitude: 13.8, longitude: 100.6 },
    departureTime: "2026-11-30T08:00:00+07:00",
    arriveBy: true,
  }), {
    origin: { latitude: 13.7, longitude: 100.5 },
    destination: { latitude: 13.8, longitude: 100.6 },
    departureTime: "2026-11-30T08:00:00+07:00",
    arriveBy: true,
  });
  assert.equal(parseMapRouteRequest({
    origin: { latitude: 13.7, longitude: 100.5 },
    destination: { latitude: 13.8, longitude: 100.6 },
    arriveBy: "true",
  }), null);
  assert.equal(parseMapRouteRequest({ origin: { latitude: 200, longitude: 1 }, destination: { latitude: 1, longitude: 1 } }), null);
  assert.deepEqual(parseReverseGeocodeQuery({ latitude: "13.7", longitude: "100.5" }), {
    latitude: 13.7,
    longitude: 100.5,
    language: "en",
  });
  assert.deepEqual(parseNearbyMapQuery({ latitude: "13.7", longitude: "100.5", category: "Hotels" }), {
    latitude: 13.7,
    longitude: 100.5,
    category: "Hotels",
    radiusMeters: 5_000,
  });
  assert.equal(parseNearbyMapQuery({ latitude: 13.7, longitude: 100.5, category: "Hotels", radiusMeters: 20_000 }), null);
  assert.equal(isNearbyCategory("all"), true);
  assert.equal(isNearbyCategory("not-a-category"), false);
});

test("Valhalla polyline decoding preserves Bangkok latitude/longitude order", () => {
  const expected = [[13.7563, 100.5018], [13.759, 100.504]];
  const encoded = encodePolyline(expected);
  const decoded = decodeValhallaPolyline(encoded);
  assert.equal(decoded.length, expected.length);
  decoded.forEach(([latitude, longitude], index) => {
    assert.ok(Math.abs(latitude - expected[index][0]) < 0.000001);
    assert.ok(Math.abs(longitude - expected[index][1]) < 0.000001);
  });
  assert.throws(() => decodeValhallaPolyline("~"), /Invalid encoded route geometry/);
});

test("MOTIS route requests support arrival-by time and return schedule breakdowns", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.MOTIS_BASE_URL;
  let requestedUrl;
  globalThis.fetch = async (input) => {
    requestedUrl = new URL(typeof input === "string" ? input : input.href ?? input.url);
    return new Response(JSON.stringify({
      itineraries: [{
        duration: 540,
        transfers: 0,
        startTime: "2026-11-30T08:00:00+07:00",
        endTime: "2026-11-30T08:09:00+07:00",
        legs: [
          {
            mode: "WALK",
            from: { name: "Siam" },
            to: { name: "Siam BTS" },
            duration: 120,
            distance: 100,
            startTime: "2026-11-30T08:00:00+07:00",
            endTime: "2026-11-30T08:02:00+07:00",
            legGeometry: { points: encodePolyline([[13.7456, 100.5342], [13.746, 100.535]]) },
          },
          {
            mode: "TRAM",
            displayName: "BTS Sukhumvit",
            routeColor: "65b724",
            from: { name: "Siam" },
            to: { name: "Asok" },
            duration: 360,
            startTime: "2026-11-30T08:03:00+07:00",
            endTime: "2026-11-30T08:09:00+07:00",
            legGeometry: { points: encodePolyline([[13.746, 100.535], [13.737, 100.56]]) },
          },
        ],
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  process.env.MOTIS_BASE_URL = "https://motis.example.test";
  try {
    const response = await calculateMotisTransitRoute({
      origin: { latitude: 13.7456, longitude: 100.5342 },
      destination: { latitude: 13.737, longitude: 100.56 },
      departureTime: "2026-11-30T08:09:00+07:00",
      arriveBy: true,
    });
    const route = response.alternatives[0];
    assert.equal(requestedUrl.searchParams.get("arriveBy"), "true");
    assert.equal(requestedUrl.searchParams.get("time"), "2026-11-30T08:09:00+07:00");
    assert.equal(requestedUrl.searchParams.get("transitModes"), "TRAM,SUBWAY,SUBURBAN");
    assert.equal(route.walkingDurationSeconds, 120);
    assert.equal(route.waitingDurationSeconds, 60);
    assert.ok(route.distanceMeters > 0);
    assert.equal(route.legs[0].durationSeconds, 120);
    assert.equal(route.legs[1].routeName, "BTS Sukhumvit");
    assert.match(response.dataNotice, /live delays are unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBaseUrl === undefined) delete process.env.MOTIS_BASE_URL;
    else process.env.MOTIS_BASE_URL = originalBaseUrl;
  }
});

test("Photon search serves bounded stale results after an upstream failure", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const originalBaseUrl = process.env.PHOTON_BASE_URL;
  let now = 1_000;
  Date.now = () => now;
  process.env.PHOTON_BASE_URL = "https://photon.example.test";
  globalThis.fetch = async () => new Response(JSON.stringify({
    features: [{
      id: 42,
      properties: { name: "Siam", osm_key: "place", osm_value: "city" },
      geometry: { coordinates: [100.5018, 13.7563] },
    }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    const params = { query: "Siam station resilience test" };
    const fresh = await searchMapLocations(params);
    assert.equal(fresh.stale, false);
    assert.equal(fresh.data[0]?.name, "Siam");

    now += 11 * 60_000;
    globalThis.fetch = async () => { throw new Error("simulated Photon outage"); };
    const stale = await searchMapLocations(params);
    assert.equal(stale.stale, true);
    assert.equal(stale.data[0]?.name, "Siam");

    now += 61 * 60_000;
    await assert.rejects(
      searchMapLocations(params),
      (error) => error?.statusCode === 502,
    );
    await assert.rejects(
      searchMapLocations({ query: "uncached Photon outage test" }),
      (error) => error?.statusCode === 502,
    );
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    if (originalBaseUrl === undefined) delete process.env.PHOTON_BASE_URL;
    else process.env.PHOTON_BASE_URL = originalBaseUrl;
  }
});

test("Bangkok place list serves bounded stale results after an Overpass failure", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const originalBaseUrl = process.env.OVERPASS_BASE_URL;
  let now = 2_000;
  Date.now = () => now;
  process.env.OVERPASS_BASE_URL = "https://overpass.example.test/api/interpreter";
  globalThis.fetch = async () => new Response(JSON.stringify({
    elements: [{
      id: 84,
      type: "node",
      lat: 13.7563,
      lon: 100.5018,
      tags: { name: "Siam Map Test Place", amenity: "restaurant" },
    }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    const fresh = await getBangkokMapPlaces("all");
    assert.equal(fresh.stale, false);
    assert.equal(fresh.data[0]?.name, "Siam Map Test Place");

    now += 21 * 60_000;
    globalThis.fetch = async () => { throw new Error("simulated Overpass outage"); };
    const stale = await getBangkokMapPlaces("all");
    assert.equal(stale.stale, true);
    assert.equal(stale.data[0]?.name, "Siam Map Test Place");

    now += 6 * 60 * 60_000;
    await assert.rejects(
      getBangkokMapPlaces("all"),
      (error) => error?.statusCode === 502,
    );
    await assert.rejects(
      getBangkokMapPlaces("Hotels"),
      (error) => error?.statusCode === 502,
    );
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    if (originalBaseUrl === undefined) delete process.env.OVERPASS_BASE_URL;
    else process.env.OVERPASS_BASE_URL = originalBaseUrl;
  }
});
