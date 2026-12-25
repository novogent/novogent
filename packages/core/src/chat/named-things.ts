import type { DraftQuote, NamedThing } from "@novogent/api/schemas/drafts";

import { foldName } from "../groups/mentions.ts";

export type { NamedThing };

/** A thing a sent message names: what it is, and what it was called then. */
export type SentThing = NamedThing & { label: string };

/**
 * Opens the part of a message that tells its Bot which topic, task or file the words mean. The words
 * hold only the name, which two of them may share, and what is read runs with the person's rights.
 */
const OPENING = "Named in this message:";
const WAYS = {
  topic: "Read it with the Novogent action `bots.history`.",
  card: "Read it with the Novogent action `board.card`.",
  file: "It is in the working folder.",
} as const;

const line = ({ kind, id, botId, label }: SentThing): string => {
  const name = JSON.stringify(label.replace(/\s+/g, " ").trim());
  if (kind === "topic")
    return `- Topic ${name}, topic \`${id}\` of botId \`${botId}\`. ${WAYS.topic}`;
  if (kind === "card") return `- Task ${name}, id \`${id}\` of botId \`${botId}\`. ${WAYS.card}`;
  return `- File ${name}, path \`${id}\` of botId \`${botId}\`. ${WAYS.file}`;
};

const KINDS = { Topic: "topic", Task: "card", File: "file" } as const;
const LINE =
  /^- (Topic|Task|File) ("(?:[^"\\]|\\.)*"), (?:topic|id|path) `([^`]+)` of botId `([^`]+)`\. /;

/** The things named among `quotes` as the last part of the message; empty without any. */
export function thingsBlock(quotes: readonly DraftQuote[]): string {
  const lines = quotes.flatMap(({ text, thing }) =>
    thing ? [line({ ...thing, label: text })] : [],
  );
  return lines.length ? [OPENING, "", ...lines].join("\n") : "";
}

/** The things a sent message names, apart from its words; null for a message that names none. */
export function splitThings(message: string): { text: string; things: SentThing[] } | null {
  const at = message.lastIndexOf(`${OPENING}\n\n`);
  if (at < 0 || (at > 0 && message[at - 1] !== "\n")) return null;
  const things: SentThing[] = [];
  for (const each of message
    .slice(at + OPENING.length)
    .trim()
    .split("\n")) {
    const [, kind, name, id, botId] = LINE.exec(each) ?? [];
    if (!kind || !name || !id || !botId) return null;
    let label: unknown;
    try {
      label = JSON.parse(name);
    } catch {
      return null;
    }
    things.push({ kind: KINDS[kind as keyof typeof KINDS], id, botId, label: String(label) });
  }
  return { text: message.slice(0, at).trimEnd(), things };
}

/** Something the "@" list offers besides the Bots, with when it last moved (epoch ms). */
export type AtThing = SentThing & { at: number | null };

/** How many of one kind the list shows at once. */
const AT_SHOWN = 5;

/** The things whose name has a word that starts with what was typed after "@", the latest first. */
export function matchingThings(query: string, things: readonly AtThing[]): AtThing[] {
  const typed = foldName(query);
  return things
    .filter(({ id, label }) => {
      // A path with a backtick would end the code it is written in.
      if (id.includes("`") || !label.trim()) return false;
      return foldName(label)
        .split(/[^\p{L}\p{N}]+/u)
        .some((word) => word.startsWith(typed));
    })
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, AT_SHOWN);
}
