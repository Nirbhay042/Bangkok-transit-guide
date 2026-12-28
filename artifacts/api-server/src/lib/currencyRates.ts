import countryToCurrency from "country-to-currency";
import { getTimeZones } from "@vvo/tzdb";

export type ExchangeRateRow = {
  base: string;
  quote: string;
  rate: number;
  date: string;
};

export type CurrencyConversion = {
  sourceCurrency: string;
  rateToLocal: number;
  rateDate: string | null;
};

const countryCodes = new Set(Object.keys(countryToCurrency));
const supportedCurrencies = new Set<string>(Object.values(countryToCurrency));
const countryByTimeZone = new Map<string, string>(
  getTimeZones().flatMap(({ countryCode, group, name }) =>
    [...new Set([name, ...group])].map((timeZone) => [timeZone, countryCode] as const),
  ),
);

export function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return countryCodes.has(code) ? code : null;
}

export function countryCodeFromTimeZone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const timeZone = value.trim();
  if (!timeZone) return null;
  return normalizeCountryCode(countryByTimeZone.get(timeZone));
}

export function resolveVisitorCountry(countryHeader: unknown, timeZone: unknown): string | null {
  return normalizeCountryCode(countryHeader) ?? countryCodeFromTimeZone(timeZone);
}

export function getCurrencyForCountry(countryCode: string | null): string {
  if (!countryCode) return "THB";
  return countryToCurrency[countryCode as keyof typeof countryToCurrency] ?? "THB";
}

export function normalizeCurrencyCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) && supportedCurrencies.has(code) ? code : null;
}

export function convertMinorCurrencyAmount(
  amountMinor: number,
  sourceCurrency: string,
  targetCurrency: string,
  rows: ExchangeRateRow[],
): { amountMinor: number; rateDate: string | null } | null {
  const source = normalizeCurrencyCode(sourceCurrency);
  const target = normalizeCurrencyCode(targetCurrency);
  if (!source || !target || !Number.isSafeInteger(amountMinor) || amountMinor < 1) return null;

  const sourceExponent = currencyMinorUnitExponent(source);
  const targetExponent = currencyMinorUnitExponent(target);
  if (sourceExponent === null || targetExponent === null) return null;
  if (source === target) return { amountMinor, rateDate: null };

  const targetConversion = createCurrencyConversions(target, rows);
  const sourceRate = targetConversion.find((conversion) => conversion.sourceCurrency === source);
  if (!sourceRate || !Number.isFinite(sourceRate.rateToLocal) || sourceRate.rateToLocal <= 0) return null;

  const convertedMinor = (amountMinor / (10 ** sourceExponent)) * sourceRate.rateToLocal * (10 ** targetExponent);
  if (!Number.isFinite(convertedMinor) || convertedMinor < 1 || convertedMinor > Number.MAX_SAFE_INTEGER) return null;

  // Razorpay expects the last subunit digit to be zero for currencies with three decimals.
  const roundedMinor = targetExponent === 3
    ? Math.round(Math.round(convertedMinor) / 10) * 10
    : Math.round(convertedMinor);
  return Number.isSafeInteger(roundedMinor) && roundedMinor > 0
    ? { amountMinor: roundedMinor, rateDate: sourceRate.rateDate }
    : null;
}

export function isSupportedCurrencyCode(value: unknown): value is string {
  return normalizeCurrencyCode(value) !== null;
}

function currencyMinorUnitExponent(currency: string): number | null {
  try {
    const exponent = new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits;
    return typeof exponent === "number" && Number.isInteger(exponent) && exponent >= 0 && exponent <= 3
      ? exponent
      : null;
  } catch {
    return null;
  }
}

export function createCurrencyConversions(
  targetCurrency: string,
  rows: ExchangeRateRow[],
): CurrencyConversion[] {
  const normalizedTarget = targetCurrency.trim().toUpperCase();
  const ratesFromUsd = new Map<string, ExchangeRateRow>();

  for (const row of rows) {
    if (
      row.base.trim().toUpperCase() === "USD"
      && /^[A-Z]{3}$/.test(row.quote)
      && Number.isFinite(row.rate)
      && row.rate > 0
      && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
      && supportedCurrencies.has(row.quote)
    ) {
      ratesFromUsd.set(row.quote, row);
    }
  }

  const targetRate = normalizedTarget === "USD" ? 1 : ratesFromUsd.get(normalizedTarget)?.rate;
  if (!targetRate) {
    return normalizedTarget ? [{
      sourceCurrency: normalizedTarget,
      rateToLocal: 1,
      rateDate: null,
    }] : [];
  }

  const targetDate = ratesFromUsd.get(normalizedTarget)?.date ?? null;
  const conversions: CurrencyConversion[] = [{
    sourceCurrency: normalizedTarget,
    rateToLocal: 1,
    rateDate: targetDate,
  }];

  for (const sourceCurrency of supportedCurrencies) {
    if (sourceCurrency === normalizedTarget) continue;
    const sourceRate = sourceCurrency === "USD" ? 1 : ratesFromUsd.get(sourceCurrency)?.rate;
    if (!sourceRate) continue;

    const sourceDate = sourceCurrency === "USD" ? targetDate : ratesFromUsd.get(sourceCurrency)?.date ?? null;
    const rateDate = sourceDate && targetDate
      ? (sourceDate < targetDate ? sourceDate : targetDate)
      : sourceDate ?? targetDate;
    conversions.push({
      sourceCurrency,
      rateToLocal: targetRate / sourceRate,
      rateDate,
    });
  }

  return conversions;
}

export function isValidExchangeRateRows(value: unknown): value is ExchangeRateRow[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every((row) => (
    typeof row === "object"
    && row !== null
    && "base" in row
    && typeof row.base === "string"
    && "quote" in row
    && typeof row.quote === "string"
    && "rate" in row
    && typeof row.rate === "number"
    && "date" in row
    && typeof row.date === "string"
  ));
}
