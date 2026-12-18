import { foldText } from "../chat/find.ts";

/**
 * Opening a found passage at its message. Hermes's search names the chat and quotes the words
 * around the match, not the message that holds them, so the chat's messages are read against the
 * quote: the one holding the longest run of its words in order, with a searched word among them,
 * from the same writer, is the one; of two that hold as much, the newer wins.
 */

export type SeekFrom = "you" | "bot" | "unknown";

/** A found passage as the chat reads it back. */
export interface SeekTarget {
  from: SeekFrom;
  /** The quote's words, folded. */
  words: string[];
  /** For each word, whether it is one the person searched for. */
  marked: boolean[];
}

const QUOTE_MAX = 400;
const LEAD_MAX = 160;
const FROM_CODE: Record<SeekFrom, string> = { you: "y", bot: "b", unknown: "u" };
const OPEN = ">>>";
const CLOSE = "<<<";

/** A found passage as one address value: who wrote it, then the quote with its searched words marked. */
export function seekParam(found: {
  from: SeekFrom;
  parts: readonly { text: string; match: boolean }[];
}): string {
  let quote = "";
  let marked = false;
  for (const part of found.parts) {
    let text = part.text.replace(/>>>|<<</g, " ");
    // Words just before the first match are worth more than the start of a long lead.
    if (!marked && !part.match) text = text.slice(-LEAD_MAX);
    const room = QUOTE_MAX - quote.length - (part.match ? OPEN.length + CLOSE.length : 0);
    if (text.length > room) {
      if (part.match || room <= 0) break;
      text = text.slice(0, room);
    }
    quote += part.match ? `${OPEN}${text}${CLOSE}` : text;
    if (part.match) marked = true;
  }
  return `${FROM_CODE[found.from]}:${quote}`;
}

const WORD = /[\p{L}\p{N}]+/gu;
const wordsOf = (text: string): string[] => foldText(text).folded.match(WORD) ?? [];

/** The passage an address value names, or null for one that is not a passage. */
export function readSeek(param: string): SeekTarget | null {
  const code = param.slice(0, 2);
  const from = (Object.keys(FROM_CODE) as SeekFrom[]).find((key) => `${FROM_CODE[key]}:` === code);
  if (!from) return null;
  const words: string[] = [];
  const marked: boolean[] = [];
  for (const piece of param.slice(2).split(/(>>>[\s\S]*?<<<)/)) {
    const match = piece.startsWith(OPEN) && piece.endsWith(CLOSE);
    for (const word of wordsOf(match ? piece.slice(OPEN.length, -CLOSE.length) : piece)) {
      words.push(word);
      marked.push(match);
    }
  }
  return marked.includes(true) ? { from, words, marked } : null;
}

/** The searched words of a passage, for marking them where it is found. */
export function seekMarks(target: SeekTarget): string[] {
  return [...new Set(target.words.filter((_word, index) => target.marked[index]))];
}

/** The longest run of the quote's words, in order and holding a searched word, that `text` has. */
export function passageFit(target: SeekTarget, text: string): number {
  const hay = wordsOf(text);
  const places = new Map<string, number[]>();
  hay.forEach((word, index) => {
    const list = places.get(word);
    if (list) list.push(index);
    else places.set(word, [index]);
  });
  let best = 0;
  target.words.forEach((word, start) => {
    for (const at of places.get(word) ?? []) {
      let length = 0;
      let searched = false;
      while (
        start + length < target.words.length &&
        hay[at + length] === target.words[start + length]
      ) {
        if (target.marked[start + length]) searched = true;
        length++;
      }
      if (searched) best = Math.max(best, length);
    }
  });
  return best;
}

/** A run this long is the message, not a coincidence. */
const SURE = 5;
/** Once the chat has settled, a shorter run will do when nothing holds more. */
const ENOUGH = 2;

/**
 * Which of the messages on screen (oldest first) holds the passage: its index once certain, or
 * once `settled` (nothing more is coming) the best that holds enough; -1 otherwise.
 */
export function pickPassage(
  messages: readonly { text: string; from: "you" | "bot" }[],
  target: SeekTarget,
  settled: boolean,
): number {
  let best = -1;
  let bestFit = 0;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (!message || (target.from !== "unknown" && message.from !== target.from)) continue;
    const fit = passageFit(target, message.text);
    if (fit > bestFit) {
      best = index;
      bestFit = fit;
    }
  }
  const length = target.words.length;
  if (bestFit >= Math.min(length, SURE)) return best;
  if (settled && bestFit >= Math.min(length, ENOUGH)) return best;
  return -1;
}
