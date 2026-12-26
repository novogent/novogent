import type { AnswerStyle } from "./bots.ts";

// How a Bot's instructions (its SOUL.md) begin, the same wherever a Bot is made: the editor, a
// template and a company's plan.

/** The opening of a Bot's instructions: its name and what it is for. Empty while it has no name. */
export function instructionsOpening(name: string, role: string): string {
  const called = name.trim();
  if (!called) return "";
  const focus = role.trim().replace(/[.\s]+$/, "");
  return `# ${called}\n\nYou are ${called}.${focus ? ` You help with: ${focus}.` : ""}`;
}

/** The instructions a new Bot starts with: its opening, then what its template brings. */
export const startingInstructions = (opening: string, rest = "") =>
  [opening, rest.trim()].filter(Boolean).join("\n\n");

/** Nothing chosen: the Bot answers as its instructions say. */
export const AS_INSTRUCTED: AnswerStyle = { tone: null, length: null, rules: "" };
