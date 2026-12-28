import assert from "node:assert/strict";
import test from "node:test";
import { GetCurrencyDisplayResponse } from "../../../lib/api-zod/src/generated/api.ts";
import {
  countryCodeFromTimeZone,
  convertMinorCurrencyAmount,
  createCurrencyConversions,
  getCurrencyForCountry,
  isSupportedCurrencyCode,
  isValidExchangeRateRows,
  normalizeCountryCode,
  resolveVisitorCountry,
} from "../src/lib/currencyRates.ts";

test("normalizes only known ISO country codes", () => {
  assert.equal(normalizeCountryCode(" in "), "IN");
  assert.equal(normalizeCountryCode("XX"), null);
  assert.equal(normalizeCountryCode(123), null);
  assert.equal(getCurrencyForCountry("IN"), "INR");
  assert.equal(getCurrencyForCountry(null), "THB");
});

test("maps browser time zones to a country and lets the hosting country header win", () => {
  assert.equal(countryCodeFromTimeZone("Asia/Kolkata"), "IN");
  assert.equal(countryCodeFromTimeZone("Asia/Calcutta"), "IN");
  assert.equal(countryCodeFromTimeZone("Asia/Bangkok"), "TH");
  assert.equal(countryCodeFromTimeZone("America/New_York"), "US");
  assert.equal(countryCodeFromTimeZone("not-a-time-zone"), null);
  assert.equal(resolveVisitorCountry("IN", "America/New_York"), "IN");
  assert.equal(resolveVisitorCountry("", "Asia/Kolkata"), "IN");
  assert.equal(resolveVisitorCountry("", "not-a-time-zone"), null);
});

test("converts source prices into the visitor currency using USD reference rates", () => {
  const conversions = createCurrencyConversions("EUR", [
    { base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-12" },
    { base: "USD", quote: "INR", rate: 84, date: "2026-12-12" },
    { base: "USD", quote: "THB", rate: 35, date: "2026-12-11" },
  ]);
  const rates = new Map(conversions.map((rate) => [rate.sourceCurrency, rate]));

  assert.equal(rates.get("EUR")?.rateToLocal, 1);
  assert.equal(rates.get("USD")?.rateToLocal, 0.92);
  assert.equal(rates.get("INR")?.rateToLocal, 0.92 / 84);
  assert.equal(rates.get("THB")?.rateDate, "2026-12-11");
});

test("converts ₹99 and ₹149 pass prices to target currency minor units", () => {
  const rows = [
    { base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-12" },
    { base: "USD", quote: "INR", rate: 84, date: "2026-12-12" },
    { base: "USD", quote: "USD", rate: 1, date: "2026-12-12" },
    { base: "USD", quote: "VND", rate: 25400, date: "2026-12-12" },
  ];

  assert.deepEqual(convertMinorCurrencyAmount(9900, "INR", "INR", rows), {
    amountMinor: 9900,
    rateDate: null,
  });
  assert.deepEqual(convertMinorCurrencyAmount(9900, "INR", "USD", rows), {
    amountMinor: 118,
    rateDate: "2026-12-12",
  });
  assert.deepEqual(convertMinorCurrencyAmount(14900, "INR", "USD", rows), {
    amountMinor: 177,
    rateDate: "2026-12-12",
  });
  assert.deepEqual(convertMinorCurrencyAmount(9900, "INR", "VND", rows), {
    amountMinor: 29936,
    rateDate: "2026-12-12",
  });
});

test("rejects unsupported or unavailable local currencies for checkout prices", () => {
  const rows = [{ base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-12" }];
  assert.equal(isSupportedCurrencyCode("USD"), true);
  assert.equal(isSupportedCurrencyCode("ZZZ"), false);
  assert.equal(convertMinorCurrencyAmount(9900, "INR", "EUR", rows), null);
  assert.equal(convertMinorCurrencyAmount(9900, "INR", "ZZZ", rows), null);
});

test("rejects malformed exchange-rate responses", () => {
  assert.equal(isValidExchangeRateRows([{ base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-12" }]), true);
  assert.equal(isValidExchangeRateRows({ rates: {} }), false);
  assert.equal(isValidExchangeRateRows([{ base: "USD", quote: "EUR", rate: "0.92", date: "2026-12-12" }]), false);
});

test("currency display contract preserves reference dates as date-only strings", () => {
  const result = GetCurrencyDisplayResponse.parse({
    countryCode: "IN",
    currencyCode: "INR",
    rateDate: "2026-12-12",
    rates: [{ sourceCurrency: "USD", rateToLocal: 92.51, rateDate: "2026-12-12" }],
  });
  assert.equal(result.rateDate, "2026-12-12");
  assert.throws(() => GetCurrencyDisplayResponse.parse({
    countryCode: "IN",
    currencyCode: "INR",
    rateDate: "2026-12-12T00:00:00.000Z",
    rates: [],
  }));
});
