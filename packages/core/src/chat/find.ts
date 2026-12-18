/**
 * Find in chat. Matching ignores case, accents and typographic quotes, and a line break counts as
 * a space; partial words match. Offsets always refer to the original text, so a client can mark
 * the words where they are shown.
 */

const QUOTES: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "«": '"',
  "»": '"',
};

/** One character as matching sees it; may be empty (a lone accent) or longer (ß, İ). */
function fold(char: string): string {
  if (QUOTES[char]) return QUOTES[char];
  if (/\s/.test(char)) return " ";
  return char.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en").replace(/ı/g, "i");
}

/** The folded text and, for each folded character, the index of the original character it came from. */
export function foldText(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    const out = fold(char);
    for (let i = 0; i < out.length; i++) origin.push(index);
    folded += out;
    index += char.length;
  }
  origin.push(text.length);
  return { folded, origin };
}

/** Every place `query` occurs in `text`, as [start, end) offsets into `text`. */
export function findIn(text: string, query: string): [number, number][] {
  const needle = foldText(query).folded.replace(/ +/g, " ").trim();
  if (!needle) return [];
  const { folded, origin } = foldText(text);
  const hits: [number, number][] = [];
  for (
    let at = folded.indexOf(needle);
    at !== -1;
    at = folded.indexOf(needle, at + needle.length)
  ) {
    const start = origin[at] ?? 0;
    const end = origin[at + needle.length] ?? text.length;
    hits.push([start, Math.max(end, start + 1)]);
  }
  return hits;
}

export interface FindHit {
  /** The timeline entry holding the match. */
  entryId: string;
  /** Which match inside that entry, in reading order. */
  index: number;
}

/** Every match across the searchable entries, oldest first. */
export function findHits(entries: { id: string; text: string }[], query: string): FindHit[] {
  const hits: FindHit[] = [];
  for (const entry of entries) {
    findIn(entry.text, query).forEach((_hit, index) => hits.push({ entryId: entry.id, index }));
  }
  return hits;
}

/**
 * The match to show first: the last one at or before the entry being read (by its position among
 * `order`), else the newest.
 */
export function startHit(hits: FindHit[], order: string[], readingId: string | null): number {
  if (hits.length === 0) return -1;
  const reading = readingId ? order.indexOf(readingId) : -1;
  if (reading < 0) return hits.length - 1;
  for (let i = hits.length - 1; i >= 0; i--) {
    const at = order.indexOf(hits[i]?.entryId ?? "");
    if (at !== -1 && at <= reading) return i;
  }
  return hits.length - 1;
}

/** The next match going back in the chat ("previous") or forward, wrapping at either end. */
export function stepHit(count: number, current: number, direction: "previous" | "next"): number {
  if (count === 0) return -1;
  if (current < 0) return direction === "previous" ? count - 1 : 0;
  return direction === "previous" ? (current - 1 + count) % count : (current + 1) % count;
}
