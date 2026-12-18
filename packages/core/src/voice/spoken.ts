// The marks a Bot writes on a call, never spoken and never shown. `::hangup` goes alone on the last
// line of its goodbye: the call ends once the goodbye is said. `::language{en}` goes alone on the
// first line of a reply in another language the person asked for: from that reply on, the call
// hears them in it.
const HANGUP = /[^\S\n]*::hangup(?:\{\})?[^\S\n]*$/m;
const LANGUAGE = /^[^\S\n]*::language\{([a-z]{2,3})\}[^\S\n]*$/m;
const MARKS = new RegExp(`${HANGUP.source}|${LANGUAGE.source}\\n?`, "gm");
/** A mark still being written at the end of a streaming reply ("::ha", "::language{e"). */
const ARRIVING = /(^|\s)(::[a-z]*(?:\{[a-z]{0,3})?)$/;

/** The reply says goodbye and asks to end the call. */
export const hangsUp = (text: string): boolean => HANGUP.test(text);

/** The language a reply moves the call to, as a two- or three-letter code, or null. */
export function languageMark(text: string): string | null {
  return LANGUAGE.exec(text)?.[1] ?? null;
}

const arriving = (mark: string) =>
  "::hangup".startsWith(mark) ||
  "::language{".startsWith(mark) ||
  /^::language\{[a-z]{0,3}$/.test(mark);

/** The reply without its call marks; while it streams, a mark just arriving does not flash. */
export function withoutCallMarks(text: string, streaming = false): string {
  if (!text.includes("::")) return text;
  let out = text.replace(MARKS, "");
  if (streaming) {
    const tail = ARRIVING.exec(out);
    if (tail?.[2] && arriving(tail[2])) out = out.slice(0, tail.index + (tail[1]?.length ?? 0));
  }
  return out.replace(/\n+$/, "");
}

/**
 * What a reply sounds like read aloud: fenced code, tables, pictures, attached files and Markdown
 * marks are dropped (they are on screen); a link is said by its words, a bare address as
 * `linkWord` ("the link") in the person's language.
 */
export function speakable(text: string, linkWord: string): string {
  return (
    withoutCallMarks(text)
      // A fence still open while the reply streams is code too.
      .replace(/```[\s\S]*?(```|$)/g, " ")
      .replace(/~~~[\s\S]*?(~~~|$)/g, " ")
      .replace(/^\s*(MEDIA:\S+|@file:\S+).*$/gm, " ")
      .replace(/^\s*\|.*\|\s*$/gm, " ")
      .replace(/^\s*[-*_]{3,}\s*$/gm, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\(([^)]*)\)/g, (_all, words: string) =>
        /^\s*https?:\/\//.test(words) ? linkWord : words,
      )
      .replace(/<?https?:\/\/[^\s>)]+>?/g, linkWord)
      .replace(/`([^`]*)`/g, "$1")
      .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+[.)]|>)\s+/gm, "")
      .replace(/(\*\*|__|~~|\*|_)(?=\S)([^*_~\n]+?)\1/g, "$2")
      .replace(/[ \t]+/g, " ")
  );
}

/** Something a voice can say: it has a letter or a digit. */
const sayable = (text: string) => /[\p{L}\p{N}]/u.test(text);

/**
 * Cuts finished sentences off the front of a reply as it streams, so the first one is spoken while
 * the rest is still being written. `take` returns the sentences that finished since the last call;
 * with `done`, the tail as well.
 */
export class SentenceCutter {
  private said = 0;
  private readonly linkWord: string;

  constructor(linkWord: string) {
    this.linkWord = linkWord;
  }

  take(text: string, done = false): string[] {
    const clean = speakable(text, this.linkWord);
    const out: string[] = [];
    let from = Math.min(this.said, clean.length);
    // A sentence ends at punctuation followed by a space (so "18.5" does not), or at a line break.
    const end = /[.!?…。！？]+["'”’)\]]*(?=\s)|\n+/g;
    end.lastIndex = from;
    for (let found = end.exec(clean); found; found = end.exec(clean)) {
      const sentence = clean.slice(from, found.index + found[0].length).trim();
      from = found.index + found[0].length;
      if (sayable(sentence)) out.push(sentence);
    }
    if (done) {
      const tail = clean.slice(from).trim();
      if (sayable(tail)) out.push(tail);
      from = clean.length;
    }
    this.said = from;
    return joinShort(out);
  }
}

/** Pieces under three words join the next one, so the voice does not stutter. */
function joinShort(parts: string[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const last = out.at(-1);
    if (last !== undefined && last.split(/\s+/).length < 3) out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
  }
  return out;
}

/** The whole reply as sentences to read aloud, in order. */
export const sentencesOf = (text: string, linkWord: string): string[] =>
  new SentenceCutter(linkWord).take(text, true);
