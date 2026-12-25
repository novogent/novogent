import {
  BROUGHT_LINES_MAX,
  broughtLineSchema,
  hidesSecret,
  maskSecrets,
  plainLine,
  textOfLine,
  type BroughtLine,
} from "@novogent/api/schemas/bring-over";
import type { Weekday, When } from "@novogent/api/schemas/routines";

// Another assistant writes down what it knows about a person as the answer to one question. The
// question fixes the headings, so the answer is read here, and what stands around them is ignored.

/** What the person asks the other assistant. It is English for every person, as code reads the answer. */
export const BRING_OVER_ASK = `I am moving to a new assistant. Write down what you know about me, so that it can read it. Answer with one code block and nothing else, in exactly this form:

# About me
- one fact on each line: who I am, my work, the people around me, my current projects
# How I want work done
- one instruction I gave you on each line: how I like answers, formats, what to check
# Ways of doing a job
## short-name: when to use it
1. the steps of a job you did for me more than once
# Repeating work
- name | when, such as "every Monday at 09:00" | what to do

Keep the four headings in English and write the rest in the language we usually speak. Leave out a heading you have nothing for. Write what I told you or what you saw in our work, and no guesses. Include no passwords, keys, codes or card numbers.`;

type Section = BroughtLine["kind"];

const HEADINGS: Record<Section, readonly string[]> = {
  fact: ["about me", "about you", "memory", "memories", "facts", "hakkımda", "hakkında", "bellek"],
  style: [
    "how i want work done",
    "how you want work done",
    "instructions",
    "preferences",
    "nasıl çalışılmasını istiyorum",
    "talimatlar",
    "tercihler",
  ],
  skill: ["ways of doing a job", "skills", "iş yapma yolları", "beceriler"],
  routine: ["repeating work", "routines", "tekrarlayan işler", "rutinler"],
};

const headingOf = new Map(
  Object.entries(HEADINGS).flatMap(([kind, names]) =>
    names.map((name) => [name, kind as Section] as const),
  ),
);

/** The section a line opens: a Markdown heading, a bold line or a bare name with a colon. */
function sectionOf(line: string): Section | null {
  const found = /^\s{0,3}(#{1,6}\s+|\*\*)?(.+?)(\*\*)?\s*:?\s*(\*\*)?\s*$/.exec(line);
  if (!found || !(found[1] || /:\s*$/.test(line))) return null;
  return headingOf.get((found[2] ?? "").toLowerCase().trim()) ?? null;
}

const FENCE = /^\s*(`{3,}|~{3,})/;

/** The lines from the first known heading on, up to the end of the block that heading stands in. */
function answerIn(text: string): { lines: string[]; around: string[] } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((line) => sectionOf(line) !== null);
  if (start < 0) return { lines: [], around: lines };
  const fences = lines.slice(0, start).flatMap((line) => FENCE.exec(line)?.[1] ?? []);
  const open = fences.length % 2 === 1 ? fences.at(-1) : undefined;
  // A way of doing a job may hold a block of its own, so the answer's block ends at the last fence.
  const end = open ? lines.findLastIndex((line) => line.trim() === open) : -1;
  return end > start
    ? { lines: lines.slice(start, end), around: [] }
    : { lines: lines.slice(start), around: [] };
}

const MARK = /^\s*(?:[-*•+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?/;
const NOTHING = new Set(["none", "n/a", "nothing", "yok", "-"]);

/** One item per list mark or line of its own; an indented line goes on with the item above it. */
function itemsOf(lines: readonly string[]): string[] {
  const items: string[] = [];
  for (const line of lines) {
    const text = line.replace(MARK, "").trim();
    if (!text || FENCE.test(line)) continue;
    const last = items.length - 1;
    if (last >= 0 && /^\s{2,}/.test(line) && !MARK.test(line))
      items[last] = `${items[last]} ${text}`;
    else items.push(text);
  }
  return items.filter((item) => !NOTHING.has(plainLine(item)));
}

const FOLDED: Record<string, string> = { ı: "i", ø: "o", ł: "l", ß: "ss", æ: "ae" };

/** A skill's name in the letters Hermes takes: "Aylık rapor" is `aylik-rapor`. */
function slugOf(text: string, taken: ReadonlySet<string>): string {
  const base =
    text
      .toLowerCase()
      .replace(/[ıøłßæ]/g, (letter) => FOLDED[letter] ?? "")
      .normalize("NFD")
      .replace(/[^a-z0-9]+/g, (between) => (/^\p{M}+$/u.test(between) ? "" : "-"))
      .replace(/^-+|-+$/g, "")
      .slice(0, 50)
      .replace(/-+$/, "") || "way";
  let name = base;
  for (let next = 2; taken.has(name); next++) name = `${base}-${next}`;
  return name;
}

/** "name: when to use it" apart; without a colon the name says both. */
function namedOf(title: string): { name: string; about: string } {
  const at = title.search(/[:|]|\s[-–—]\s/);
  if (at < 1) return { name: title, about: title };
  const about = title
    .slice(at)
    .replace(/^[\s:|–—-]+/, "")
    .trim();
  return { name: title.slice(0, at).trim(), about: about || title };
}

function skillsOf(lines: readonly string[], rest: string[]): BroughtLine[] {
  const taken = new Set<string>();
  const skills: BroughtLine[] = [];
  let open: { title: string; body: string[] } | null = null;
  const close = () => {
    if (!open) return;
    const { title, body } = open;
    open = null;
    const { name, about } = namedOf(title);
    const text = body.join("\n").trim();
    const slug = slugOf(name, taken);
    const read = broughtLineSchema.safeParse({
      kind: "skill",
      name: slug,
      description: about.slice(0, 200),
      body: text,
    });
    if (read.success) {
      taken.add(slug);
      skills.push(read.data);
    } else if (!NOTHING.has(plainLine(title))) rest.push([title, text].filter(Boolean).join("\n"));
  };
  let fenced = false;
  for (const line of lines) {
    if (FENCE.test(line)) fenced = !fenced;
    const title = fenced ? null : /^\s{0,3}#{2,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1];
    if (title) {
      close();
      open = { title: title.replaceAll("**", ""), body: [] };
    } else if (open) open.body.push(line);
    else if (line.trim() && !NOTHING.has(plainLine(line))) rest.push(line.trim());
  }
  close();
  return skills;
}

/** Day names by how they start, in English and Turkish; the longer of two that begin alike first. */
const DAYS: readonly (readonly [string, Weekday])[] = [
  ["sunday", 0],
  ["monday", 1],
  ["tuesday", 2],
  ["wednesday", 3],
  ["thursday", 4],
  ["friday", 5],
  ["saturday", 6],
  ["pazartesi", 1],
  ["salı", 2],
  ["çarşamba", 3],
  ["perşembe", 4],
  ["cumartesi", 6],
  ["cuma", 5],
  ["pazar", 0],
];
const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const WORK_DAYS: Weekday[] = [1, 2, 3, 4, 5];
/** When a routine whose time could not be read would run; the person sees it before they turn it on. */
const UNREAD: When = { kind: "time", hour: 9, minute: 0, days: [1] };

/** The time of day a text names, 09:00 without one. */
function clockIn(text: string): { hour: number; minute: number } {
  const [, h, m = "0", half] =
    /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/.exec(text) ??
    /\b(\d{1,2})()\s*(am|pm)\b/.exec(text) ??
    /\b(?:at|saat)\s+(\d{1,2})\b/.exec(text) ??
    [];
  const minute = Number(m || 0);
  let hour = Number(h ?? 9);
  if (half === "pm" && hour < 12) hour += 12;
  if (half === "am" && hour === 12) hour = 0;
  return h && hour < 24 && minute < 60 ? { hour, minute } : { hour: 9, minute: 0 };
}

/** When a line says its work comes back, or null where it does not say it in words read here. */
export function whenIn(said: string): When | null {
  const text = said.toLowerCase();
  const every = /(?:every|her)\s+(\d{1,3})\s*(minute|hour|dakika|saat)/.exec(text);
  if (every) {
    const minutes = Number(every[1]) * (/^(hour|saat)/.test(every[2] ?? "") ? 60 : 1);
    return minutes >= 1 && minutes <= 7 * 24 * 60 ? { kind: "every", minutes } : null;
  }
  if (/\bhourly\b|every hour|her saat/.test(text)) return { kind: "every", minutes: 60 };
  const clock = clockIn(text);
  if (/\bmonth|her ay|ayın|aylık/.test(text)) {
    if (/last day|son gün/.test(text)) return { kind: "month", day: "last", ...clock };
    const day = Number(
      /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(text)?.[1] ??
        /(?:day|ayın)\s+(\d{1,2})\b/.exec(text)?.[1] ??
        1,
    );
    return day >= 1 && day <= 31 ? { kind: "month", day, ...clock } : null;
  }
  if (/weekdays?\b|working day|hafta içi|iş günü/.test(text))
    return { kind: "time", days: WORK_DAYS, ...clock };
  const days = new Set<Weekday>();
  for (const word of text.split(/[^\p{L}]+/u)) {
    const day = DAYS.find(([name]) => word.startsWith(name))?.[1];
    if (day !== undefined) days.add(day);
  }
  if (days.size > 0) return { kind: "time", days: [...days].sort((a, b) => a - b), ...clock };
  return /\bdaily\b|every (?:day|morning|evening|night)|her (?:gün|sabah|akşam|gece)|günlük/.test(
    text,
  )
    ? { kind: "time", days: EVERY_DAY, ...clock }
    : null;
}

/** One line of repeating work, and whether its time is a stand-in, which then stays in its words. */
function routineOf(item: string): { line: BroughtLine; unread: boolean } | null {
  const parts = item
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  const [name = item, when = item] = parts;
  const time = whenIn(when) ?? whenIn(item);
  const read = broughtLineSchema.safeParse({
    kind: "routine",
    name: name.slice(0, 80),
    when: time ?? UNREAD,
    instruction: parts.length > 2 ? parts.slice(time ? 2 : 1).join(" | ") : item,
  });
  return read.success ? { line: read.data, unread: time === null } : null;
}

/** What an answer held: its lines, and the text that fits no heading. */
export interface Brought {
  lines: BroughtLine[];
  /** Those among them whose time could not be read. */
  unread: BroughtLine[];
  /** Every word that was not placed, "" when all were. */
  rest: string;
}

/** Reads another assistant's answer. Without a heading it knows, all of the text is the rest. */
export function readBrought(text: string): Brought {
  const { lines, around } = answerIn(text);
  if (lines.length === 0) return { lines: [], unread: [], rest: around.join("\n").trim() };
  const held: Record<Section, string[]> = { fact: [], style: [], skill: [], routine: [] };
  const rest: string[] = [];
  let into: string[] | null = null;
  let fenced = false;
  for (const line of lines) {
    const section = sectionOf(line);
    if (FENCE.test(line)) fenced = !fenced;
    if (section) into = held[section];
    // A first-level heading the question did not ask for opens a part nobody can place; in a block
    // of code it is a comment.
    else if (!fenced && /^#\s/.test(line)) into = rest;
    else into?.push(line);
  }
  const found: BroughtLine[] = [];
  const said = new Set<string>();
  const take = (line: BroughtLine | null, item: string) => {
    const key = line && `${line.kind} ${plainLine(textOfLine(line))}`;
    if (key && said.has(key)) return;
    if (!line || found.length >= BROUGHT_LINES_MAX) {
      rest.push(item);
      return;
    }
    if (key) said.add(key);
    found.push(line);
  };
  for (const kind of ["fact", "style"] as const)
    for (const item of itemsOf(held[kind]))
      take(broughtLineSchema.safeParse({ kind, text: item }).data ?? null, item);
  for (const skill of skillsOf(held.skill, rest)) take(skill, textOfLine(skill));
  const unread: BroughtLine[] = [];
  for (const item of itemsOf(held.routine)) {
    const read = routineOf(item);
    take(read?.line ?? null, item);
    if (read?.unread) unread.push(read.line);
  }
  return { lines: found, unread, rest: rest.join("\n").trim() };
}

/** A block of code, or a command, in the steps of a job. */
const RUNS_CODE =
  /^\s*(`{3,}|~{3,})\s*(?:ba|z)?(?:sh|shell|python|py|js|javascript|ts|ruby|powershell)\b|\b(?:curl|wget|sudo|chmod|pip3? install|npm (?:i|install|run)|npx|bash|python3?|node|rm -\w+)\s+\S/im;

/**
 * Why a line has no tick: it runs code, comes back by itself, comes back at a time nobody could
 * read, is known already, or was sent in a try whose answer got lost.
 */
export type Unticked = "code" | "repeats" | "time" | "known" | "lost";

/** One line of the review as it first stands, before what is remembered already is known. */
export const untickedAtFirst = (line: BroughtLine): Unticked | null =>
  line.kind === "routine"
    ? "repeats"
    : line.kind === "skill" && RUNS_CODE.test(line.body)
      ? "code"
      : null;

/** The lines a person may keep, and those left out for a key in them, with it covered. */
export function withoutSecrets(lines: readonly BroughtLine[]): {
  lines: BroughtLine[];
  withheld: string[];
} {
  const kept = lines.filter((line) => !hidesSecret(line));
  const withheld = lines
    .filter(hidesSecret)
    .map((line) => (line.kind === "skill" ? line.name : maskSecrets(textOfLine(line))));
  return { lines: kept, withheld };
}
