import {
  DONE_LINE_MAX,
  DONE_LINES_MAX,
  type CardVerdict,
  type CardView,
} from "@novogent/api/schemas/board";

/** What done means for a card and the Bot that checks it, as a form holds them. */
export interface CheckDraft {
  /** One point per line, as typed. */
  text: string;
  /** Empty for nobody. */
  checker: string;
}

/** A card's own check as its form starts from it. */
export const checkDraft = (card?: Pick<CardView, "doneWhen" | "check">): CheckDraft => ({
  text: (card?.doneWhen ?? []).join("\n"),
  checker: card?.check?.botId ?? "",
});

/** The points a person typed, one per line, without the bullets or numbers they put before them. */
export const doneLines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)?/, "").trim())
    .filter(Boolean);

/** What keeps the typed points from being saved: too many of them, or one that is too long. */
export function doneProblem(text: string): "tooMany" | "tooLong" | null {
  const lines = doneLines(text);
  if (lines.length > DONE_LINES_MAX) return "tooMany";
  return lines.some((line) => line.length > DONE_LINE_MAX) ? "tooLong" : null;
}

/** What a form sends. Without a point there is nothing to check, so nobody checks it. */
export function checkInput({ text, checker }: CheckDraft): {
  doneWhen: string[];
  checkedBy: string | null;
} {
  const doneWhen = doneLines(text);
  return { doneWhen, checkedBy: doneWhen.length > 0 && checker ? checker : null };
}

/**
 * How a card's work was checked: every check oldest first, what is left once it is done, and
 * whether it was done without a check that accepted it.
 */
export function checkStory(card: Pick<CardView, "status" | "check">): {
  verdicts: CardVerdict[];
  left: string | null;
  unchecked: boolean;
} {
  const verdicts = card.check?.verdicts ?? [];
  const last = verdicts.at(-1);
  return {
    verdicts,
    left: last?.left ?? null,
    unchecked: card.status === "done" && !last?.passed,
  };
}
