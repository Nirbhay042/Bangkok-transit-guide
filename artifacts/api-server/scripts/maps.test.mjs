import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeValhallaPolyline,
  calculateMotisTransitRoute,
  getBangkokMapPlaces,
  getMapProviderReadiness,
  isNearbyCategory,
  isValidCoordinate,
  MapProviderError,
  parseMapRouteRequest,
  parseMapSearchParams,
  parseNearbyMapQuery,
  parseReverseGeocodeQuery,
  searchMapLocations,
  searchNearbyMapPlaces,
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

test("map provider readiness requires a Geoapify key and private route engines", () => {
  const readiness = getMapProviderReadiness({});
  assert.equal(readiness.readyForProduction, false);
  assert.deepEqual(readiness.services.map((service) => service.status), [
    "not-configured",
    "not-configured",
    "not-configured",
  ]);
  const configured = getMapProviderReadiness({
    GEOAPIFY_API_KEY: "test-geoapify-key",
    VALHALLA_BASE_URL: "https://valhalla.example.test",
    MOTIS_BASE_URL: "https://motis.example.test",
  });
  assert.equal(configured.readyForProduction, true);
  assert.ok(configured.services.every((service) => service.productionReady));
});

test("map provider readiness rejects malformed or unsupported endpoint URLs", () => {
  const readiness = getMapProviderReadiness({
    GEOAPIFY_API_KEY: " ",
    VALHALLA_BASE_URL: "/relative/path",
    MOTIS_BASE_URL: "https://[invalid",
  });
  assert.equal(readiness.readyForProduction, false);
  assert.deepEqual(readiness.services.map((service) => service.status), [
    "not-configured",
    "not-configured",
    "not-configured",
  ]);
  assert.ok(readiness.services.slice(1).every((service) => service.detail.includes("invalid")));
  assert.ok(readiness.services[0]?.detail.includes("GEOAPIFY_API_KEY"));
});

test("map provider readiness recognizes Transitous subdomains without matching lookalike hosts", () => {
  const shared = getMapProviderReadiness({ MOTIS_BASE_URL: "https://api.transitous.org" });
  assert.equal(shared.services.find((service) => service.id === "motis")?.status, "public-default");
  const lookalike = getMapProviderReadiness({ MOTIS_BASE_URL: "https://nottransitous.org" });
  assert.equal(lookalike.services.find((service) => service.id === "motis")?.status, "configured");
});

test("Map search parameters are trimmed and bounded", () => {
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

test("Geoapify search sends scoped requests and serves bounded stale results", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const originalApiKey = process.env.GEOAPIFY_API_KEY;
  let now = 1_000;
  Date.now = () => now;
  process.env.GEOAPIFY_API_KEY = "test-geoapify-key";
  let requestedUrl;
  globalThis.fetch = async (input) => {
    requestedUrl = new URL(typeof input === "string" ? input : input.href ?? input.url);
    return new Response(JSON.stringify({
    features: [{
      properties: {
        place_id: "geoapify-siam",
        name: "Siam",
        formatted: "Siam, Bangkok, Thailand",
        categories: ["public_transport.subway"],
        lat: 13.7563,
        lon: 100.5018,
      },
      geometry: { coordinates: [100.5018, 13.7563] },
    }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const params = {
      query: "Siam station resilience test",
      scope: "bangkok",
      latitude: 13.75,
      longitude: 100.5,
      language: "en",
    };
    const fresh = await searchMapLocations(params);
    assert.equal(fresh.stale, false);
    assert.equal(fresh.data[0]?.name, "Siam");
    assert.equal(fresh.data[0]?.category, "Metro stations");
    assert.equal(requestedUrl?.hostname, "api.geoapify.com");
    assert.equal(requestedUrl?.pathname, "/v1/geocode/search");
    assert.equal(requestedUrl?.searchParams.get("text"), params.query);
    assert.equal(requestedUrl?.searchParams.get("format"), "geojson");
    assert.equal(requestedUrl?.searchParams.get("bias"), "proximity:100.5,13.75");
    assert.match(requestedUrl?.searchParams.get("filter") ?? "", /^rect:/);
    assert.equal(requestedUrl?.searchParams.get("apiKey"), "test-geoapify-key");

    now += 11 * 60_000;
    globalThis.fetch = async () => { throw new Error("simulated Geoapify outage"); };
    const stale = await searchMapLocations(params);
    assert.equal(stale.stale, true);
    assert.equal(stale.data[0]?.name, "Siam");

    now += 61 * 60_000;
    await assert.rejects(
      searchMapLocations(params),
      (error) => error?.statusCode === 502,
    );
    await assert.rejects(
      searchMapLocations({ query: "uncached Geoapify outage test" }),
      (error) => error?.statusCode === 502,
    );
    delete process.env.GEOAPIFY_API_KEY;
    await assert.rejects(
      searchMapLocations({ query: "missing Geoapify key test" }),
      (error) => error?.statusCode === 503,
    );
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    if (originalApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = originalApiKey;
  }
});

test("Geoapify retries transient network failures once and exposes only safe error codes", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GEOAPIFY_API_KEY;
  process.env.GEOAPIFY_API_KEY = "test-geoapify-key";
  let retryCalls = 0;
  globalThis.fetch = async () => {
    retryCalls += 1;
    if (retryCalls === 1) {
      const cause = Object.assign(new Error("socket reset"), { code: "ECONNRESET" });
      throw new TypeError("fetch failed", { cause });
    }
    return new Response(JSON.stringify({ features: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const recovered = await searchMapLocations({ query: "temporary network recovery test" });
    assert.equal(recovered.stale, false);
    assert.equal(retryCalls, 2);

    let failedCalls = 0;
    globalThis.fetch = async () => {
      failedCalls += 1;
      const cause = Object.assign(new Error("network unreachable"), { code: "ENETUNREACH" });
      throw new TypeError("fetch failed", { cause });
    };
    await assert.rejects(
      searchMapLocations({ query: "persistent network failure test" }),
      (error) => error instanceof MapProviderError
        && error.failureKind === "network"
        && error.providerErrorCode === "ENETUNREACH",
    );
    assert.equal(failedCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = originalApiKey;
  }
});

test("Geoapify category search resolves the query then finds matching nearby places", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GEOAPIFY_API_KEY;
  const requestedUrls = [];
  process.env.GEOAPIFY_API_KEY = "test-geoapify-key";
  globalThis.fetch = async (input) => {
    const requestedUrl = new URL(typeof input === "string" ? input : input.href ?? input.url);
    requestedUrls.push(requestedUrl);
    const geocoding = requestedUrl.pathname === "/v1/geocode/search";
    return new Response(JSON.stringify({
      features: [{
        properties: {
          place_id: geocoding ? "geoapify-siam-anchor" : "geoapify-siam-bts",
          name: geocoding ? "Siam" : "Siam BTS Station",
          formatted: geocoding ? "Siam, Bangkok, Thailand" : "Siam, Pathum Wan, Bangkok",
          categories: ["public_transport.subway"],
          lat: geocoding ? 13.75 : 13.7456,
          lon: geocoding ? 100.5 : 100.5345,
        },
        geometry: { coordinates: geocoding ? [100.5, 13.75] : [100.5345, 13.7456] },
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const result = await searchMapLocations({
      query: "Siam BTS",
      category: "Metro stations",
      latitude: 13.75,
      longitude: 100.5,
      scope: "bangkok",
    });
    assert.equal(result.data[0]?.name, "Siam BTS Station");
    assert.equal(result.data[0]?.category, "Metro stations");
    const geocodeUrl = requestedUrls.find((url) => url.pathname === "/v1/geocode/search");
    const placesUrl = requestedUrls.find((url) => url.pathname === "/v2/places");
    assert.equal(geocodeUrl?.searchParams.get("text"), "Siam BTS");
    assert.equal(geocodeUrl?.searchParams.get("bias"), "proximity:100.5,13.75");
    assert.match(geocodeUrl?.searchParams.get("filter") ?? "", /^rect:/);
    assert.ok(placesUrl?.searchParams.get("categories")?.includes("public_transport.subway"));
    assert.equal(placesUrl?.searchParams.get("filter"), "circle:100.5,13.75,5000");
    assert.equal(placesUrl?.searchParams.get("apiKey"), "test-geoapify-key");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = originalApiKey;
  }
});

test("Geoapify nearby search maps categories and applies the requested radius", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GEOAPIFY_API_KEY;
  let requestedUrl;
  process.env.GEOAPIFY_API_KEY = "test-geoapify-key";
  globalThis.fetch = async (input) => {
    requestedUrl = new URL(typeof input === "string" ? input : input.href ?? input.url);
    return new Response(JSON.stringify({
      features: [
        {
          properties: {
            place_id: "nearby-restaurant",
            name: "Siam Map Test Restaurant",
            formatted: "Siam, Bangkok",
            categories: ["catering.restaurant"],
            lat: 13.7563,
            lon: 100.5018,
          },
          geometry: { coordinates: [100.5018, 13.7563] },
        },
        {
          properties: {
            place_id: "outside-radius",
            name: "Outside",
            formatted: "Bangkok",
            categories: ["catering.restaurant"],
            lat: 13.9,
            lon: 100.7,
          },
          geometry: { coordinates: [100.7, 13.9] },
        },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const places = await searchNearbyMapPlaces(13.7563, 100.5018, "Restaurants", 1_000);
    assert.equal(places.length, 1);
    assert.equal(places[0]?.name, "Siam Map Test Restaurant");
    assert.equal(places[0]?.category, "Restaurants");
    assert.equal(places[0]?.source, "Geoapify");
    assert.equal(requestedUrl?.pathname, "/v2/places");
    assert.equal(requestedUrl?.searchParams.get("filter"), "circle:100.5018,13.7563,1000");
    assert.ok(requestedUrl?.searchParams.get("categories")?.includes("catering.restaurant"));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = originalApiKey;
  }
});

test("Bangkok Geoapify place list serves bounded stale results after an upstream failure", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const originalApiKey = process.env.GEOAPIFY_API_KEY;
  let now = 2_000;
  Date.now = () => now;
  process.env.GEOAPIFY_API_KEY = "test-geoapify-key";
  let requestedUrl;
  globalThis.fetch = async (input) => {
    requestedUrl = new URL(typeof input === "string" ? input : input.href ?? input.url);
    return new Response(JSON.stringify({
      features: [{
        properties: {
          place_id: "siam-map-test-place",
          name: "Siam Map Test Place",
          formatted: "Siam, Bangkok, Thailand",
          categories: ["catering.restaurant"],
          lat: 13.7563,
          lon: 100.5018,
        },
        geometry: { coordinates: [100.5018, 13.7563] },
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const fresh = await getBangkokMapPlaces("all");
    assert.equal(fresh.stale, false);
    assert.equal(fresh.data[0]?.name, "Siam Map Test Place");
    assert.equal(fresh.data[0]?.category, "Restaurants");
    assert.equal(fresh.data[0]?.source, "Geoapify");
    assert.equal(requestedUrl?.pathname, "/v2/places");
    assert.match(requestedUrl?.searchParams.get("filter") ?? "", /^rect:/);
    assert.ok(requestedUrl?.searchParams.get("categories")?.includes("catering.restaurant"));

    now += 21 * 60_000;
    globalThis.fetch = async () => { throw new Error("simulated Geoapify outage"); };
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
    if (originalApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = originalApiKey;
  }
});
