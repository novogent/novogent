import type { SavedMessage } from "@novogent/api/schemas/saved-messages";
import { SAVED_NAME_MAX } from "@novogent/api/schemas/saved-messages";

import { foldText } from "./find.ts";
import { readableLine } from "./markdown.ts";

/** The first words a saved message is called by until its person names it. */
const FIRST_WORDS = 48;

/** What a saved message is called when nobody named it: the first words of its first line. */
export function savedName(text: string): string {
  const first = text.split("\n").find((line) => line.trim()) ?? "";
  const line = (readableLine(first).trim() || first.trim()).slice(0, SAVED_NAME_MAX);
  if (line.length <= FIRST_WORDS) return line;
  const cut = line.lastIndexOf(" ", FIRST_WORDS);
  return `${line.slice(0, cut > FIRST_WORDS / 2 ? cut : FIRST_WORDS).trimEnd()}…`;
}

/** The saved messages a chat with the Bot offers: those for every chat and those of this Bot. */
export const savedFor = (messages: readonly SavedMessage[], botId: string): SavedMessage[] =>
  messages.filter((message) => message.botId === null || message.botId === botId);

/** Those whose name or words hold every word of `query`, in the order they stand. */
export function searchSaved(messages: readonly SavedMessage[], query: string): SavedMessage[] {
  const words = foldText(query).folded.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...messages];
  return messages.filter(({ name, text }) => {
    const { folded } = foldText(`${name}\n${text}`);
    return words.every((word) => folded.includes(word));
  });
}

/**
 * What a "/" at the start of the message box looks for among the saved messages, in any script,
 * unlike a command's name; null where the text is no longer one word after it.
 */
export function savedQuery(text: string): string | null {
  const match = /^\/([^\s/]{0,40})$/u.exec(text);
  return match ? (match[1] ?? "") : null;
}

/** The message box after a saved message was picked: its words follow any that were typed. */
export const withSaved = (draft: string, text: string): string =>
  draft.trim() ? `${draft.trimEnd()}\n\n${text}` : text;
