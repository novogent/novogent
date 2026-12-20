import type { AnswerStyle } from "@novogent/api/schemas/bots";

// A Bot's instructions are its SOUL.md, which a person reads and edits whole. Novogent writes only
// their opening, who the Bot is (`@novogent/api/schemas/instructions`), and rewrites it when the
// name or the purpose changes, as long as the person left it as it was.

/** Whether `soul` starts with `opening` as Novogent writes it, on lines of its own. */
export function opensWith(soul: string, opening: string): boolean {
  if (!opening || !soul.startsWith(opening)) return false;
  const rest = soul.slice(opening.length);
  return rest === "" || rest.startsWith("\n");
}

/** `soul` with its opening replaced; what the person wrote after it stays as it is. */
export function reopened(soul: string, from: string, to: string): string {
  const rest = soul.slice(from.length);
  return from && to ? to + rest : [to, rest.trimStart()].filter(Boolean).join("\n\n");
}

/** Spaces and line breaks at the end say nothing to the Bot, so they are no change. */
export const sameText = (a: string, b: string) => a.trimEnd() === b.trimEnd();

export const sameAnswerStyle = (a: AnswerStyle, b: AnswerStyle) =>
  a.tone === b.tone && a.length === b.length && a.rules.trim() === b.rules.trim();
