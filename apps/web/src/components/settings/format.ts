import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";

/** Byte sizes and times as the reader's language writes them ("17,3 GB", "17:00", "Sal"). */
export function useFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  return useMemo(() => {
    const gb = new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "gigabyte",
      maximumFractionDigits: 1,
    });
    const mb = new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "megabyte",
      maximumFractionDigits: 0,
    });
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
    const time = dateFormat(locale, { hour: "numeric", minute: "2-digit" });
    const weekday = dateFormat(locale, { weekday: "short" });
    const day = dateFormat(locale, { month: "short", day: "numeric" });
    return {
      /** Bytes as gigabytes, or megabytes under one gigabyte. */
      bytes: (bytes: number) =>
        bytes >= 1e9 ? gb.format(bytes / 1e9) : mb.format(Math.max(0, bytes) / 1e6),
      megabytes: (value: number) => (value >= 1000 ? gb.format(value / 1000) : mb.format(value)),
      percent: (fraction: number) => percent.format(fraction),
      time: (at: Date) => time.format(at),
      weekday: (at: Date) => weekday.format(at),
      day: (at: Date) => day.format(at),
    };
  }, [locale]);
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
