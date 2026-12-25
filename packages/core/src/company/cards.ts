import type { AppRouterClient } from "@novogent/api/routers/index";

import { addDays, dayKey, dayStart, wallClock, weekdayOf } from "../reader-clock.ts";
import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever a Bot raises a card or a person handles one. */
export function useCardTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "cards", onChange });
}

export type PostponeChoice = "hour" | "evening" | "tomorrow" | "nextWeek";

/** The evening a card comes back to, and the hour after which "this evening" is no longer offered. */
const EVENING_HOUR = 18;
const MORNING_HOUR = 9;

/**
 * When what waits comes back, in the person's own time zone: in an hour, this evening (until an hour
 * before it), tomorrow morning, and next Monday morning; only those before `closes`, when it is due.
 */
export function postponeChoices(
  now: number,
  closes: number | null = null,
): { choice: PostponeChoice; until: number }[] {
  const today = dayKey(now);
  const at = (days: number, hour: number) => dayStart(addDays(today, days), undefined, hour);
  const untilMonday = (8 - weekdayOf(today)) % 7 || 7;
  return [
    { choice: "hour" as const, until: now + 3_600_000 },
    ...(wallClock(now).h < EVENING_HOUR - 1
      ? [{ choice: "evening" as const, until: at(0, EVENING_HOUR) }]
      : []),
    { choice: "tomorrow" as const, until: at(1, MORNING_HOUR) },
    { choice: "nextWeek" as const, until: at(untilMonday, MORNING_HOUR) },
  ].filter(({ until }) => closes === null || closes <= now || until < closes);
}

/** Whether a deadline has passed, falls due within a day, or is further out. */
export function deadlineState(dueAt: number, now: number): "overdue" | "soon" | "later" {
  if (dueAt <= now) return "overdue";
  return dueAt - now <= 86_400_000 ? "soon" : "later";
}
