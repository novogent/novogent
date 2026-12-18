import type { AppRouterClient } from "@novogent/api/routers/index";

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
 * When a postponed card comes back, in the person's own time zone: in an hour, this evening (until
 * an hour before it), tomorrow morning, and next Monday morning.
 */
export function postponeChoices(now: Date): { choice: PostponeChoice; until: number }[] {
  const at = (days: number, hour: number) => {
    const day = new Date(now);
    day.setDate(day.getDate() + days);
    day.setHours(hour, 0, 0, 0);
    return day.getTime();
  };
  const untilMonday = (8 - now.getDay()) % 7 || 7;
  return [
    { choice: "hour" as const, until: now.getTime() + 3_600_000 },
    ...(now.getHours() < EVENING_HOUR - 1
      ? [{ choice: "evening" as const, until: at(0, EVENING_HOUR) }]
      : []),
    { choice: "tomorrow" as const, until: at(1, MORNING_HOUR) },
    { choice: "nextWeek" as const, until: at(untilMonday, MORNING_HOUR) },
  ];
}

/** Whether a deadline has passed, falls due within a day, or is further out. */
export function deadlineState(dueAt: number, now: number): "overdue" | "soon" | "later" {
  if (dueAt <= now) return "overdue";
  return dueAt - now <= 86_400_000 ? "soon" : "later";
}
