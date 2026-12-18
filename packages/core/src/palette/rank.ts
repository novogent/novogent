import { foldText } from "../chat/find.ts";

/**
 * Ranking for the palette. Text is folded the way Find in chat folds it (case, accents, the
 * Turkish dotless i and typographic quotes do not matter), then each word of the query must be
 * found in an entry: whole, at the start of a word, as the starts of several words in order ("nb"
 * for "New Bot"), or, from three letters on, inside a word. Better kinds of match rank higher.
 */

/** A range of the original text, [start, end), to mark as matched. */
export type MarkRange = [number, number];

interface Folded {
  text: string;
  /** For each folded character (and one past the end), the original index it came from. */
  origin: number[];
  /** Where each word starts and what it is, in folded text. */
  words: { at: number; text: string }[];
  starts: Set<number>;
}

const LETTER = /[\p{L}\p{N}]/u;
const SHORT_TEXT_WORDS = 12;

function fold(text: string): Folded {
  const { folded, origin } = foldText(text);
  const words: Folded["words"] = [];
  let start = -1;
  for (let i = 0; i <= folded.length; i++) {
    const letter = i < folded.length && LETTER.test(folded[i] ?? "");
    if (letter && start < 0) start = i;
    if (!letter && start >= 0) {
      words.push({ at: start, text: folded.slice(start, i) });
      start = -1;
    }
  }
  return { text: folded, origin, words, starts: new Set(words.map((word) => word.at)) };
}

interface TokenMatch {
  score: number;
  /** Ranges in folded text. */
  spans: MarkRange[];
}

/** Word prefixes, in order, that spell `token`: "nb" in "new bot" is [[0, 1], [4, 5]]. */
function prefixChunks(words: Folded["words"], token: string): MarkRange[] | null {
  // A state that failed once fails again, so long texts stay linear in their words.
  const failed = new Set<number>();
  const search = (from: number, wordIndex: number): MarkRange[] | null => {
    if (from === token.length) return [];
    const state = from * (words.length + 1) + wordIndex;
    if (failed.has(state)) return null;
    for (let w = wordIndex; w < words.length; w++) {
      const word = words[w];
      if (!word) continue;
      for (let length = Math.min(word.text.length, token.length - from); length > 0; length--) {
        if (!word.text.startsWith(token.slice(from, from + length))) continue;
        const rest = search(from + length, w + 1);
        if (rest) return [[word.at, word.at + length], ...rest];
      }
    }
    failed.add(state);
    return null;
  };
  return search(0, 0);
}

function matchToken(folded: Folded, token: string): TokenMatch | null {
  if (!token) return null;
  if (folded.text === token) return { score: 100, spans: [[0, token.length]] };
  let inside = -1;
  for (let at = folded.text.indexOf(token); at !== -1; at = folded.text.indexOf(token, at + 1)) {
    if (folded.starts.has(at)) {
      const score = at === 0 ? 80 : 60 - Math.min(at, 40) / 4;
      return { score, spans: [[at, at + token.length]] };
    }
    if (inside < 0) inside = at;
  }
  // Initials only make sense in a short text, a title or a name.
  if (token.length >= 2 && folded.words.length <= SHORT_TEXT_WORDS) {
    const chunks = prefixChunks(folded.words, token);
    if (chunks && chunks.length > 1) {
      const firstWord = folded.words.findIndex((word) => word.at === chunks[0]?.[0]);
      return { score: 42 - chunks.length - Math.max(0, firstWord), spans: chunks };
    }
  }
  if (inside >= 0 && token.length >= 3) {
    return { score: 30 - Math.min(inside, 40) / 4, spans: [[inside, inside + token.length]] };
  }
  return null;
}

/** What one entry offers to the search: the title it shows, and words that find it but stay hidden. */
export interface Rankable {
  title: string;
  /** Read after the title (a Bot's role, the Bot a routine belongs to); found with less weight. */
  subtitle?: string;
  /** Other words that find it ("dark" for the night theme). */
  keywords?: string;
  /** Added to the score: the Bot on screen, a current choice. */
  boost?: number;
}

/** An entry folded once, so every keystroke only compares. */
export interface Prepared<E extends Rankable> {
  entry: E;
  index: number;
  title: Folded;
  subtitle: Folded | null;
  keywords: Folded | null;
}

export function prepareRankable<E extends Rankable>(entries: readonly E[]): Prepared<E>[] {
  return entries.map((entry, index) => ({
    entry,
    index,
    title: fold(entry.title),
    subtitle: entry.subtitle ? fold(entry.subtitle) : null,
    keywords: entry.keywords ? fold(entry.keywords) : null,
  }));
}

export interface Ranked<E> {
  entry: E;
  score: number;
  /** Ranges of the title to mark. */
  marks: MarkRange[];
}

const queryTokens = (query: string) => foldText(query).folded.split(" ").filter(Boolean);

function toOriginal(folded: Folded, spans: MarkRange[]): MarkRange[] {
  const ranges = spans
    .map(([start, end]): MarkRange => [folded.origin[start] ?? 0, folded.origin[end] ?? 0])
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged: MarkRange[] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

/** Scores one prepared entry against the query's words; null when a word is found nowhere. */
function rankOne<E extends Rankable>(
  item: Prepared<E>,
  tokens: string[],
  whole: string,
): Ranked<E> | null {
  let score = 0;
  const spans: MarkRange[] = [];
  for (const token of tokens) {
    const inTitle = matchToken(item.title, token);
    const inSubtitle = item.subtitle ? matchToken(item.subtitle, token) : null;
    const inKeywords = item.keywords ? matchToken(item.keywords, token) : null;
    const best = Math.max(
      inTitle?.score ?? 0,
      (inSubtitle?.score ?? 0) * 0.5,
      (inKeywords?.score ?? 0) * 0.6,
    );
    if (best === 0) return null;
    score += best;
    if (inTitle && inTitle.score === best) spans.push(...inTitle.spans);
  }
  // A query of several words that the title holds as written beats the same words apart.
  if (tokens.length > 1) {
    const together = matchToken(item.title, whole);
    if (together && together.score >= 60 && together.score * tokens.length > score) {
      score = together.score * tokens.length;
      spans.splice(0, spans.length, ...together.spans);
    }
  }
  return {
    entry: item.entry,
    score: score + (item.entry.boost ?? 0),
    marks: toOriginal(item.title, spans),
  };
}

/** The entries that match `query`, best first; equal scores keep the given order. */
export function rankPrepared<E extends Rankable>(
  prepared: readonly Prepared<E>[],
  query: string,
): Ranked<E>[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  const whole = tokens.join(" ");
  const found: { ranked: Ranked<E>; index: number }[] = [];
  for (const item of prepared) {
    const ranked = rankOne(item, tokens, whole);
    if (ranked) found.push({ ranked, index: item.index });
  }
  found.sort((a, b) => b.ranked.score - a.ranked.score || a.index - b.index);
  return found.map((each) => each.ranked);
}

/** `text` cut into pieces at `marks`, for a screen to draw the marked ones in bold. */
export function markedPieces(
  text: string,
  marks: readonly MarkRange[],
): { text: string; match: boolean }[] {
  const pieces: { text: string; match: boolean }[] = [];
  let at = 0;
  for (const [start, end] of marks) {
    if (start > at) pieces.push({ text: text.slice(at, start), match: false });
    if (end > start) pieces.push({ text: text.slice(start, end), match: true });
    at = Math.max(at, end);
  }
  if (at < text.length) pieces.push({ text: text.slice(at), match: false });
  return pieces;
}
