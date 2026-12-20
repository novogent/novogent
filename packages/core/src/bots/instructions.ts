import type { AnswerStyle } from "@novogent/api/schemas/bots";

// A Bot's instructions are its SOUL.md, which a person reads and edits whole. Novogent writes only
// their opening, who the Bot is, and rewrites it when the name or the purpose changes, as long as
// the person left it as it was.

/** The opening of a Bot's instructions: its name and what it is for. Empty while it has no name. */
export function instructionsOpening(name: string, role: string): string {
  const called = name.trim();
  if (!called) return "";
  const focus = role.trim().replace(/[.\s]+$/, "");
  return `# ${called}\n\nYou are ${called}.${focus ? ` You help with: ${focus}.` : ""}`;
}

const joined = (opening: string, rest: string) => [opening, rest].filter(Boolean).join("\n\n");

/** The instructions a new Bot starts with: its opening, then the habits its template brings. */
export const startingInstructions = (opening: string, habits = "") =>
  joined(opening, habits.trim());

/** Whether `soul` starts with `opening` as Novogent writes it, on lines of its own. */
export function opensWith(soul: string, opening: string): boolean {
  if (!opening || !soul.startsWith(opening)) return false;
  const rest = soul.slice(opening.length);
  return rest === "" || rest.startsWith("\n");
}

/** `soul` with its opening replaced; what the person wrote after it stays as it is. */
export function reopened(soul: string, from: string, to: string): string {
  const rest = soul.slice(from.length);
  return from && to ? to + rest : joined(to, rest.trimStart());
}

/** Spaces and line breaks at the end say nothing to the Bot, so they are no change. */
export const sameText = (a: string, b: string) => a.trimEnd() === b.trimEnd();

/** Nothing chosen: the Bot answers as its instructions say. */
export const AS_INSTRUCTED: AnswerStyle = { tone: null, length: null, rules: "" };

export const sameAnswerStyle = (a: AnswerStyle, b: AnswerStyle) =>
  a.tone === b.tone && a.length === b.length && a.rules.trim() === b.rules.trim();
