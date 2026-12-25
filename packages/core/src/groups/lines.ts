import type { Group, GroupItem, GroupSettings, GroupStatus } from "@novogent/api/schemas/groups";
import type { Nameable } from "@novogent/api/schemas/named-people";
import { MARKED_UNREAD } from "@novogent/api/schemas/seen";

import { readableLine } from "../chat/markdown.ts";
import { addressed, toNames, type Mentionable } from "./mentions.ts";

/** A member's reply that is only "(pass)", or on its way to being one, says nothing. */
export function visibleText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (/^\(?\s*pass\s*\)?\.?$/i.test(trimmed)) return "";
  if ("(pass)".startsWith(trimmed.toLowerCase())) return "";
  return trimmed;
}

/** Who said a group's newest thing, for the screen to put in words. */
export type LastSpeaker =
  /** `id` null is the reader, in a group only they read. */
  | { kind: "person"; id: string | null; name: string }
  | { kind: "bot"; botId: string }
  | { kind: "routine"; name: string };

/** "Nova: Sure, @Ada has it" or "You: …": the newest thing said, with mentions by name. */
export function lastLine(
  items: readonly GroupItem[],
  members: readonly Mentionable[],
): { from: LastSpeaker; text: string } | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!item || (item.kind !== "said" && item.kind !== "reply")) continue;
    const files = item.kind === "said" ? (item.files ?? []) : [];
    const text =
      readableLine(
        toNames(visibleText(item.text), members, item.kind === "said" ? item.people : []),
      ) || files.map((file) => file.name).join(", ");
    if (!text) continue;
    const from: LastSpeaker =
      item.kind === "reply"
        ? { kind: "bot", botId: item.botId }
        : item.from.kind === "routine"
          ? { kind: "routine", name: item.from.name }
          : item.from;
    return { from, text: text.slice(0, 140) };
  }
  return null;
}

/** "Ada", "Ada and Bora", or the first names and how many more: a group without a name. */
export function shownNames(names: readonly string[], most = 3): { names: string[]; more: number } {
  if (names.length <= most) return { names: [...names], more: 0 };
  return { names: names.slice(0, most - 1), more: names.length - (most - 1) };
}

/**
 * Who answers next, for the send button's colour and "To …": the members the draft names in the
 * person's own words, nobody when it names only `people`, else the lead when the group has one,
 * else everyone.
 */
export function nextSpeakers(
  draft: string,
  members: readonly Mentionable[],
  settings: GroupSettings | null,
  people: readonly Nameable[] = [],
): { everyone: boolean; ids: string[] } {
  const asked = addressed(draft, members, people);
  if (!asked.everyone) return asked;
  const saysEveryone = /(?:^|[\s(])@(?:everyone|all)(?![\p{L}\p{N}_-])/iu.test(draft);
  const lead = settings?.answers === "lead" ? settings.lead : null;
  if (!saysEveryone && lead && members.some((member) => member.id === lead))
    return { everyone: false, ids: [lead] };
  return asked;
}

/** A member's live work as the header says it. */
export interface MemberLive {
  botId: string;
  /** A step it runs now. */
  step?: { tool: string; args?: Record<string, string | number | boolean | null>; label?: string };
  /** It writes its reply now. */
  writing: boolean;
}

/** What the group header's live line is about, in the order it wins. */
export type RoomLine =
  | { kind: "stopping" }
  /** A person stopped this member, and its turn has not ended yet. */
  | { kind: "stoppingOne"; botId: string }
  | { kind: "needsOk"; botId: string }
  | { kind: "step"; botId: string; step: NonNullable<MemberLive["step"]> }
  | { kind: "replying"; botId: string }
  | { kind: "thinking"; botId: string }
  | { kind: "talking" }
  | { kind: "to"; botIds: string[] }
  | { kind: "count"; count: number };

/**
 * The header's line: stopping, someone who needs an OK, someone working or replying, the group
 * talking it over, whom the person is addressing, then how many Bots are in the group.
 */
export function roomLine(input: {
  status: GroupStatus | null;
  live: readonly MemberLive[];
  stopping: boolean;
  /** Members the draft addresses by name; empty when it names nobody. */
  addressing: readonly string[];
  memberCount: number;
}): RoomLine {
  const { status } = input;
  if (input.stopping && status?.working) return { kind: "stopping" };
  const approval = status?.approvals[0];
  if (approval) return { kind: "needsOk", botId: approval.botId };
  const running = status?.activity.find((row) => row.state === "running");
  if (running && status?.holds?.some((h) => h.hold === "stop" && h.botId === running.botId))
    return { kind: "stoppingOne", botId: running.botId };
  const live = input.live.find((each) => each.botId === running?.botId) ?? input.live[0];
  if (live?.step) return { kind: "step", botId: live.botId, step: live.step };
  if (live?.writing) return { kind: "replying", botId: live.botId };
  if (running) return { kind: "thinking", botId: running.botId };
  if (status?.working) return { kind: "talking" };
  if (input.addressing.length > 0) return { kind: "to", botIds: [...input.addressing] };
  return { kind: "count", count: input.memberCount };
}

/** A round Hermes paused at its limit, while the person can still let it go on. */
export interface PausedRound {
  id: string;
  discussion: string;
  /** Replies the members gave in that round so far. */
  count: number;
  /** False once every Continue Hermes allows was used. */
  canContinue: boolean;
}

/**
 * The newest paused round that nothing ended since: no Stop, no newer message to its Bots and no
 * Continue after the pause.
 */
export function pausedRound(items: readonly GroupItem[], maxContinues: number): PausedRound | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!item) continue;
    if (item.kind === "said" && item.from.kind === "person" && !item.unasked && !item.joined)
      return null;
    if (item.kind === "note" && (item.note === "stopped" || item.note === "continued")) return null;
    if (item.kind === "note" && item.note === "paused" && item.discussion) {
      const discussion = item.discussion;
      const used = items.filter(
        (each) =>
          each.kind === "note" && each.note === "continued" && each.discussion === discussion,
      ).length;
      return {
        id: item.id,
        discussion,
        count: items.filter((each) => each.kind === "reply" && each.discussion === discussion)
          .length,
        canContinue: used < maxContinues,
      };
    }
  }
  return null;
}

/** Groups by their newest activity, newest first. */
export function groupsByActivity<G extends Pick<Group, "at" | "name">>(groups: readonly G[]): G[] {
  return [...groups].sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
}

/** True when a group moved since the person last looked at it, or they marked it as unread. */
export function groupUnread(
  group: Pick<Group, "seq" | "recent">,
  seen: number | undefined,
): boolean {
  if (seen === MARKED_UNREAD) return true;
  if (seen === undefined) return false;
  // What people say to each other after a Bot's reply does not make that reply read.
  const newest = group.recent.findLast(
    (item) => item.kind !== "said" || !(item.unasked || item.joined),
  );
  return group.seq > seen && newest !== undefined && newest.seq > seen && newest.kind === "reply";
}

/** The newest message in a group's last lines that names the reader; null for none. */
export function namesReader(group: Pick<Group, "recent">, me: string | null): string | null {
  if (me === null) return null;
  const naming = group.recent.findLast(
    (item) => item.kind === "said" && item.people?.some(({ id }) => id === me),
  );
  return naming?.id ?? null;
}
