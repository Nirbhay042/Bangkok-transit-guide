import {
  convertMinorCurrencyAmount,
  normalizeCurrencyCode,
  type ExchangeRateRow,
} from "./currencyRates.ts";

export const PREMIUM_PASS_INR_PRICES_MINOR = { 7: 9900, 14: 14900 } as const;
export type PremiumPassPricingDuration = keyof typeof PREMIUM_PASS_INR_PRICES_MINOR;

export type PremiumPassPriceOffer = {
  planName: string;
  planDescription: string;
  amountMinor: number;
  currency: string;
  durationDays: PremiumPassPricingDuration;
};

export function createIndiaPremiumPassOffers(
  base: { planName: string } | null,
): PremiumPassPriceOffer[] {
  if (!base) return [];
  return ([7, 14] as const).map((durationDays) => {
    const durationName = /\b\d+[- ]Day\b/iu.test(base.planName)
      ? base.planName.replace(/\b\d+[- ]Day\b/iu, `${durationDays}-Day`)
      : `${base.planName} ${durationDays}-Day Pass`.slice(0, 120);
    return {
      planName: durationName,
      planDescription: `One-time Premium access for ${durationDays} days. No automatic renewal.`,
      amountMinor: PREMIUM_PASS_INR_PRICES_MINOR[durationDays],
      currency: "INR",
      durationDays,
    };
  });
}

export function convertPremiumPassOffer(
  offer: PremiumPassPriceOffer,
  targetCurrencyInput: unknown,
  rows: ExchangeRateRow[],
): { offer: PremiumPassPriceOffer; rateDate: string | null } | null {
  const targetCurrency = normalizeCurrencyCode(targetCurrencyInput);
  if (!targetCurrency) return null;

  const conversion = offer.currency === targetCurrency
    ? { amountMinor: offer.amountMinor, rateDate: null }
    : convertMinorCurrencyAmount(offer.amountMinor, offer.currency, targetCurrency, rows);
  if (!conversion) return null;

  return {
    offer: {
      ...offer,
      amountMinor: conversion.amountMinor,
      currency: targetCurrency,
    },
    rateDate: conversion.rateDate,
  };
}

export function convertPremiumPassOffers(
  offers: PremiumPassPriceOffer[],
  targetCurrency: unknown,
  rows: ExchangeRateRow[],
): { offers: PremiumPassPriceOffer[]; rateDate: string | null } {
  const localized: PremiumPassPriceOffer[] = [];
  let rateDate: string | null = null;
  for (const offer of offers) {
    const converted = convertPremiumPassOffer(offer, targetCurrency, rows);
    if (!converted) continue;
    localized.push(converted.offer);
    rateDate ??= converted.rateDate;
  }
  return { offers: localized, rateDate };
}
