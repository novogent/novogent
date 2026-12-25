import type { GroupItem, GroupStatus } from "@novogent/api/schemas/groups";

import { nextSpeakers } from "./lines.ts";
import type { Mentionable } from "./mentions.ts";

/** A member's part in the running round, as a person can change it. */
export interface MemberTurn {
  botId: string;
  /** `stopping`: a person stopped it and its turn has not ended yet. */
  state: "working" | "stopping" | "waiting" | "skipping";
}

/**
 * The members that work in the running round or still wait for their turn in it, the working ones
 * first. Hermes lists only the turn it runs and the next one it booked, so who else waits is read
 * from the message the round answers: whoever it asks and who said nothing to it yet.
 */
export function memberTurns(
  items: readonly GroupItem[],
  status: GroupStatus | null,
  members: readonly Mentionable[],
): MemberTurn[] {
  if (!status?.working) return [];
  const held = (botId: string, hold: "stop" | "skip" | "quiet") =>
    status.holds?.some((each) => each.botId === botId && each.hold === hold) ?? false;
  const running = status.activity.filter((row) => row.state !== "queued").map((row) => row.botId);
  const waiting = new Set(
    status.activity.filter((row) => row.state === "queued").map((row) => row.botId),
  );
  const start = items.findLastIndex(
    (item) => item.kind === "said" && !item.unasked && !item.joined,
  );
  const message = items[start];
  // Hermes picks who answers each message in an `auto` group, so nobody is known to wait there.
  if (message?.kind === "said" && status.settings.answers !== "auto") {
    const had = new Set(
      items.slice(start + 1).flatMap((item) => {
        if (item.kind === "reply") return [item.botId];
        const ends = item.kind === "note" && item.note !== "quieted" && item.note !== "unquieted";
        return ends && item.botId ? [item.botId] : [];
      }),
    );
    for (const id of nextSpeakers(message.text, members, status.settings, message.people).ids)
      if (!had.has(id)) waiting.add(id);
  }
  return [
    ...running.map((botId) => ({
      botId,
      state: held(botId, "stop") ? ("stopping" as const) : ("working" as const),
    })),
    ...[...waiting]
      .filter((botId) => !running.includes(botId) && !held(botId, "quiet"))
      .map((botId) => ({
        botId,
        state: held(botId, "skip") ? ("skipping" as const) : ("waiting" as const),
      })),
  ];
}
