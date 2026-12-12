import { Router, type IRouter } from "express";
import { GetCurrencyDisplayResponse } from "@workspace/api-zod";
import {
  countryCodeFromAcceptLanguage,
  createCurrencyConversions,
  getCurrencyForCountry,
  isValidExchangeRateRows,
  normalizeCountryCode,
  type ExchangeRateRow,
} from "../lib/currencyRates";

const router: IRouter = Router();
const RATE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_STALE_RATE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;
const RATE_ENDPOINT = "https://api.frankfurter.dev/v2/rates?base=USD";

let cachedRates: { rows: ExchangeRateRow[]; fetchedAt: number } | null = null;
let rateRequest: Promise<ExchangeRateRow[]> | null = null;
let rateFailureUntil = 0;

async function fetchExchangeRates(): Promise<ExchangeRateRow[]> {
  const response = await fetch(RATE_ENDPOINT, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Exchange-rate service returned ${response.status}`);
  const payload: unknown = await response.json();
  if (!isValidExchangeRateRows(payload)) throw new Error("Exchange-rate service returned an invalid response");

  const rows = payload.filter((row) => row.base.toUpperCase() === "USD" && row.rate > 0);
  if (!rows.some((row) => row.quote.toUpperCase() === "EUR")) {
    throw new Error("Exchange-rate response did not include the expected reference rates");
  }
  return rows;
}

async function getExchangeRates(now = Date.now()): Promise<ExchangeRateRow[]> {
  if (cachedRates && now - cachedRates.fetchedAt < RATE_CACHE_TTL_MS) return cachedRates.rows;
  if (rateRequest) return rateRequest;
  if (now < rateFailureUntil) {
    if (cachedRates && now - cachedRates.fetchedAt < MAX_STALE_RATE_AGE_MS) return cachedRates.rows;
    throw new Error("Currency reference rates are waiting for a retry");
  }

  rateRequest = fetchExchangeRates()
    .then((rows) => {
      cachedRates = { rows, fetchedAt: Date.now() };
      rateFailureUntil = 0;
      return rows;
    })
    .catch((error: unknown) => {
      rateFailureUntil = Date.now() + RATE_FAILURE_COOLDOWN_MS;
      if (cachedRates && now - cachedRates.fetchedAt < MAX_STALE_RATE_AGE_MS) return cachedRates.rows;
      throw error;
    })
    .finally(() => {
      rateRequest = null;
    });

  return rateRequest;
}

router.get("/currency/display", async (req, res): Promise<void> => {
  const countryCode = normalizeCountryCode(req.get("X-Country-Code"))
    ?? countryCodeFromAcceptLanguage(req.get("Accept-Language"));
  const currencyCode = getCurrencyForCountry(countryCode);

  let rates: ExchangeRateRow[] = [];
  try {
    rates = await getExchangeRates();
  } catch (error) {
    req.log.warn({ err: error }, "Currency reference rates are temporarily unavailable");
  }

  const conversions = createCurrencyConversions(currencyCode, rates);
  const localRate = conversions.find((rate) => rate.sourceCurrency === "USD");
  res
    .setHeader("Cache-Control", "private, max-age=1800")
    .vary("X-Country-Code")
    .vary("Accept-Language")
    .json(GetCurrencyDisplayResponse.parse({
      countryCode,
      currencyCode,
      rateDate: localRate?.rateDate ?? null,
      rates: conversions,
    }));
});

export default router;
