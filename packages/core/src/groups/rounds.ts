import type { GroupItem } from "@novogent/api/schemas/groups";

import type { TurnGroup } from "../chat/timeline.ts";
import { mentionRanges, type Mentionable } from "./mentions.ts";
import type { RoomEntry } from "./room.ts";

type Section = Extract<RoomEntry, { kind: "section" }>;
type Reply = Extract<GroupItem, { kind: "reply" }>;

/** A group's conversation with its finished rounds put together. */
export type RoomRow =
  | RoomEntry
  /** Replies in which Bots spoke only to each other; `count` is how many. */
  | { kind: "fold"; id: string; botIds: string[]; count: number; entries: RoomEntry[] }
  /** Bots that read a round's messages and said nothing in it. */
  | { kind: "quiet"; id: string; botIds: string[] };

const FENCED = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;
const LINK = /https?:\/\/\S+/g;
const ASKS = /[?？؟]/u;
/** A card or a live page a Bot puts on a line of its own. */
const SHOWS = /^\s*(?:::\w+|MEDIA:)/m;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether the text names one of the people, by the whole name or by its first word. */
function namesPerson(text: string, people: readonly string[]): boolean {
  const words = people.flatMap((name) => {
    const whole = name.trim();
    return [whole, whole.split(/\s+/)[0] ?? ""].filter((word) => word.length > 1);
  });
  return words.some((word) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "iu").test(text),
  );
}

/**
 * Whether a reply is said to other Bots alone: it names one of them, names no person, shows
 * nothing, and asks nothing outside a line that names a Bot. Anything unclear is not.
 */
export function betweenBots(
  reply: Pick<Reply, "botId" | "text">,
  members: readonly Mentionable[],
  people: readonly string[],
): boolean {
  if (SHOWS.test(reply.text)) return false;
  const text = reply.text.replace(FENCED, " ").replace(LINK, " ");
  const toBot = (part: string) =>
    mentionRanges(part, members).some(({ member }) => member && member.id !== reply.botId);
  const toAll = mentionRanges(text, members).some(({ member, ambiguous }) => !member || ambiguous);
  if (toAll || !toBot(text) || namesPerson(text, people)) return false;
  return text.split("\n").every((line) => !ASKS.test(line) || toBot(line));
}

/** A file, a picture or a card, which stays in sight. */
const shows = (group: TurnGroup): boolean => {
  if (group.kind === "text") return Boolean(group.files?.length);
  if (group.kind === "work") return group.images.length > 0;
  return group.kind !== "repeat";
};

/** The replies of ended rounds that can fold, by the id their words have on screen. */
function foldable(
  items: readonly GroupItem[],
  members: readonly Mentionable[],
  people: readonly string[],
): Set<string> {
  const ended = new Set(
    items.flatMap((item) =>
      item.kind === "note" && item.note === "ended" && item.discussion ? [item.discussion] : [],
    ),
  );
  const last = new Map<string, string>();
  for (const item of items)
    if (item.kind === "reply" && item.discussion) last.set(item.discussion, item.id);
  return new Set(
    items.flatMap((item) =>
      item.kind === "reply" &&
      item.discussion &&
      ended.has(item.discussion) &&
      last.get(item.discussion) !== item.id &&
      betweenBots(item, members, people)
        ? [item.id]
        : [],
    ),
  );
}

/** Who passed in each ended round without a word or a failure in it, and what the line stands under. */
function quietRounds(items: readonly GroupItem[]): { under: string; id: string; bots: string[] }[] {
  return items.flatMap((end) => {
    if (end.kind !== "note" || end.note !== "ended" || !end.discussion) return [];
    const { discussion } = end;
    const passed = new Set<string>();
    const others = new Set<string>();
    let under = discussion;
    for (const item of items) {
      if (item.seq > end.seq) break;
      if (item.kind === "said" || item.discussion !== discussion) continue;
      if (item.kind === "reply") {
        others.add(item.botId);
        under = item.id;
      } else if (item.botId) {
        if (item.note === "passed") passed.add(item.botId);
        else others.add(item.botId);
      }
    }
    const bots = [...passed].filter((botId) => !others.has(botId));
    return bots.length > 0 ? [{ under, id: end.id, bots }] : [];
  });
}

const spokenId = (turn: Section["turns"][number]) =>
  turn.groups.findLast((group) => group.kind === "text")?.id;

/**
 * The conversation with each ended round put together: two or more replies in a row in which Bots
 * spoke only to each other are one row, and one line names the Bots that read the round and had
 * nothing to add. `people` are the names of those who read the group.
 */
export function roomRows(
  entries: readonly RoomEntry[],
  items: readonly GroupItem[],
  members: readonly Mentionable[],
  people: readonly string[],
): RoomRow[] {
  const can = foldable(items, members, people);
  const folds = (turn: Section["turns"][number]) =>
    !turn.live && can.has(spokenId(turn) ?? "") && !turn.groups.some(shows);

  // One that would stand alone in a row stays open.
  const folded = new Set<string>();
  let run: string[] = [];
  const close = () => {
    if (run.length > 1) for (const id of run) folded.add(id);
    run = [];
  };
  for (const entry of entries) {
    if (entry.kind === "time") continue;
    if (entry.kind !== "section") close();
    else
      for (const turn of entry.turns) {
        if (folds(turn)) run.push(turn.id);
        else close();
      }
  }
  close();

  const quiet = new Map<string, { id: string; bots: string[] }[]>();
  for (const { under, ...line } of quietRounds(items))
    quiet.set(under, [...(quiet.get(under) ?? []), line]);

  const out: RoomRow[] = [];
  let fold: Extract<RoomRow, { kind: "fold" }> | null = null;
  let times: RoomEntry[] = [];
  const settle = () => {
    fold = null;
    out.push(...times);
    times = [];
  };
  for (const entry of entries) {
    if (entry.kind === "time") {
      if (fold) times.push(entry);
      else out.push(entry);
      continue;
    }
    if (entry.kind !== "section") {
      settle();
      out.push(entry);
    } else {
      let open: Section["turns"] = [];
      const shown = () => {
        if (open.length === 0) return;
        const whole = open.length === entry.turns.length;
        out.push(whole ? entry : { ...entry, id: `${entry.id}-${open[0]?.id}`, turns: open });
        open = [];
      };
      for (const turn of entry.turns) {
        if (!folded.has(turn.id)) {
          settle();
          open.push(turn);
          continue;
        }
        shown();
        if (!fold) {
          fold = { kind: "fold", id: `fold-${turn.id}`, botIds: [], count: 0, entries: [] };
          out.push(fold);
        }
        fold.entries.push(...times);
        times = [];
        const before = fold.entries.at(-1);
        if (before?.kind === "section" && before.botId === entry.botId) before.turns.push(turn);
        else fold.entries.push({ ...entry, id: `${entry.id}-${turn.id}`, turns: [turn] });
        if (!fold.botIds.includes(entry.botId)) fold.botIds.push(entry.botId);
        fold.count += 1;
      }
      shown();
    }
    const said =
      entry.kind === "section" ? entry.turns.map((turn) => spokenId(turn) ?? "") : [entry.id];
    for (const id of said)
      for (const line of quiet.get(id) ?? [])
        out.push({ kind: "quiet", id: `quiet-${line.id}`, botIds: line.bots });
  }
  settle();
  return out;
}
