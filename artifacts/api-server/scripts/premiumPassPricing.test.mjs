import assert from "node:assert/strict";
import test from "node:test";

const {
  convertPremiumPassOffers,
  createIndiaPremiumPassOffers,
  PREMIUM_PASS_INR_PRICES_MINOR,
} = await import("../src/lib/premiumPassPricing.ts");

const referenceRates = [
  { base: "USD", quote: "EUR", rate: 0.92, date: "2026-12-12" },
  { base: "USD", quote: "INR", rate: 84, date: "2026-12-12" },
  { base: "USD", quote: "CNY", rate: 7.2, date: "2026-12-12" },
  { base: "USD", quote: "RUB", rate: 100, date: "2026-12-12" },
  { base: "USD", quote: "VND", rate: 25400, date: "2026-12-12" },
  { base: "USD", quote: "KRW", rate: 1400, date: "2026-12-12" },
  { base: "USD", quote: "TWD", rate: 32, date: "2026-12-12" },
  { base: "USD", quote: "IDR", rate: 16000, date: "2026-12-12" },
  { base: "USD", quote: "JPY", rate: 150, date: "2026-12-12" },
  { base: "USD", quote: "GBP", rate: 0.79, date: "2026-12-12" },
  { base: "USD", quote: "THB", rate: 35, date: "2026-12-12" },
];

test("Premium passes use ₹99 for seven days and ₹149 for fourteen days", () => {
  const offers = createIndiaPremiumPassOffers({ planName: "Bangkok Transit Guide Premium 7-Day Pass" });
  assert.deepEqual(
    offers.map(({ durationDays, amountMinor, currency, planName }) => ({ durationDays, amountMinor, currency, planName })),
    [
      { durationDays: 7, amountMinor: 9900, currency: "INR", planName: "Bangkok Transit Guide Premium 7-Day Pass" },
      { durationDays: 14, amountMinor: 14900, currency: "INR", planName: "Bangkok Transit Guide Premium 14-Day Pass" },
    ],
  );
  assert.deepEqual(PREMIUM_PASS_INR_PRICES_MINOR, { 7: 9900, 14: 14900 });
});

test("local offers preserve both durations and charge in the selected currency", () => {
  const baseOffers = createIndiaPremiumPassOffers({ planName: "Bangkok Transit Guide Premium Pass" });
  for (const currency of ["CNY", "INR", "RUB", "VND", "KRW", "TWD", "IDR", "JPY", "GBP", "EUR", "THB", "USD"]) {
    const local = convertPremiumPassOffers(baseOffers, currency, referenceRates);
    assert.equal(local.offers.length, 2, `${currency} should receive both duration options`);
    assert.deepEqual(local.offers.map((offer) => offer.durationDays), [7, 14]);
    assert.ok(local.offers.every((offer) => offer.currency === currency && offer.amountMinor > 0));
  }
});

test("local pricing fails closed when a reference rate is missing", () => {
  const baseOffers = createIndiaPremiumPassOffers({ planName: "Bangkok Transit Guide Premium Pass" });
  const local = convertPremiumPassOffers(baseOffers, "VND", referenceRates.filter((rate) => rate.quote !== "VND"));
  assert.deepEqual(local, { offers: [], rateDate: null });
});
