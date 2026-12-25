import { createHash } from "node:crypto";

import type { templates } from "@novogent/hermes";

import {
  PRIVATE_KINDS,
  type PrivateChoice,
  type PrivateCount,
  type PrivateFind,
  type PrivateKind,
} from "../schemas/templates";
import { holdsKey, keysIn } from "./keys";

// What a Bot's texts say that its owner may not want in a shared copy: keys, addresses, phone
// numbers, folders and the names this workspace knows. Plain patterns, never a model, so the same
// text always gives the same finds. Only the copy is changed.

/** The names to look for, as the workspace has them. */
export interface KnownNames {
  people: readonly string[];
  customers: readonly string[];
}

interface Span {
  kind: PrivateKind;
  start: number;
  end: number;
}

/** One text of the template: where it is and what it says. */
interface Part {
  file: number;
  /** The keys that lead to it inside a JSON file; null for a file that is the text itself. */
  at: readonly (string | number)[] | null;
  text: string;
  /** Where only a real key counts. */
  skip: { start: number; end: number } | null;
}

const EMAIL =
  /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,6}\p{L}{2,24}(?![\p{L}\p{N}])/gu;
/** Addresses that belong to nobody, and file names such as `icon@2x.png`. */
const NOBODYS =
  /^(?:git|no-?reply)@|@(?:.+\.)?(?:example\.(?:com|org|net)|\p{L}+\.(?:example|test|invalid))$|\.(?:png|jpe?g|gif|svg|webp|ico|css|js|ts|json|md)$/iu;

const PHONES = [
  // A country code, then 7 to 14 more digits.
  /(?<![\w+/=%.-])(?:\+|00)[1-9](?:[ .()-]{0,2}\d){7,14}(?!\w|[.-]\d)/g,
  // 0532 123 45 67, (212) 555 01 23, 415-555-0132, 020 7946 0958.
  /(?<![\w+/=%.-])\(?0?\d{3}\)?[ -]?\d{3}[ -]\d{2}[ -]?\d{2}(?!\w|[.-]\d)/g,
  /(?<![\w+/=%.-])\d{3}\.\d{3}\.\d{4}(?!\w|[.-]\d)/g,
  /(?<![\w+/=%.-])\(?0\d{2,4}\)?[ -]\d{3,4}[ -]\d{3,4}(?!\w|[.-]\d)/g,
  /(?<![\w+/=%.-])05\d{9}(?!\w|[.-]\d)/g,
];

const PATHS = [
  /(?:(?<=file:\/\/)|(?<![\w.~\-\\/]))\/(?:Users|home|root|Volumes|mnt|media)\/[^\s"'`<>()|,;:*?[\]{}]+/g,
  /(?<![\w])[A-Za-z]:\\{1,2}[^\s"'`<>|,;:*?]+/g,
  /(?<![\w\\])\\\\[\w.$-]{1,64}\\[^\s"'`<>|,;:*?]+/g,
];

/** Words an account may be called that say nothing about a person. */
const COMMON = new Set(["admin", "owner", "user", "test", "team", "bot", "office", "demo"]);

const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Finds a name as a whole word: the full name in any case, and a person's first or last name only
 * with a capital, as many of them are ordinary words too.
 */
function namePatterns({ people, customers }: KnownNames): {
  kind: PrivateKind;
  /** The name's first word in small letters. */
  first: string;
  pattern: RegExp;
}[] {
  const patterns: { kind: PrivateKind; name: string; flags: string }[] = [];
  const add = (kind: PrivateKind, name: string, flags: string) => {
    if (name.length >= 3 && name.length <= 80 && !COMMON.has(name.toLowerCase()))
      patterns.push({ kind, name, flags });
  };
  for (const raw of customers) add("customer", raw.trim(), "giu");
  for (const raw of people) {
    const words = raw.trim().split(/\s+/);
    if (words.length > 1) add("name", words.join(" "), "giu");
    for (const word of words) if (/^\p{Lu}/u.test(word)) add("name", word, "gu");
  }
  return patterns
    .sort((a, b) => b.name.length - a.name.length)
    .map(({ kind, name, flags }) => ({
      kind,
      first: (name.split(/\s+/)[0] ?? name).toLowerCase(),
      pattern: new RegExp(
        `(?<![\\p{L}\\p{N}_])${name.split(/\s+/).map(escaped).join("\\s+")}(?![\\p{L}\\p{N}_])`,
        flags,
      ),
    }));
}

/**
 * The finds in one text, in its order. They never overlap, but for what only looks like a key: its
 * value may hold an address or a name, which is a find of its own when the sentence is kept.
 */
function spansOf({ text, skip }: Part, names: ReturnType<typeof namePatterns>): Span[] {
  const { real, looks } = keysIn(text);
  const taken: Span[] = real.map((span) => ({ kind: "key", ...span }));
  const free = ({ start, end }: { start: number; end: number }) =>
    taken.every((other) => end <= other.start || start >= other.end);
  const take = (kind: PrivateKind, start: number, found: string) => {
    const span = { kind, start, end: start + found.length };
    if (found && free(span)) taken.push(span);
  };
  for (const match of text.matchAll(EMAIL))
    if (!NOBODYS.test(match[0])) take("email", match.index, match[0]);
  for (const pattern of PATHS)
    for (const match of text.matchAll(pattern))
      take("path", match.index, match[0].replace(/[.!]+$/, ""));
  for (const pattern of PHONES)
    for (const match of text.matchAll(pattern)) take("phone", match.index, match[0]);
  const lower = text.toLowerCase();
  for (const { kind, first, pattern } of names) {
    // A plain search first: a workspace may know thousands of names, and most texts say none.
    if (!lower.includes(first)) continue;
    for (const match of text.matchAll(pattern)) take(kind, match.index, match[0]);
  }
  const keys = taken.filter(({ kind }) => kind === "key");
  return [
    ...taken,
    ...looks
      .filter(({ start, end }) => keys.every((key) => end <= key.start || start >= key.end))
      .map((span) => ({ kind: "looksLikeKey" as const, ...span })),
  ]
    .filter(
      ({ kind, start, end }) => kind === "key" || !skip || end <= skip.start || start >= skip.end,
    )
    .sort((a, b) => a.start - b.start || b.end - a.end);
}

/** The keys of a manifest or a cron store that hold words a person wrote. */
const WORDS = new Set(["description", "rules", "label", "message", "name", "prompt"]);

function partsOf(files: readonly templates.TemplateFile[]): Part[] {
  return files.flatMap(({ path, content }, file): Part[] => {
    if (path.startsWith("skills/") || path === "SOUL.md") {
      // A skill's own name is how it is found and picked; another text there would break it.
      const name = path.endsWith("/SKILL.md") ? /^name:.*$/m.exec(content) : null;
      const skip = name ? { start: name.index, end: name.index + name[0].length } : null;
      return [{ file, at: null, text: content, skip }];
    }
    const found: Part[] = [];
    const walk = (value: unknown, at: readonly (string | number)[]) => {
      if (Array.isArray(value)) value.forEach((each, index) => walk(each, [...at, index]));
      else if (typeof value === "object" && value !== null)
        for (const [key, each] of Object.entries(value)) walk(each, [...at, key]);
      else if (typeof value === "string") {
        const key = at.at(-1);
        // The manifest's own `name` is the Bot's profile, which the reader names again.
        if (typeof key === "string" && WORDS.has(key) && !(at.length === 1 && key === "name"))
          found.push({ file, at, text: value, skip: null });
      }
    };
    walk(JSON.parse(content), []);
    return found;
  });
}

/** What names a find: its kind and words, so a review still fits when text around it moved. */
const idOf = (kind: PrivateKind, text: string) =>
  createHash("sha256").update(`${kind}\0${text}`).digest("hex").slice(0, 24);

const CONTEXT_MAX = 120;

/** The words around a span, up to the end of its sentence, with every real key covered. */
function sentence(text: string, span: Span, spans: readonly Span[]) {
  const covered = (from: number, to: number) => {
    let out = "";
    let at = from;
    for (const { kind, start, end } of spans) {
      if (kind !== "key" || end <= from || start >= to) continue;
      out += text.slice(at, Math.max(at, start)) + "•••";
      at = Math.min(to, end);
    }
    return out + text.slice(at, to);
  };
  const lead = text.slice(Math.max(0, span.start - CONTEXT_MAX), span.start);
  const cut = Math.max(lead.lastIndexOf("\n"), lead.search(/[.!?]\s(?!.*[.!?]\s)[^\n]*$/) + 1);
  const from = span.start - lead.length + (cut > 0 ? cut : 0);
  const tail = text.slice(span.end, span.end + CONTEXT_MAX);
  const stop = tail.search(/\n|[.!?](?:\s|$)/);
  return {
    before: covered(from, span.start).trimStart(),
    after: covered(span.end, span.end + (stop < 0 ? tail.length : stop + 1)).trimEnd(),
  };
}

/** A real key as the review shows it: enough to know it by, never enough to use. */
const shown = (kind: PrivateKind, text: string) =>
  kind === "key" ? `${text.slice(0, 4)}•••` : text.slice(0, 200);

/** Where a part is, in words the review can say. */
function placeOf(path: string, part: Part, files: readonly templates.TemplateFile[]) {
  if (path === "SOUL.md") return { place: "instructions" as const, name: null };
  if (path.startsWith("skills/")) {
    const folder = files
      .filter((file) => file.path.endsWith("/SKILL.md"))
      .map((file) => file.path.slice(0, -"/SKILL.md".length))
      .find((each) => path.startsWith(`${each}/`));
    return { place: "skill" as const, name: folder?.split("/").at(-1) ?? path };
  }
  if (path === "cron/jobs.json") {
    const index = part.at?.[1];
    const store: unknown = JSON.parse(files.find((file) => file.path === path)?.content ?? "{}");
    const jobs =
      typeof store === "object" && store !== null && "jobs" in store && Array.isArray(store.jobs)
        ? (store.jobs as unknown[])
        : [];
    const job = typeof index === "number" ? jobs[index] : null;
    const name = typeof job === "object" && job !== null && "name" in job ? job.name : null;
    return { place: "routine" as const, name: typeof name === "string" ? name : null };
  }
  return { place: "about" as const, name: null };
}

/** Every find once, in the order it is first met, with how often it is said. */
export function findPrivate(
  files: readonly templates.TemplateFile[],
  known: KnownNames,
): PrivateFind[] {
  const names = namePatterns(known);
  const finds = new Map<string, PrivateFind>();
  for (const part of partsOf(files)) {
    const spans = spansOf(part, names);
    for (const span of spans) {
      const text = part.text.slice(span.start, span.end);
      const id = idOf(span.kind, text);
      const met = finds.get(id);
      if (met) {
        met.times += 1;
        continue;
      }
      finds.set(id, {
        id,
        kind: span.kind,
        text: shown(span.kind, text),
        ...sentence(part.text, span, spans),
        ...placeOf(files[part.file]?.path ?? "", part, files),
        times: 1,
      });
    }
  }
  return [...finds.values()];
}

/** The words around a value in a skill's frontmatter stay valid YAML with a `[mark]` in them. */
function quotedFrontmatter(before: string, after: string): string {
  if (!after.startsWith("---\n") && !after.startsWith("---\r\n")) return after;
  const was = before.split("\n");
  const lines = after.split("\n");
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === "---");
  // A replacement never holds a line break, so each line still stands where it stood.
  if (end < 0 || was.length !== lines.length) return after;
  return lines
    .map((line, index) => {
      const changed = index < end && line !== was[index];
      const field = changed ? /^([\w-]+):[ \t]+(\S.*)$/.exec(line) : null;
      return !field || /^[\w-]+:[ \t]+["'|>[{]/.test(was[index] ?? "")
        ? line
        : `${field[1]}: ${JSON.stringify(field[2]?.trimEnd())}`;
    })
    .join("\n");
}

function setAt(value: unknown, at: readonly (string | number)[], text: string): void {
  let holder: unknown = value;
  for (const key of at.slice(0, -1)) holder = Reflect.get(Object(holder), key);
  const last = at.at(-1);
  if (last !== undefined && typeof holder === "object" && holder !== null)
    Reflect.set(holder, last, text);
}

/**
 * The files with every find changed as its owner chose, and how many of each kind went. Null while
 * a find has no choice, a real key is kept or a key is left: such a copy never leaves.
 */
export function withoutPrivate(
  files: readonly templates.TemplateFile[],
  known: KnownNames,
  choices: readonly PrivateChoice[],
): { files: templates.TemplateFile[]; replaced: PrivateCount[] } | null {
  const names = namePatterns(known);
  const chosen = new Map(choices.map(({ id, replacement }) => [id, replacement]));
  const gone = new Map<PrivateKind, Set<string>>();
  const next = files.map((file) => ({ ...file }));
  const stores = new Map<number, unknown>();
  for (const part of partsOf(files)) {
    let text = "";
    let from = 0;
    for (const { kind, start, end } of spansOf(part, names)) {
      const id = idOf(kind, part.text.slice(start, end));
      const replacement = chosen.get(id);
      if (replacement === undefined || (replacement === null && kind === "key")) return null;
      if (replacement === null || start < from) continue;
      text += part.text.slice(from, start) + replacement;
      from = end;
      gone.set(kind, (gone.get(kind) ?? new Set()).add(id));
    }
    if (from === 0) continue;
    text += part.text.slice(from);
    const file = next[part.file];
    if (!file) continue;
    if (part.at === null) file.content = quotedFrontmatter(part.text, text);
    else {
      const store = stores.get(part.file) ?? (JSON.parse(file.content) as unknown);
      setAt(store, part.at, text);
      stores.set(part.file, store);
    }
  }
  for (const [index, store] of stores) {
    const file = next[index];
    if (file) file.content = JSON.stringify(store);
  }
  if (next.some(({ content }) => holdsKey(content))) return null;
  return {
    files: next,
    replaced: PRIVATE_KINDS.flatMap((kind) => {
      const count = gone.get(kind)?.size ?? 0;
      return count > 0 ? [{ kind, count }] : [];
    }),
  };
}
