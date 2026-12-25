import {
  MAX_QUOTES,
  QUOTE_CHARS,
  QUOTE_NOTE_CHARS,
  type DraftQuote,
} from "@novogent/api/schemas/drafts";

import { asQuote, marksBlock, type MarkSending, type WordsAround } from "./file-marks.ts";
import { parseMarkdown, plainText, type Block, type Inline } from "./markdown.ts";
import { thingsBlock } from "./named-things.ts";

export { MAX_QUOTES, QUOTE_NOTE_CHARS, type DraftQuote };

/** The words of a quote: a long passage is cut to its start, since the Bot has the whole reply. */
export function cutQuote(words: string): string {
  const text = words.trim();
  return text.length > QUOTE_CHARS ? `${text.slice(0, QUOTE_CHARS).trimEnd()}…` : text;
}

/**
 * The message a person sends about the places they marked in files and the passages they quoted:
 * the marks first, then each passage as a Markdown quote with its comment under it, then their own
 * words. A rule parts those words from the last comment, and what follows the marks from them. The
 * things they name with "@" come last.
 * `sending` is what is known of each mark as the message goes, by its id.
 */
export function withQuotes(
  quotes: readonly DraftQuote[],
  text: string,
  sending?: ReadonlyMap<string, MarkSending>,
): string {
  const own = text.trim();
  const block = marksBlock(quotes, sending);
  const things = thingsBlock(quotes);
  const said = quotes.filter((quote) => !quote.mark && !quote.thing);
  const parts = said.flatMap(({ text: words, note }) =>
    note.trim() ? [asQuote(words), note.trim()] : [asQuote(words)],
  );
  if (own && said.at(-1)?.note.trim()) parts.push("---");
  if (own) parts.push(own);
  if (block && parts.length) parts.unshift("---");
  return [...(block ? [block] : []), ...parts, ...(things ? [things] : [])].join("\n\n");
}

/** Text without its spaces and line breaks, with where each character stood. */
function compact(text: string): { text: string; origin: number[] } {
  let out = "";
  const origin: number[] = [];
  for (let at = 0; at < text.length; at++) {
    if (/\s/.test(text[at] ?? "")) continue;
    out += text[at];
    origin.push(at);
  }
  return { text: out, origin };
}

const hitsOf = (text: string, needle: string): number[] => {
  const hits: number[] = [];
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) hits.push(at);
  return hits;
};
const needleOf = (words: string) => compact(words.replace(/…$/, "")).text;

/** Which of the same words in `text` a selection picked, given what stands before it. */
export function nthOf(text: string, words: string, before: string): number {
  const start = compact(before).text.length;
  return hitsOf(compact(text).text, needleOf(words)).filter((at) => at < start).length;
}

/**
 * Which of the same words in `text` stand between what stood around them when they were marked, so
 * they are found again after the text changed; null when the words are not in it.
 */
export function nthAround(text: string, words: string, around: WordsAround): number | null {
  const whole = compact(text).text;
  const needle = needleOf(words);
  if (!needle) return null;
  const before = compact(around.before).text;
  const after = compact(around.after).text;
  const kept = (hit: number) => {
    let left = 0;
    while (left < before.length && whole[hit - 1 - left] === before.at(-1 - left)) left++;
    let right = 0;
    while (right < after.length && whole[hit + needle.length + right] === after[right]) right++;
    return left + right;
  };
  let best: { nth: number; kept: number } | null = null;
  for (const [nth, hit] of hitsOf(whole, needle).entries()) {
    const score = kept(hit);
    if (!best || score > best.kept) best = { nth, kept: score };
  }
  return best?.nth ?? null;
}

export interface QuotePlace {
  start: { run: number; at: number };
  end: { run: number; at: number };
}

/**
 * Where quoted words stand among a reply's runs of text. Spaces are left out of the match: a
 * selection reads a line break between two paragraphs, and their text runs hold none.
 */
export function placeQuote(runs: readonly string[], words: string, nth = 0): QuotePlace | null {
  const { text, origin } = compact(runs.join(""));
  const needle = needleOf(words);
  if (!needle) return null;
  const hits = hitsOf(text, needle);
  const hit = hits[nth] ?? hits[0];
  if (hit === undefined) return null;
  const spot = (index: number) => {
    let at = index;
    for (let run = 0; run < runs.length; run++) {
      const length = runs[run]?.length ?? 0;
      if (at < length) return { run, at };
      at -= length;
    }
    return null;
  };
  const start = spot(origin[hit] ?? 0);
  const last = spot(origin[hit + needle.length - 1] ?? 0);
  return start && last ? { start, end: { run: last.run, at: last.at + 1 } } : null;
}

const formatted = (node: Inline): boolean => {
  switch (node.t) {
    case "strong":
    case "del":
    case "code":
      return true;
    case "em":
      return node.c.some(formatted);
    case "link":
      return (
        node.c.some(formatted) ||
        (node.href !== null && !node.href.includes(plainText([{ t: "p", c: node.c }])))
      );
    default:
      return false;
  }
};
const FORMATTED = new Set<Block["t"]>(["h", "code", "quote", "callout", "list", "table"]);

/**
 * Whether a person's text is written with Markdown worth drawing. A bare address, or a pair of
 * asterisks that may be a sum, is not enough.
 */
export function hasFormatting(text: string): boolean {
  return parseMarkdown(text).some(
    (block) => FORMATTED.has(block.t) || (block.t === "p" && block.c.some(formatted)),
  );
}
