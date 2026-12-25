import {
  escapeRegex,
  EVERYONE_WORDS,
  namedRanges,
  opensWord,
  QUOTED,
  type Nameable,
} from "@novogent/api/schemas/named-people";

/**
 * Mentions in a group. People write a Bot's name ("@Nova"); Hermes routes a group's message on the
 * handles it was made with ("@nova"). The picker uses handles when names collide.
 * Only the person's own words address anyone: a quoted line or
 * code names a Bot without asking it. An e-mail address or an unknown "@word" stays as written.
 */

/** A group member as a message can name it: the Bot, its name now, and its handle in the group. */
export interface Mentionable {
  id: string;
  name: string;
  handle: string;
}

/** A name shared by several members cannot be sent until the person picks a handle. */
export interface MentionRange<M extends Mentionable = Mentionable> {
  start: number;
  end: number;
  member?: M;
  ambiguous?: true;
}

interface Matcher {
  pattern: RegExp | null;
  /** A null index marks a word owned by more than one member. */
  byWord: Map<string, number | null>;
  labels: Map<string, string>;
}

// Built once per member list: a thread's text is scanned on every streamed word.
const matchers = new WeakMap<readonly Mentionable[], Matcher>();

function matcher(members: readonly Mentionable[]): Matcher {
  const known = matchers.get(members);
  if (known) return known;
  const byWord = new Map<string, number | null>();
  const handles = new Map<string, number | null>();
  const add = (map: Map<string, number | null>, word: string, index: number) => {
    const key = word.toLowerCase();
    map.set(key, map.has(key) ? null : index);
  };
  members.forEach((member, index) => {
    add(byWord, member.name, index);
    add(handles, member.handle, index);
  });
  const labels = new Map<string, string>();
  members.forEach((member, index) => {
    const key = member.name.toLowerCase();
    const distinct =
      byWord.get(key) === index &&
      !EVERYONE_WORDS.includes(key) &&
      (!handles.has(key) || handles.get(key) === index);
    labels.set(member.id, distinct ? member.name : member.handle);
  });
  // A stored handle must still address the same member after someone else adopts that name.
  for (const [handle, index] of handles) byWord.set(handle, index);
  // Longest first, so "@Research Desk" wins over "@Research".
  const words = [...new Set([...byWord.keys(), ...EVERYONE_WORDS])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const pattern = words.length
    ? new RegExp(`@(${words.map(escapeRegex).join("|")})(?![\\p{L}\\p{N}_-])`, "giu")
    : null;
  const made = { pattern, byWord, labels };
  matchers.set(members, made);
  return made;
}

/** The text with whoever of `people` it names blotted out, every other character in its place. */
export function withoutPeople(
  text: string,
  people: readonly Nameable[],
  members: readonly Mentionable[],
): string {
  const bots = members.flatMap(({ name, handle }) => [name, handle]);
  let out = text;
  for (const { start, end } of namedRanges(text, people, bots))
    out = out.slice(0, start) + "\uFFFC".repeat(end - start) + out.slice(end);
  return out;
}

/**
 * Every mention of a member, or of everyone, in reading order. "@Ada Kaya" is no mention of the Bot
 * Ada where Ada Kaya is one of the `people` the text may name.
 */
export function mentionRanges<M extends Mentionable>(
  whole: string,
  members: readonly M[],
  people: readonly Nameable[] = [],
): MentionRange<M>[] {
  const text = people.length > 0 ? withoutPeople(whole, people, members) : whole;
  if (!text.includes("@")) return [];
  const { pattern, byWord } = matcher(members);
  if (!pattern) return [];
  const out: MentionRange<M>[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    if (!opensWord(start > 0 ? text[start - 1] : undefined)) continue;
    const word = (match[1] ?? "").toLowerCase();
    const everyone = EVERYONE_WORDS.includes(word);
    const index = everyone ? undefined : byWord.get(word);
    if (index === null) {
      out.push({ start, end: start + match[0].length, ambiguous: true });
      continue;
    }
    const member = index === undefined ? undefined : members[index];
    if (!everyone && !member) continue;
    out.push({ start, end: start + match[0].length, ...(member ? { member } : {}) });
  }
  return out;
}

function replaceRanges(
  text: string,
  ranges: MentionRange[],
  replace: (range: MentionRange) => string,
): string {
  let out = "";
  let at = 0;
  for (const range of ranges) {
    out += text.slice(at, range.start) + replace(range);
    at = range.end;
  }
  return out + text.slice(at);
}

/** "@Nova, thoughts?" becomes "@nova, thoughts?". */
export function toHandles(
  text: string,
  members: readonly Mentionable[],
  people: readonly Nameable[] = [],
): string | null {
  const ranges = mentionRanges(text, members, people);
  if (ranges.some((range) => range.ambiguous)) return null;
  return replaceRanges(text, ranges, (range) =>
    range.member ? `@${range.member.handle}` : text.slice(range.start, range.end).toLowerCase(),
  );
}

/** What the picker inserts and a reopened message can address again. */
export function mentionWord(member: Mentionable, members: readonly Mentionable[]): string {
  return matcher(members).labels.get(member.id) ?? member.handle;
}

/** "@nova, thoughts?" becomes "@Nova, thoughts?". */
export function toNames(
  text: string,
  members: readonly Mentionable[],
  people: readonly Nameable[] = [],
): string {
  return replaceRanges(text, mentionRanges(text, members, people), (range) =>
    range.member ? `@${mentionWord(range.member, members)}` : text.slice(range.start, range.end),
  );
}

/** "Ask @Nova about it" becomes "Ask Nova about it": a passage that names without asking. */
export function unmention(text: string, members: readonly Mentionable[]): string {
  return replaceRanges(text, mentionRanges(text, members), (range) =>
    text.slice(range.start + 1, range.end),
  );
}

/** The words Hermes routes a message on: "@" and a handle-like token, anywhere in the text. */
const ROUTED = /@([A-Za-z0-9][A-Za-z0-9._:-]*)/g;

/** A quoted passage as Hermes must read it: no "@" left before a word it would route on. */
function quiet(text: string, members: readonly Mentionable[]): string {
  const routed = new Set([...EVERYONE_WORDS, ...members.map((m) => m.handle.toLowerCase())]);
  return text.replace(ROUTED, (whole, token: string) =>
    routed.has(token.toLowerCase()) ? token : whole,
  );
}

/**
 * The text a group receives: mentions in the person's own words become handles, and quoted lines
 * and code lose their "@", so Hermes routes the message only to whom the person asks.
 */
export function outgoingText(
  text: string,
  members: readonly Mentionable[],
  people: readonly Nameable[] = [],
): string | null {
  let out = "";
  let at = 0;
  for (const match of text.matchAll(QUOTED)) {
    const own = toHandles(text.slice(at, match.index), members, people);
    if (own === null) return null;
    out += own + quiet(unmention(match[0], members), members);
    at = match.index + match[0].length;
  }
  const tail = toHandles(text.slice(at), members, people);
  return tail === null ? null : out + tail;
}

/**
 * Who a message asks: the members it names in the person's own words, nobody when it names only
 * `people`, or everyone.
 */
export function addressed(
  text: string,
  members: readonly Mentionable[],
  people: readonly Nameable[] = [],
): { everyone: boolean; ids: string[] } {
  const own = text.replace(QUOTED, " ");
  const ranges = mentionRanges(own, members, people);
  if (ranges.some((range) => range.ambiguous)) return { everyone: false, ids: [] };
  if (ranges.length === 0 && people.length > 0 && withoutPeople(own, people, members) !== own)
    return { everyone: false, ids: [] };
  if (ranges.length === 0 || ranges.some((range) => !range.member))
    return { everyone: true, ids: members.map((member) => member.id) };
  const named = new Set(ranges.flatMap((range) => (range.member ? [range.member.id] : [])));
  return { everyone: false, ids: members.filter((m) => named.has(m.id)).map((m) => m.id) };
}

/** The "@que" being typed right before the caret, if any. */
export function activeMention(
  text: string,
  caret: number,
): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const found = /(?:^|[\s([{"'“‘«—–])@([\p{L}\p{N}_-]{0,32})$/u.exec(before);
  if (!found) return null;
  const query = found[1] ?? "";
  return { start: caret - query.length - 1, query };
}

/** A choice of the "@" picker: everyone, or one member. */
export type MentionOption<M extends Mentionable = Mentionable> =
  | { kind: "everyone" }
  | { kind: "member"; member: M };

/** A name as the picker compares it: without case and accents. */
export const foldName = (text: string): string =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/ı/g, "i");

/** The picker's choices for what is typed after "@": everyone first, then the matching members. */
export function mentionOptions<M extends Mentionable>(
  query: string,
  members: readonly M[],
): MentionOption<M>[] {
  const typed = foldName(query);
  const matches = (words: string[]) => words.some((word) => foldName(word).startsWith(typed));
  const everyone = !typed || EVERYONE_WORDS.some((word) => word.startsWith(typed));
  const found = members.filter(
    (member) =>
      matches([member.name, member.handle]) ||
      (typed.length > 1 && foldName(member.name).includes(typed)),
  );
  return [
    ...(everyone ? [{ kind: "everyone" as const }] : []),
    ...found.map((member) => ({ kind: "member" as const, member })),
  ];
}

/** The text with the typed "@que" replaced by the chosen name, and where the caret goes next. */
export function insertMention(
  text: string,
  at: { start: number; caret: number },
  word: string,
): { text: string; caret: number } {
  const after = text.slice(at.caret);
  const inserted = `@${word}${after.startsWith(" ") ? "" : " "}`;
  return {
    text: text.slice(0, at.start) + inserted + after,
    caret: at.start + inserted.length + (after.startsWith(" ") ? 1 : 0),
  };
}
