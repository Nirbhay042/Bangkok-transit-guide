import assert from "node:assert/strict";
import test from "node:test";
import { GetCurrencyDisplayResponse } from "../../../lib/api-zod/src/generated/api.ts";
import {
  countryCodeFromAcceptLanguage,
  createCurrencyConversions,
  getCurrencyForCountry,
  isValidExchangeRateRows,
  normalizeCountryCode,
} from "../src/lib/currencyRates.ts";

test("normalizes only known ISO country codes", () => {
  assert.equal(normalizeCountryCode(" in "), "IN");
  assert.equal(normalizeCountryCode("XX"), null);
  assert.equal(normalizeCountryCode(123), null);
  assert.equal(getCurrencyForCountry("IN"), "INR");
  assert.equal(getCurrencyForCountry(null), "THB");
});

test("uses a region from Accept-Language only when one is explicit", () => {
  assert.equal(countryCodeFromAcceptLanguage("hi-IN,hi;q=0.9,en;q=0.8"), "IN");
  assert.equal(countryCodeFromAcceptLanguage("en-GB,en;q=0.9"), "GB");
  assert.equal(countryCodeFromAcceptLanguage("hi,en;q=0.8"), null);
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
