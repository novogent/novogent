import type { LaterMessage } from "@novogent/api/schemas/later";

import { postponeChoices } from "../company/cards.ts";

/** When a message can go besides a time of one's own: this evening, tomorrow or on Monday morning. */
export function laterChoices(
  now: number,
): { choice: "evening" | "tomorrow" | "nextWeek"; at: number }[] {
  return postponeChoices(now).flatMap(({ choice, until }) =>
    choice === "hour" ? [] : [{ choice, at: until }],
  );
}

/** What a chat shows of the person's messages for later, in the order they came or will go. */
export function splitLater(
  messages: readonly LaterMessage[],
  chat?: string,
): {
  waiting: LaterMessage[];
  /** They wait for their stopped Bot rather than for a time. */
  held: LaterMessage[];
  late: LaterMessage[];
  unsent: LaterMessage[];
} {
  const here = messages.filter((message) => chat === undefined || message.chat === chat);
  return {
    waiting: here.filter(({ state }) => state === "waiting" || state === "sending"),
    held: here.filter(({ state }) => state === "held"),
    late: here.filter(({ state }) => state === "late"),
    unsent: here.filter(({ state }) => state === "unsent"),
  };
}
