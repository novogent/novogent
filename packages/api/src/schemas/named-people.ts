/**
 * People named in a conversation several read: "@Deniz Kaya" in the writer's own words. The server
 * and every client read a text with these, so what the box promises is what the message does. A name
 * several people have, or a Bot too, names nobody; each of them has a word with a number instead.
 */

export interface Nameable {
  id: string;
  name: string;
}

/** The words that ask a whole group, in every language. */
export const EVERYONE_WORDS: readonly string[] = ["everyone", "all"];

/** Quoted lines, fenced code and inline code: what a person quotes rather than says. */
export const QUOTED = /```[\s\S]*?(?:```|$)|`[^`\n]*`|^[ \t]*>.*$/gm;

/** A mention starts a word: at the start, after a space, an opening bracket or quote, or a dash. */
export const opensWord = (before: string | undefined): boolean =>
  before === undefined || /[\s([{"'“‘«—–]/u.test(before);

export const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A word in lower case as a pattern that finds it in any case. "İ" turns into two characters there,
 * which a pattern that ignores case does not find in "İrem".
 */
export const wordPattern = (word: string): string =>
  escapeRegex(word).replace(/i\u0307/g, "(?:\u0130|i\u0307)");

const key = (name: string) => name.trim().toLowerCase();

/** Each person's words, the one to write first. `bots` are the names and handles Bots answer to. */
export function personWords<P extends Nameable>(
  people: readonly P[],
  bots: readonly string[],
): { person: P; words: string[] }[] {
  const taken = new Set([...EVERYONE_WORDS, ...bots.map(key)]);
  // By id, so the number is the same whoever asks and in whatever order the people come.
  const sorted = [...people].sort((a, b) => (a.id < b.id ? -1 : 1));
  return people.map((person) => {
    const same = sorted.filter((each) => key(each.name) === key(person.name));
    const name = person.name.trim();
    const numbered = `${name}-${same.indexOf(person) + 1}`;
    return {
      person,
      words: same.length === 1 && !taken.has(key(name)) ? [name, numbered] : [numbered],
    };
  });
}

/** Every person the writer's own words name, in reading order. */
export function namedRanges<P extends Nameable>(
  text: string,
  people: readonly P[],
  bots: readonly string[],
): { start: number; end: number; person: P; word: string }[] {
  if (!text.includes("@") || people.length === 0) return [];
  const byWord = new Map(
    personWords(people, bots).flatMap(({ person, words }) =>
      words.map((word) => [word.toLowerCase(), person] as const),
    ),
  );
  // Longest first, so "@Deniz Kaya" wins over "@Deniz", also where the longer one is a Bot.
  const words = [...new Set([...byWord.keys(), ...bots.map(key)])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`@(${words.map(wordPattern).join("|")})(?![\\p{L}\\p{N}_-])`, "giu");
  const own = text.replace(QUOTED, (quoted) => " ".repeat(quoted.length));
  return [...own.matchAll(pattern)].flatMap((match) => {
    const { index } = match;
    const word = match[1] ?? "";
    const person = byWord.get(word.toLowerCase());
    if (!person || !opensWord(index > 0 ? own[index - 1] : undefined)) return [];
    return [{ start: index, end: index + match[0].length, person, word }];
  });
}
