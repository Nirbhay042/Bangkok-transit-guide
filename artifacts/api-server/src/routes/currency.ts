import { Router, type IRouter } from "express";
import { GetCurrencyDisplayResponse } from "@workspace/api-zod";
import {
  createCurrencyConversions,
  getCurrencyForCountry,
  resolveVisitorCountry,
  type ExchangeRateRow,
} from "../lib/currencyRates";
import { getExchangeRates } from "../lib/currencyRateProvider";

const router: IRouter = Router();

router.get("/currency/display", async (req, res): Promise<void> => {
  const countryCode = resolveVisitorCountry(
    req.get("X-Country-Code"),
    req.get("X-Client-Timezone"),
  );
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
    .vary("X-Client-Timezone")
    .json(GetCurrencyDisplayResponse.parse({
      countryCode,
      currencyCode,
      rateDate: localRate?.rateDate ?? null,
      rates: conversions,
    }));
});

export default router;
