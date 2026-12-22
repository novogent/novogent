import { dateFormat } from "@novogent/core";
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
    const percent = new Intl.NumberFormat(language, { style: "percent" });
    const day = dateFormat(language, { day: "numeric", month: "short", timeZone: "UTC" });
    return {
      cost: (value: number) => (value > 0 && value < 1 ? cents : dollars).format(value),
      count: (value: number) => compact.format(value),
      /** A whole percent in the person's language, such as 25 as "25%". */
      percent: (value: number) => percent.format(value / 100),
      // Hermes names a day by the server's local date, which stays that date for every reader.
      day: (value: string) => day.format(Date.parse(`${value}T12:00:00Z`)),
    };
  }, [language]);
}
