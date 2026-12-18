import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";

/** Money, tokens and days in the person's language; a cost under a dollar keeps four places. */
export function useNumbers() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const dollars = new Intl.NumberFormat(language, { style: "currency", currency: "USD" });
    const cents = new Intl.NumberFormat(language, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 4,
    });
    const compact = new Intl.NumberFormat(language, {
      notation: "compact",
      maximumFractionDigits: 1,
    });
    const day = new Intl.DateTimeFormat(language, { day: "numeric", month: "short" });
    return {
      cost: (value: number) => (value > 0 && value < 1 ? cents : dollars).format(value),
      count: (value: number) => compact.format(value),
      // Hermes names a day by the server's local date; noon keeps it on that date everywhere.
      day: (value: string) => day.format(new Date(`${value}T12:00:00`)),
    };
  }, [language]);
}
