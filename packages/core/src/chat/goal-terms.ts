import type { Goal } from "@novogent/api/schemas/chat";

export type GoalTerms = Goal["terms"];

/** The order a person reads a goal's terms in. */
export const GOAL_TERMS = ["done", "doNot", "within", "stopIf"] as const;

/** Hermes's own words for each term, one line each. */
const LINES: Record<(typeof GOAL_TERMS)[number], string> = {
  done: "verify",
  doNot: "constraints",
  within: "boundaries",
  stopIf: "stop when",
};

/** Hermes reads a line as a term by the short words before its first colon; an address is none. */
const TERM_LIKE = /^([a-z_ ]{1,15}):(?!\/\/)/i;

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The `/goal` line that sets a goal with these terms. Hermes changes no single term of a running
 * goal, so this sets it again, and its turns start from zero. The dashes keep a title that opens
 * with a word like "pause" a title.
 */
export function goalLine(title: string, terms: GoalTerms): string {
  const lines = GOAL_TERMS.flatMap((term) => {
    const value = flat(terms[term]);
    return value ? [`${LINES[term]}: ${value}`] : [];
  });
  return [`-- ${flat(title).replace(TERM_LIKE, "$1 -")}`, ...lines].join("\n");
}
