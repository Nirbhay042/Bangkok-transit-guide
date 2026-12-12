import { parseCurrencyAmount, useLocalCurrency } from "../lib/currencyDisplay";
import { getStaticTranslation, useLanguage } from "../i18n/LanguageProvider";

export function LocalHotelPrice({
  value,
  fallbackCurrency = "THB",
  unavailableText = "Price unavailable in local currency",
}: {
  value: string;
  fallbackCurrency?: string;
  unavailableText?: string;
}) {
  const { locale } = useLanguage();
  const currency = useLocalCurrency();
  const parsed = parseCurrencyAmount(value, fallbackCurrency);
  if (!parsed) return <>{value}</>;
  return <>{currency.format(parsed.amount, parsed.currency) ?? getStaticTranslation(locale, unavailableText)}</>;
}
