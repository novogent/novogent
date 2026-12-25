import { companyMain } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import type { Ask } from "@novogent/api/schemas/chat";
import type {
  CallerRosterBot,
  RosterActivity,
  RosterBot,
  RosterWork,
  Section,
} from "@novogent/api/schemas/roster";
import { LOOSE_PLACE, PINNED_PLACE } from "@novogent/api/schemas/section-id";
import type { Group } from "@novogent/api/schemas/groups";

import { readableLine } from "./chat/markdown.ts";
import { dayKey, daysApart, wallClock } from "./reader-clock.ts";

/** What a Bot's face shows on the roster. */
export type RosterFace = "idle" | "thinking" | "working" | "waiting" | "done" | "offline";

/** How long a finished reply keeps the face smiling before it rests. */
export const DONE_MS = 1_600;

/** From this many Bots on, the roster suggests sorting them into sections. */
export const SORT_SUGGESTION_AT = 7;

/** What a Bot waits on the person for, for the screen to put in words. */
export type AskNeed =
  | { kind: "approval"; detail: string | null }
  | { kind: "question"; detail: string | null }
  | { kind: "secret"; detail: string | null }
  | { kind: "password"; detail: string | null }
  | { kind: "code"; detail: string | null }
  | { kind: "login"; detail: string | null };

/** What a roster row's second line says, for the screen to put in words. */
export type RosterSubtitle =
  | { kind: "activity"; activity: RosterActivity }
  /** At work on something other than its Bot Chat: a routine run, a task, a group, another app. */
  | { kind: "elsewhere"; work: RosterWork }
  | { kind: "ask"; need: AskNeed; ask: Ask }
  | { kind: "message"; text: string }
  /** A usage limit stopped the newest reply, and the Bot goes on with it at `at` (ms). */
  | { kind: "carriesOn"; at: number }
  /** The newest reply did not finish. */
  | { kind: "failed" }
  | { kind: "role"; text: string }
  | { kind: "main" }
  | { kind: "empty" }
  | { kind: "unreachable" };

/** Work in one of the reader's own topics. */
export type TopicWork = Extract<RosterWork, { kind: "chat" }> & { topic: string };

/** The reader's topics in which the Bot waits for their answer. */
export const waitingTopics = (work: readonly RosterWork[]): TopicWork[] =>
  work.filter(
    (each): each is TopicWork => each.kind === "chat" && each.topic !== undefined && each.waiting,
  );

/** The topics of the Bot `botId` that wait for the reader's answer, by id. */
export const topicsWaiting = (rows: readonly RosterRow[], botId: string): ReadonlySet<string> =>
  new Set(
    waitingTopics(rows.find((row) => row.id === botId)?.now.work ?? []).map(({ topic }) => topic),
  );

/** What a Bot is doing now, item by item, for the panel its face opens. */
export interface RosterNow {
  /** In its Bot Chat: the first thing it needs from the person, or what its running reply does. */
  chat:
    | { kind: "ask"; need: AskNeed; more: number }
    | { kind: "activity"; activity: RosterActivity }
    | null;
  /** Its work outside the Bot Chat. */
  work: RosterWork[];
}

/** One Bot as a roster row shows it. */
export interface RosterRow {
  id: string;
  bot: Bot;
  face: RosterFace;
  subtitle: RosterSubtitle;
  now: RosterNow;
  /** When its Bot Chat last moved (ms), or null before the first message. */
  at: number | null;
  /** A person stopped the newest reply: it may show as unread, but no note tells of it. */
  stopped: boolean;
  /** At work or waiting: the row keeps its place and its activity replaces the unread dot. */
  busy: boolean;
  unread: boolean;
  sectionId: string | null;
  /** What the person may do with the Bot. */
  can: CallerRosterBot["can"];
}

/** The company's main Bot, when the person sees it. */
export function mainRosterRow(rows: readonly RosterRow[]): RosterRow | null {
  const main = companyMain(rows.map((row) => row.bot));
  return rows.find((row) => row.bot === main) ?? null;
}

/**
 * The Bot a person's home opens on: the one they chose, else the company's main Bot, else the only
 * one they may talk to. With several and no choice made it is null, and the home asks.
 */
export function homeRosterRow(
  rows: readonly RosterRow[],
  primaryId: string | null,
): RosterRow | null {
  const open = rows.filter((row) => row.can.message);
  return (
    open.find((row) => row.id === primaryId) ??
    mainRosterRow(open) ??
    (open.length === 1 ? (open[0] ?? null) : null)
  );
}

const clean = (value: string | undefined | null) => {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text : null;
};

/** The words an ask carries about what it needs, without the secret values themselves. */
export function askNeed(ask: Ask): AskNeed {
  switch (ask.kind) {
    case "approval":
      return {
        kind: "approval",
        detail: clean(ask.description) ?? clean(ask.command) ?? clean(ask.label) ?? clean(ask.host),
      };
    case "question":
      return { kind: "question", detail: clean(ask.questions[0]?.text) };
    case "secret":
      return { kind: "secret", detail: clean(ask.prompt) ?? clean(ask.name) };
    case "password":
      return { kind: "password", detail: clean(ask.detail) };
    case "code":
      return { kind: "code", detail: clean(ask.hint) ?? clean(ask.site) };
    case "login":
      return { kind: "login", detail: clean(ask.site) };
  }
}

/**
 * The face from what the server knows: the Bot Chat's live view first (its asks, then its running
 * reply), then the Bot's other work as Hermes lists it, then a recent finish. The asks of the Bot
 * Chat and of the person's own topics wait for them; work elsewhere held by a question waits for
 * whoever runs it there.
 */
export function faceOf(entry: RosterBot, doneUntil: number | undefined, now: number): RosterFace {
  if (!entry.reachable) return "offline";
  if (entry.live.asks.length > 0 || waitingTopics(entry.elsewhere).length > 0) return "waiting";
  if (entry.live.running) return entry.live.activity?.kind === "thinking" ? "thinking" : "working";
  if (entry.elsewhere.length > 0) return "working";
  if (doneUntil !== undefined && doneUntil > now) return "done";
  return "idle";
}

/**
 * The first of Novogent's reviews running now (the weekly or nightly review, the morning brief),
 * with the Bot running it, for a line that says a report is being written.
 */
export function runningReview(
  rows: readonly Pick<RosterRow, "bot" | "now">[],
): { bot: Bot; review: NonNullable<Extract<RosterWork, { kind: "routine" }>["review"]> } | null {
  for (const row of rows)
    for (const work of row.now.work)
      if (work.kind === "routine" && work.review) return { bot: row.bot, review: work.review };
  return null;
}

/** The second line: live work beats a request beats the last message beats the Bot's role. */
export function subtitleOf(
  entry: RosterBot & Pick<CallerRosterBot, "carriesOnAt">,
): RosterSubtitle {
  if (!entry.reachable) return { kind: "unreachable" };
  const ask = entry.live.asks[0];
  if (ask) return { kind: "ask", need: askNeed(ask), ask };
  const asking = waitingTopics(entry.elsewhere).at(0);
  if (asking) return { kind: "elsewhere", work: asking };
  if (entry.live.running)
    return { kind: "activity", activity: entry.live.activity ?? { kind: "thinking" } };
  const work = entry.elsewhere[0];
  if (work) return { kind: "elsewhere", work };
  if (entry.carriesOnAt !== undefined) return { kind: "carriesOn", at: entry.carriesOnAt };
  if (entry.last?.failed) return { kind: "failed" };
  // The stored preview is the start of the Markdown the Bot wrote; the row shows its words.
  const message = clean(entry.last ? readableLine(entry.last.text) : null);
  if (message) return { kind: "message", text: message };
  const role = clean(entry.bot.description);
  if (role) return { kind: "role", text: role };
  return entry.bot.isDefault ? { kind: "main" } : { kind: "empty" };
}

/** Everything the Bot is doing now; nothing is known about a Bot that cannot be reached. */
export function nowOf(entry: RosterBot): RosterNow {
  if (!entry.reachable) return { chat: null, work: [] };
  const [ask, ...more] = entry.live.asks;
  const chat: RosterNow["chat"] = ask
    ? { kind: "ask", need: askNeed(ask), more: more.length }
    : entry.live.running
      ? { kind: "activity", activity: entry.live.activity ?? { kind: "thinking" } }
      : null;
  return { chat, work: entry.elsewhere };
}

const BUSY_FACES: ReadonlySet<RosterFace> = new Set(["thinking", "working", "waiting"]);

/**
 * Where each Bot stood when it last came to rest (ms). A Bot at work keeps that place until it
 * replies, because Hermes stamps its chat with every step of a turn.
 */
export type RestedAt = Record<string, number>;

/** When the person last looked at each Bot Chat, in the chat's own time (ms). */
export type SeenMarks = Record<string, number>;

export interface RosterRowsInput {
  bots: CallerRosterBot[];
  /** The Bot the person chose for their home. */
  primaryId: string | null;
  rested: RestedAt;
  seen: SeenMarks;
  doneUntil: Record<string, number>;
  /** The Bot whose chat is on screen: it is never unread. */
  viewing: string | null;
  now: number;
}

/**
 * The roster's rows: the Bot the person chose first, else the main Bot, where people bring the work
 * nobody keeps, then the newest conversation first; a Bot at work keeps its place until it replies. Returns the rows and where
 * each Bot rests now.
 */
export function rosterRows(input: RosterRowsInput): { rows: RosterRow[]; rested: RestedAt } {
  const rested: RestedAt = {};
  const placed = input.bots.map((entry) => {
    const face = faceOf(entry, input.doneUntil[entry.bot.id], input.now);
    const busy = BUSY_FACES.has(face);
    const at = entry.last?.at ?? null;
    const before = input.rested[entry.bot.id];
    // 0 is a Bot whose last message was not read yet: no place to keep.
    const place = busy && before ? before : (at ?? 0);
    rested[entry.bot.id] = place;
    const seen = input.seen[entry.bot.id];
    const unread =
      !busy && input.viewing !== entry.bot.id && at !== null && seen !== undefined && at > seen;
    const row: RosterRow = {
      id: entry.bot.id,
      bot: entry.bot,
      face,
      subtitle: subtitleOf(entry),
      now: nowOf(entry),
      at,
      stopped: entry.last?.stopped === true,
      busy,
      unread,
      sectionId: entry.sectionId,
      can: entry.can,
    };
    return { row, place };
  });
  const chosen = placed.some(({ row }) => row.id === input.primaryId);
  const leads = ({ row }: { row: RosterRow }) =>
    Number(chosen ? row.id === input.primaryId : row.bot.isDefault);
  placed.sort(
    (a, b) =>
      leads(b) - leads(a) || b.place - a.place || a.row.bot.name.localeCompare(b.row.bot.name),
  );
  return { rows: placed.map((each) => each.row), rested };
}

/**
 * Seen marks for Bots met for the first time: what they already said is not new to the person.
 * Returns null when nothing changed.
 */
export function welcomeBots(seen: SeenMarks, bots: RosterBot[]): SeenMarks | null {
  let next: SeenMarks | null = null;
  for (const entry of bots) {
    if (seen[entry.bot.id] !== undefined) continue;
    next ??= { ...seen };
    next[entry.bot.id] = entry.last?.at ?? 0;
  }
  return next;
}

/** How many seen marks a device keeps; older ones read as seen anyway. */
const MAX_SEEN = 400;

/** The person looked at a Bot Chat that had last moved at `at`. Returns null when nothing changed. */
export function markSeen(seen: SeenMarks, botId: string, at: number): SeenMarks | null {
  if ((seen[botId] ?? -1) >= at) return null;
  let entries = Object.entries({ ...seen, [botId]: at });
  if (entries.length > MAX_SEEN) entries = entries.sort((a, b) => b[1] - a[1]).slice(0, MAX_SEEN);
  return Object.fromEntries(entries);
}

/** Reads stored numbers by key, dropping anything malformed. */
export function readMarks(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** A group chat as a roster row: its members' faces, its name, its last line and its time. */
export interface GroupRosterRow {
  id: string;
  group: Group;
  face: "idle" | "working" | "waiting";
  /** When the group last moved (ms). */
  at: number;
  unread: boolean;
}

/** A group's roster row from its state on the server and what this device saw of it. */
export function groupRosterRow(group: Group, unread: boolean): GroupRosterRow {
  return {
    id: group.id,
    group,
    face: group.waiting ? "waiting" : group.working ? "working" : "idle",
    at: group.at,
    unread,
  };
}

/** One line inside a roster block: a Bot, a group chat, or the hint inside an empty section. */
export type RosterLine =
  | { kind: "row"; row: RosterRow; sectionId: string | null }
  | { kind: "group"; row: GroupRosterRow }
  | { kind: "empty"; sectionId: string };

export { LOOSE_PLACE, PINNED_PLACE } from "@novogent/api/schemas/section-id";

/**
 * A block of the roster: the pinned chats, a section, or the Bots on no section with the group
 * chats (`section` null for the first and the last). A header folds it; the Bots on no section
 * have one only under another block.
 */
export interface RosterBlock {
  /** The section's id, `LOOSE_PLACE` or `PINNED_PLACE`. */
  id: string;
  section: Section | null;
  header: boolean;
  /** Its Bots, for the faces a folded header shows. */
  members: RosterRow[];
  folded: boolean;
  unread: number;
  /**
   * Its place in the whole order, where the Bots on no section count as one place; null for the
   * pinned chats, which stay first.
   */
  place: number | null;
  lines: RosterLine[];
}

export interface RosterBlocksInput {
  rows: RosterRow[];
  groups: GroupRosterRow[];
  sections: Section[];
  /** How many sections come before the Bots on no section. */
  looseAt: number;
  /** Folded sections, `LOOSE_PLACE` for the Bots on no section and `PINNED_PLACE` for the pinned. */
  folded: ReadonlySet<string>;
  /** The Bots and groups the person pinned, in their order; an id no longer here is skipped. */
  pinned?: readonly string[];
  /** The open Bot and group: a folded block still shows them, so the person never loses their place. */
  selectedId: string | null;
  selectedGroup?: string | null;
}

/**
 * The roster in blocks, in the person's order. The Bots on no section take the group chats among
 * them, newest activity first: each group goes above the first such Bot whose chat moved before
 * it. With nothing in it, that block is left out but keeps its place in the order. A pinned chat
 * shows in the first block alone, not in its section too.
 */
export function rosterBlocks(all: RosterBlocksInput): RosterBlock[] {
  const top = pinnedBlock(all);
  const held = new Set(all.pinned);
  const input = top
    ? {
        ...all,
        rows: all.rows.filter((row) => !held.has(row.id)),
        groups: all.groups.filter((group) => !held.has(group.id)),
      }
    : all;
  const listed = new Set(input.sections.map((section) => section.id));
  const placeOf = (row: RosterRow) =>
    row.sectionId && listed.has(row.sectionId) ? row.sectionId : null;
  const looseAt = Math.min(Math.max(0, input.looseAt), input.sections.length);

  const blocks: RosterBlock[] = input.sections.map((section, index) => {
    const members = input.rows.filter((row) => placeOf(row) === section.id);
    const folded = input.folded.has(section.id);
    const lines: RosterLine[] = members
      .filter((row) => !folded || row.id === input.selectedId)
      .map((row) => ({ kind: "row", row, sectionId: section.id }));
    // A section whose Bots are all pinned is not an empty one.
    const empty = !all.rows.some((row) => placeOf(row) === section.id);
    if (empty && !folded) lines.push({ kind: "empty", sectionId: section.id });
    return {
      id: section.id,
      section,
      header: true,
      members,
      folded,
      unread: members.filter((row) => row.unread).length,
      place: index < looseAt ? index : index + 1,
      lines,
    };
  });

  const members = input.rows.filter((row) => placeOf(row) === null);
  if (top) blocks.unshift(top);
  if (members.length === 0 && input.groups.length === 0) return blocks;
  const header = looseAt > 0 || top !== null;
  const folded = header && input.folded.has(LOOSE_PLACE);
  const lines = looseLines(members, input.groups).filter(
    (line) =>
      !folded ||
      (line.kind === "row" && line.row.id === input.selectedId) ||
      (line.kind === "group" && line.row.id === input.selectedGroup),
  );
  blocks.splice(looseAt + (top ? 1 : 0), 0, {
    id: LOOSE_PLACE,
    section: null,
    header,
    members,
    folded,
    unread:
      members.filter((row) => row.unread).length +
      input.groups.filter((group) => group.unread).length,
    place: looseAt,
    lines,
  });
  return blocks;
}

/** The pinned chats in the order they were pinned; null while none of them is here. */
function pinnedBlock(input: RosterBlocksInput): RosterBlock | null {
  const lines = (input.pinned ?? []).flatMap((id): RosterLine[] => {
    const row = input.rows.find((each) => each.id === id);
    if (row) return [{ kind: "row", row, sectionId: row.sectionId ?? null }];
    const group = input.groups.find((each) => each.id === id);
    return group ? [{ kind: "group", row: group }] : [];
  });
  if (lines.length === 0) return null;
  const folded = input.folded.has(PINNED_PLACE);
  return {
    id: PINNED_PLACE,
    section: null,
    header: true,
    members: lines.flatMap((line) => (line.kind === "row" ? [line.row] : [])),
    folded,
    unread: lines.filter((line) => line.kind !== "empty" && line.row.unread).length,
    place: null,
    lines: lines.filter(
      (line) =>
        !folded ||
        (line.kind === "row" && line.row.id === input.selectedId) ||
        (line.kind === "group" && line.row.id === input.selectedGroup),
    ),
  };
}

function looseLines(rows: RosterRow[], groups: GroupRosterRow[]): RosterLine[] {
  const queue = [...groups].sort((a, b) => b.at - a.at);
  let next = 0;
  const out: RosterLine[] = [];
  for (const row of rows) {
    for (; next < queue.length; next += 1) {
      const group = queue[next];
      if (!group || group.at <= (row.at ?? 0)) break;
      out.push({ kind: "group", row: group });
    }
    out.push({ kind: "row", row, sectionId: null });
  }
  for (const group of queue.slice(next)) out.push({ kind: "group", row: group });
  return out;
}

/**
 * The sections in a person's order, and how many come before the Bots on no section. Sections the
 * order does not name follow in the order they were made; ids of deleted sections are skipped.
 */
export function orderSections(
  sections: Section[],
  order: readonly string[],
): { sections: Section[]; looseAt: number } {
  const byId = new Map(sections.map((section) => [section.id, section]));
  const placed: Section[] = [];
  let looseAt: number | null = null;
  for (const id of order) {
    if (id === LOOSE_PLACE) {
      looseAt ??= placed.length;
      continue;
    }
    const section = byId.get(id);
    if (!section || placed.includes(section)) continue;
    placed.push(section);
  }
  const rest = sections.filter((section) => !placed.includes(section));
  return { sections: [...placed, ...rest], looseAt: looseAt ?? 0 };
}

/**
 * The order after a section, or the Bots on no section (`LOOSE_PLACE`), moves to place `to` of the
 * whole order, where the Bots on no section count as one place.
 */
export function movePlace(
  ordered: { sections: Section[]; looseAt: number },
  id: string,
  to: number,
): string[] {
  const places = ordered.sections.map((section) => section.id);
  places.splice(Math.min(Math.max(0, ordered.looseAt), places.length), 0, LOOSE_PLACE);
  const at = places.indexOf(id);
  if (at < 0) return places;
  places.splice(at, 1);
  places.splice(Math.min(Math.max(0, to), places.length), 0, id);
  return places;
}

/** The Bots as the roster shows them, top to bottom, for walking and numbering them by keyboard. */
export function blockRows(blocks: RosterBlock[]): RosterRow[] {
  return blocks.flatMap((block) =>
    block.lines.flatMap((line) => (line.kind === "row" ? [line.row] : [])),
  );
}

/** Which rows the roster shows: every one, those at work, or those waiting for the person. */
export type RosterFilter = "all" | "working" | "waiting";

const FILTER_FACES: Record<Exclude<RosterFilter, "all">, ReadonlySet<RosterFace>> = {
  working: new Set(["thinking", "working"]),
  waiting: new Set(["waiting"]),
};

/** Whether a Bot or group chat whose face shows `face` stays under the filter. */
export function keptBy(filter: RosterFilter, face: RosterFace): boolean {
  return filter === "all" || FILTER_FACES[filter].has(face);
}

/** How many rows each filter keeps, Bots and group chats together, for the filter's counts. */
export function filterCounts(
  rows: readonly RosterRow[],
  groups: readonly GroupRosterRow[],
): Record<RosterFilter, number> {
  const faces = [...rows, ...groups].map((row) => row.face);
  return {
    all: faces.length,
    working: faces.filter((face) => keptBy("working", face)).length,
    waiting: faces.filter((face) => keptBy("waiting", face)).length,
  };
}

/**
 * The Bots and group chats a filter keeps, in the roster's order and flat: sections and their folds
 * step aside, so a folded section hides nothing the filter keeps.
 */
export function filteredLines(input: RosterBlocksInput, filter: RosterFilter): RosterLine[] {
  return rosterBlocks({ ...input, folded: new Set() })
    .flatMap((block) => block.lines)
    .filter((line) => line.kind !== "empty" && keptBy(filter, line.row.face));
}

/** A Bot that waits on the person, for the "Waiting for you" cards. */
export interface WaitingCard {
  bot: Bot;
  need: AskNeed;
  /** What the Bot Chat asks, answered where the card shows. */
  ask: Ask;
}

export function waitingCards(rows: RosterRow[]): WaitingCard[] {
  return rows.flatMap((row) =>
    row.face === "waiting" && row.subtitle.kind === "ask"
      ? [{ bot: row.bot, need: row.subtitle.need, ask: row.subtitle.ask }]
      : [],
  );
}

/** The gentle next step the roster offers under its rows, if any. */
export type RosterSuggestion = "another" | "sort";

export function suggestionFor(input: {
  bots: number;
  sections: number;
  canSort: boolean;
  canMake: boolean;
  dismissed: ReadonlySet<RosterSuggestion>;
}): RosterSuggestion | null {
  if (input.bots === 1 && input.canMake && !input.dismissed.has("another")) return "another";
  if (
    input.bots >= SORT_SUGGESTION_AT &&
    input.sections === 0 &&
    input.canSort &&
    !input.dismissed.has("sort")
  )
    return "sort";
  return null;
}

/** A time as a messaging app's list says it, for the screen to put in words. */
export type RelativeTime =
  | { unit: "now" }
  | { unit: "minutes"; count: number }
  | { unit: "hours"; count: number }
  | { unit: "yesterday" }
  | { unit: "weekday"; at: number }
  | { unit: "date"; at: number; withYear: boolean };

/** "now", minutes, hours within the day, yesterday, a weekday within the week, then a date. */
export function relativeTime(at: number, now: number): RelativeTime {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return { unit: "now" };
  if (minutes < 60) return { unit: "minutes", count: minutes };
  const days = daysApart(dayKey(at), dayKey(now));
  if (days <= 0) return { unit: "hours", count: Math.floor(minutes / 60) };
  if (days === 1) return { unit: "yesterday" };
  if (days < 7) return { unit: "weekday", at };
  return {
    unit: "date",
    at,
    withYear: wallClock(at).y !== wallClock(now).y,
  };
}

/** The Bot before or after the current one in roster order, for walking the list by keyboard. */
export function neighbourBot(
  rows: RosterRow[],
  currentId: string | null,
  step: -1 | 1,
): string | null {
  if (rows.length === 0) return null;
  const at = currentId ? rows.findIndex((row) => row.id === currentId) : -1;
  if (at < 0) return (step > 0 ? rows[0] : rows.at(-1))?.id ?? null;
  return rows[at + step]?.id ?? null;
}
