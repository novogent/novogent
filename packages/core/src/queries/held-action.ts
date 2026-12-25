import type { DecisionView } from "@novogent/api/schemas/company";
import {
  heldActionOf,
  type HeldAction,
  type HeldTime,
  type MoreArgument,
} from "@novogent/api/schemas/held-action";
import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";

import { addDays, dateFormat } from "../index.ts";

type Invitation = Extract<HeldAction, { kind: "invitation" }>;

/** The held send of a draft as the thing it makes; null for another decision or an unknown call. */
export const drawnAction = (view: Pick<DecisionView, "kind" | "data">): HeldAction | null =>
  view.kind === "draft" ? heldActionOf(view.data) : null;

/** Every person the draft and the copies answered with it go to. */
export const goesTo = (view: Pick<DecisionView, "copies">, action: HeldAction): string[] =>
  view.copies
    ? view.copies.map(({ to }) => to)
    : action.kind === "mail" || action.kind === "message"
      ? action.to
      : [];

/** Whether the call holds more than the draft's text says, which then has to be shown beside it. */
export const hidesArguments = (view: Pick<DecisionView, "kind" | "data" | "detail">): boolean =>
  view.kind === "draft" &&
  view.data?.tool !== "terminal" &&
  heldActionOf(view.data) === null &&
  !view.detail?.startsWith("{");

/** The words a drawn send needs in the person's language, its times on the reader's clock. */
export function useHeldActionWords() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const moments = dateFormat(language, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
    // A whole day is the same day on every clock.
    const days = dateFormat(language, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
    const one = (time: HeldTime) =>
      "at" in time
        ? moments.format(time.at)
        : "day" in time
          ? days.format(noon(time.day))
          : t("company.decisions.held.asWritten", { time: time.text });
    return {
      when: ({ start, end }: Invitation): string => {
        if (!end) return one(start);
        if ("at" in start && "at" in end && end.at >= start.at)
          return moments.formatRange(start.at, end.at);
        if ("day" in start && "day" in end) {
          // Calendars name the day after the last one as the end of whole days.
          const last = addDays(end.day, -1);
          return last > start.day
            ? days.formatRange(noon(start.day), noon(last))
            : days.format(noon(start.day));
        }
        return `${one(start)} – ${one(end)}`;
      },
      tells: ({ tells }: Invitation): string =>
        t(`company.decisions.held.tells.${tells ?? "unknown"}`),
      calendar: (name: string): string =>
        name === "primary" ? t("company.decisions.held.mainCalendar") : name,
      value: ({ value }: MoreArgument): string =>
        typeof value === "string" ? value : t(`company.decisions.held.${value ? "yes" : "no"}`),
    };
  }, [t, language]);
}
