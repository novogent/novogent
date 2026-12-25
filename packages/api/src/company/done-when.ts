// What done means for a card is kept as the last lines of its own words in Hermes, so the Bot that
// does the work, the one that checks it and Hermes's own judge all read it with no call of their own.

const HEADER = "It is done when:";
const LINES = new RegExp(`(?:^|\\n\\n)${HEADER}\\n((?:- [^\\n]+(?:\\n|$)){1,5})$`);

/** A card's words with the lines of what done means after them, as Hermes keeps them. */
export function joinBody(body: string, doneWhen: readonly string[]): string {
  if (doneWhen.length === 0) return body;
  const lines = [HEADER, ...doneWhen.map((line) => `- ${line}`)].join("\n");
  return body ? `${body}\n\n${lines}` : lines;
}

/** The two apart again; lines a person or a Bot typed the same way count as well. */
export function splitBody(kept: string): { body: string; doneWhen: string[] } {
  const found = LINES.exec(kept.trimEnd());
  if (!found?.[1]) return { body: kept, doneWhen: [] };
  return {
    body: kept.slice(0, found.index),
    doneWhen: found[1]
      .trimEnd()
      .split("\n")
      .map((line) => line.slice(2).trim()),
  };
}
