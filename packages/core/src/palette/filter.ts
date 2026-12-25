import type { RosterSearchInput } from "@novogent/api/schemas/roster";

import { addDays, dayKey, dayStart } from "../reader-clock.ts";
import { spanDays } from "../routines/calendar.ts";

/** The periods the search offers; `days` runs from one day to another, both included. */
export const PALETTE_PERIODS = ["any", "week", "month", "days"] as const;
export type PalettePeriod = (typeof PALETTE_PERIODS)[number];

/** Which messages the search is for: who wrote them, with which Bot, and when. */
export interface PaletteFilter {
  by: "me" | "bots" | null;
  botId: string | null;
  period: PalettePeriod;
  /** The chosen days (`YYYY-MM-DD`), used while `period` is `days`. */
  from: string;
  to: string;
}

/** No filter; the days a person starts choosing from are the last thirty. */
export function openPaletteFilter(now: number): PaletteFilter {
  const today = dayKey(now);
  return { by: null, botId: null, period: "any", from: addDays(today, -30), to: today };
}

export const paletteFiltered = (filter: PaletteFilter): boolean =>
  filter.by !== null || filter.botId !== null || filter.period !== "any";

/** The filter with a chosen day, the other one moved along when the two would cross. */
export function withFilterDay(
  filter: PaletteFilter,
  end: "from" | "to",
  day: string,
): PaletteFilter {
  if (end === "from") return { ...filter, from: day, to: day > filter.to ? day : filter.to };
  return { ...filter, to: day, from: day < filter.from ? day : filter.from };
}

/** What the server is asked, on the reader's clock and with their language's first day of the week. */
export function paletteSearchInput(
  query: string,
  filter: PaletteFilter,
  now: number,
  locale: string,
): RosterSearchInput {
  const today = dayKey(now);
  const span = (): Pick<RosterSearchInput, "after" | "before"> => {
    switch (filter.period) {
      case "any":
        return {};
      case "week":
        return { after: spanDays(today, "week", locale)[0]?.start ?? dayStart(today) };
      case "month":
        return { after: dayStart(`${today.slice(0, 7)}-01`) };
      case "days":
        return { after: dayStart(filter.from), before: dayStart(addDays(filter.to, 1)) };
    }
  };
  return {
    query,
    ...(filter.by ? { by: filter.by } : {}),
    ...(filter.botId ? { botId: filter.botId } : {}),
    ...span(),
  };
}
