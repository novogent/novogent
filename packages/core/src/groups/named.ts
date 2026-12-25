import {
  escapeRegex,
  EVERYONE_WORDS,
  namedRanges,
  personWords,
  QUOTED,
  type Nameable,
} from "@novogent/api/schemas/named-people";

import { foldName, withoutPeople, type Mentionable } from "./mentions.ts";

/** The people a message names, beside the Bots it asks: they are told, and they ask no Bot. */

const botWords = (members: readonly Mentionable[]): string[] =>
  members.flatMap(({ name, handle }) => [name, handle]);

/** Who of `people` the writer's own words name, each once, by the word that names them. */
export function peopleNamed(
  text: string,
  people: readonly Nameable[],
  members: readonly Mentionable[],
): Nameable[] {
  const named = new Map(
    namedRanges(text, people, botWords(members)).map(({ person, word }) => [person.id, word]),
  );
  return [...named].map(([id, name]) => ({ id, name }));
}

/** Whether an "@name" in the text could mean several people, so it names none of them. */
export function unclearPerson(
  text: string,
  people: readonly Nameable[],
  members: readonly Mentionable[],
): boolean {
  const bots = new Set([...botWords(members), ...EVERYONE_WORDS].map((word) => word.toLowerCase()));
  // Without the Bots' words, only a name several people have leaves its bearer a numbered word alone.
  const shared = personWords(people, []).flatMap(({ person, words }) => {
    const name = person.name.trim();
    return name && words.length === 1 && !bots.has(name.toLowerCase()) ? [escapeRegex(name)] : [];
  });
  if (shared.length === 0) return false;
  const rest = withoutPeople(text, people, members).replace(QUOTED, " ");
  return new RegExp(`(?<![\\p{L}\\p{N}])@(?:${shared.join("|")})(?![\\p{L}\\p{N}_-])`, "iu").test(
    rest,
  );
}

/** Where a sent message names its `people`, also where an "@" a Bot answers to was taken off. */
export function namedMarks(
  text: string,
  people: readonly Nameable[],
): { start: number; end: number; person: Nameable }[] {
  return people
    .flatMap((person) => {
      const word = `${escapeRegex(person.name)}(?![\\p{L}\\p{N}_-])`;
      const marked = [...text.matchAll(new RegExp(`@${word}`, "giu"))];
      const found = marked.length
        ? marked
        : [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_@])${word}`, "giu"))].slice(0, 1);
      return found.map((match) => ({
        start: match.index,
        end: match.index + match[0].length,
        person,
      }));
    })
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .filter((mark, index, all) => !all.slice(0, index).some((before) => before.end > mark.start));
}

export interface PersonOption<P extends Nameable = Nameable> {
  kind: "person";
  person: P;
  /** What the picker writes after the "@". */
  word: string;
}

/** The picker's people for what is typed after "@", which follow its Bots. */
export function personOptions<P extends Nameable>(
  query: string,
  people: readonly P[],
  members: readonly Mentionable[],
): PersonOption<P>[] {
  const typed = foldName(query);
  return personWords(people, botWords(members)).flatMap(({ person, words }) => {
    const name = foldName(person.name);
    const word = words[0] ?? person.name;
    return name.startsWith(typed) || (typed.length > 1 && name.includes(typed))
      ? [{ kind: "person" as const, person, word }]
      : [];
  });
}
