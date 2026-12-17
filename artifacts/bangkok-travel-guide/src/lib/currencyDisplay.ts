import { useCallback, useMemo } from "react";
import {
  getGetCurrencyDisplayQueryKey,
  useGetCurrencyDisplay,
  type CurrencyDisplay,
} from "@workspace/api-client-react";
import { useLanguage } from "../i18n/LanguageProvider";

type FormatOptions = {
  maximumFractionDigits?: number;
  minimumFractionDigits?: number;
};

export function parseCurrencyAmount(
  value: string,
  fallbackCurrency = "THB",
): { amount: number; currency: string } | null {
  const normalized = value.trim().replace(/,/g, "");
  const currencyMatch = normalized.match(/^(USD|THB|INR|CAD|AUD|EUR|GBP|JPY|CNY|SGD|MYR|IDR|KRW|VND|PHP|NZD|CHF|AED|SAR)\s*/i);
  const symbolMatch = normalized.match(/^(₹|฿|US\$|C\$|A\$|\$|€|£|¥)\s*/);
  const number = normalized.replace(/^(?:(?:USD|THB|INR|CAD|AUD|EUR|GBP|JPY|CNY|SGD|MYR|IDR|KRW|VND|PHP|NZD|CHF|AED|SAR)\s*|₹|฿|US\$|C\$|A\$|\$|€|£|¥)\s*/i, "")
    .match(/^-?\d+(?:\.\d+)?/);
  if (!number) return null;
  const amount = Number(number[0]);
  if (!Number.isFinite(amount)) return null;

  const currency = currencyMatch?.[1]?.toUpperCase()
    ?? (symbolMatch
      ? (symbolMatch[1] === "₹" ? "INR"
        : symbolMatch[1] === "฿" ? "THB"
          : symbolMatch[1] === "€" ? "EUR"
            : symbolMatch[1] === "£" ? "GBP"
              : symbolMatch[1] === "¥" ? "JPY"
                : symbolMatch[1] === "C$" ? "CAD"
                  : symbolMatch[1] === "A$" ? "AUD"
                    : "USD")
      : fallbackCurrency);
  return { amount, currency: currency || fallbackCurrency };
}

function currencyNumberFormat(
  amount: number,
  currency: string,
  locale: string,
  options: FormatOptions = {},
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      ...(options.maximumFractionDigits !== undefined
        ? { maximumFractionDigits: options.maximumFractionDigits }
        : {}),
      ...(options.minimumFractionDigits !== undefined
        ? { minimumFractionDigits: options.minimumFractionDigits }
        : {}),
    }).format(amount);
  } catch {
    return `${currency} ${new Intl.NumberFormat(locale, {
      maximumFractionDigits: options.maximumFractionDigits ?? 2,
    }).format(amount)}`;
  }
}

export function useLocalCurrency(enabled = true) {
  const { locale } = useLanguage();
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return "";
    }
  }, []);
  const queryKey = useMemo(
    () => [...getGetCurrencyDisplayQueryKey(), timeZone],
    [timeZone],
  );
  const query = useGetCurrencyDisplay({
    query: {
      enabled,
      queryKey,
      staleTime: 6 * 60 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    request: timeZone ? { headers: { "X-Client-Timezone": timeZone } } : undefined,
  });
  const display = query.data;
  const rates = useMemo(
    () => new Map(display?.rates.map((rate) => [rate.sourceCurrency, rate]) ?? []),
    [display?.rates],
  );
  const currencyCode = display?.currencyCode ?? "THB";

  const convert = useCallback((amount: number, sourceCurrency: string): number | null => {
    if (!display || !Number.isFinite(amount)) return null;
    const source = sourceCurrency.trim().toUpperCase();
    const rate = source === currencyCode ? 1 : rates.get(source)?.rateToLocal;
    return rate && Number.isFinite(rate) ? amount * rate : null;
  }, [currencyCode, display, rates]);

  const format = useCallback((
    amount: number | null | undefined,
    sourceCurrency: string,
    options: FormatOptions = {},
  ): string | null => {
    if (amount === null || amount === undefined) return null;
    const converted = convert(amount, sourceCurrency);
    if (converted === null) return null;
    const formatted = currencyNumberFormat(converted, currencyCode, locale, options);
    return sourceCurrency.trim().toUpperCase() === currencyCode ? formatted : `≈ ${formatted}`;
  }, [convert, currencyCode, locale]);

  const formatInCurrency = useCallback((
    amountInLocal: number | null | undefined,
    targetCurrency: string,
    options: FormatOptions = {},
  ): string | null => {
    if (amountInLocal === null || amountInLocal === undefined || !display) return null;
    const target = targetCurrency.trim().toUpperCase();
    const targetRateToLocal = target === currencyCode ? 1 : rates.get(target)?.rateToLocal;
    if (!targetRateToLocal || !Number.isFinite(targetRateToLocal)) return null;
    const converted = amountInLocal / targetRateToLocal;
    const formatted = currencyNumberFormat(converted, target, locale, options);
    return target === currencyCode ? formatted : `≈ ${formatted}`;
  }, [currencyCode, display, locale, rates]);

  const currencySymbol = useMemo(() => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency: currencyCode })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? currencyCode;
    } catch {
      return currencyCode;
    }
  }, [currencyCode, locale]);

  return {
    ...query,
    display: display as CurrencyDisplay | undefined,
    countryCode: display?.countryCode ?? null,
    currencyCode,
    currencySymbol,
    convert,
    format,
    formatInCurrency,
    isReady: Boolean(display),
    usdRateDate: rates.get("USD")?.rateDate ?? null,
  };
}
