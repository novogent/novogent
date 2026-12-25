import type { CheckedLine } from "@novogent/db/schema/checks";
import { kanban } from "@novogent/hermes";
import { z } from "zod";

import { CHECK_ROUNDS, type CardView } from "../schemas/board";
import { boardDesk, CardRefused } from "./board";
import type { Run } from "./callbacks";
import { changesOf } from "./card-runs";
import {
  addVerdict,
  checkOf,
  lastVerdict,
  nextRound,
  profileOf,
  setMaker,
  verdictsOf,
  type VerdictRow,
} from "./checks";
import { companyCard, nativeCard, workerCardId } from "./company-board";
import type { CompanySource } from "./installations";

// A card another Bot checks (ADR-024). Hermes runs the review: the Bot that did the work asks for
// it, Hermes starts the checker on the card, and the checker completes it or sends it back. What
// Hermes cannot hold is held here: that the check happens, that each line gets a verdict with proof,
// that an open line sends the card back, and that a third failed check in a row goes to a person.

/** What a Bot is about to do to end its part of its own card. */
export const endCardArgs = z.strictObject({
  how: z.enum(["complete", "review", "changes"]),
  /** Whom it hands the card to, as the Bot wrote it, so that a wrong name is answered with the right one. */
  reviewer: z.string().nullish(),
});

type Ending = { allowed: true } | { allowed: false; message: string };

interface Checked {
  card: CardView;
  checker: string;
  /** Hermes started this run to review the work, since then (ms). */
  since: number | null;
  verdicts: VerdictRow[];
}

/** The run's own card when another Bot checks it; null for every other card. */
async function checkedCard(source: CompanySource, cardId: string): Promise<Checked | null> {
  const check = await checkOf(source.db, cardId);
  if (!check) return null;
  const [card, { detail }, judged, changes] = await Promise.all([
    companyCard(source, cardId),
    nativeCard(source, cardId),
    verdictsOf(source.db, cardId),
    changesOf(source.db, cardId),
  ]);
  // A check of the task as it was before it changed says nothing about the task as it is.
  const changed = changes.at(-1)?.at;
  const verdicts = changed ? judged.filter(({ at }) => at > changed) : judged;
  if (!card.check || card.doneWhen.length === 0) return null;
  const since = kanban.reviewSince(detail);
  return {
    card,
    checker: check.checkerBotId,
    since: since === null ? null : since * 1000,
    verdicts,
  };
}

/** What the check that runs now found, once its Bot reported it. */
const foundNow = ({ verdicts, since }: Checked): VerdictRow | undefined => {
  const last = lastVerdict(verdicts);
  return since !== null && last?.begun === since ? last : undefined;
};

const handOffTo = (profile: string) =>
  `Another Bot checks this card before it is done. When the work meets every line, call kanban_request_review with reviewer "${profile}", your whole result as the summary and its files as artifacts. Do not complete the card yourself.`;

const NOBODY_CHECKS =
  "The Bot that should check this card cannot do it now, and it may not be done unchecked. Finish the work, then call kanban_block with kind needs_input: say what stands ready and where, and that a person should choose another Bot to check it or take the check off.";

/**
 * Whether a Bot may end its part of its own card this way. Work with a check goes to the checker, and
 * the checker ends the card only by the verdict it gave. A card with no check ends as Hermes has it.
 */
export async function endCard(
  source: CompanySource,
  botId: string,
  run: Run | null | undefined,
  { how, reviewer }: z.infer<typeof endCardArgs>,
): Promise<Ending> {
  if (run?.kind !== "card") return { allowed: true };
  const cardId = await workerCardId(source, botId, run.id);
  const checked = await checkedCard(source, cardId);
  if (!checked) return { allowed: true };
  const no = (message: string): Ending => ({ allowed: false, message });
  if (checked.since !== null) {
    const found = foundNow(checked);
    if (!found) return no(`Report what you found first. ${howToReport(checked.card)}`);
    if (how === "complete" && found.passed) return { allowed: true };
    if (how === "changes" && !found.passed && found.round < CHECK_ROUNDS) return { allowed: true };
    return no(nextStep(found));
  }
  if (how === "changes") return { allowed: true };
  const profile = checked.card.check?.able ? await profileOf(source.db, checked.checker) : null;
  if (!profile) return no(NOBODY_CHECKS);
  if (how !== "review" || reviewer !== profile) return no(handOffTo(profile));
  await setMaker(source.db, cardId, botId);
  return { allowed: true };
}

const numbered = (lines: readonly string[]) =>
  lines.map((line, index) => `${index + 1}. ${line}`).join("\n");

const openPoints = (lines: readonly CheckedLine[]) =>
  lines
    .filter(({ met }) => !met)
    .map(({ text, proof }) => `- ${text}: ${proof}`)
    .join("\n");

const howToReport = (card: CardView) =>
  `Call run_novogent_action with action "board.reportCheck" and the input {"id": "${card.id}", "lines": [{"met": true or false, "proof": "the file, link or sentence that shows it, or what is missing"}], "left": "what stays open once it is done, if anything"}, with one entry for each of these ${card.doneWhen.length} lines in this order:\n${numbered(card.doneWhen)}\nWrite proof and left in the language of the card. The answer says what to do next.`;

/** What the checker does with its verdict, in Hermes's own tools. */
function nextStep({ passed, round }: Pick<VerdictRow, "passed" | "round">): string {
  if (passed)
    return "Every line is met. Call kanban_complete now, with the result of the Bot that did the work, whole and in its words, as both result and summary: the cards that wait for this one read it there.";
  if (round < CHECK_ROUNDS)
    return "A line is open, so the work is not accepted. Call kanban_request_changes now. Name in the reason each open line and what exactly is missing, so that the Bot can finish it without asking.";
  return 'This was the third check in a row with an open line, so a person decides now. Do not send the card back again. Call kanban_block now with kind needs_input. Say in the reason, in the language of the card, what stands ready and which points are open, and then ask one question on what to do, in the form "Ask on a card" of the guide\'s references/work.md gives, with your own suggestion as the recommended choice.';
}

/** What a Bot is told at the start of its run on a card another Bot checks; empty for other cards. */
export async function checkNote(source: CompanySource, cardId: string): Promise<string> {
  const checked = await checkedCard(source, cardId);
  if (!checked) return "";
  const { card, since, verdicts } = checked;
  const last = lastVerdict(verdicts);
  const standing =
    "When a person wrote on the card since, their words count over a line they change.";
  if (since !== null)
    return [
      "You check this card. Another Bot did the work, and its result is in the card's earlier attempts. This is no review of code unless the work is code, whatever a skill you hold says about reviews.",
      "Open what the work made: the files, links and records themselves, not only what is said about them. Judge each line on its own. A line that is partly met, or that nothing shows, is not met.",
      "Change nothing in the work and send nothing.",
      howToReport(card),
      standing,
    ].join("\n\n");
  const profile = card.check?.able ? await profileOf(source.db, checked.checker) : null;
  const open = last && !last.passed && last.byKind === "bot" ? openPoints(last.lines) : "";
  return [
    `This card is done when:\n${numbered(card.doneWhen)}`,
    profile ? handOffTo(profile) : NOBODY_CHECKS,
    ...(open
      ? [
          `The last check left these points open:\n${open}\nFinish them, keep what was accepted, and hand the card to the check again.`,
        ]
      : []),
    standing,
  ].join("\n\n");
}

/**
 * Keeps what the checker found and tells it what to do next. A second report in the same run takes
 * the first one's place, and any line that is not met fails the check.
 */
export async function reportCheck(
  source: CompanySource,
  botId: string,
  input: { id: string; lines: readonly { met: boolean; proof: string }[]; left?: string },
): Promise<{ round: number; passed: boolean; next: string }> {
  const checked = await checkedCard(source, input.id);
  if (!checked || checked.since === null || checked.card.botId !== botId)
    throw new CardRefused(input.id);
  const { card, verdicts, since } = checked;
  if (input.lines.length !== card.doneWhen.length)
    throw new LinesDiffer(
      `The card has ${card.doneWhen.length} lines and the report ${input.lines.length}. ${howToReport(card)}`,
    );
  const lines = input.lines.map(({ met, proof }, index) => ({
    text: card.doneWhen[index] ?? "",
    met,
    proof,
  }));
  const passed = lines.every(({ met }) => met);
  const again = foundNow(checked);
  const round = again?.round ?? nextRound(verdicts);
  await addVerdict(
    source.db,
    {
      cardId: card.id,
      makerBotId: card.maker ?? null,
      byKind: "bot",
      byId: botId,
      round,
      begun: since,
      passed,
      lines,
      left: input.left || null,
    },
    again?.id,
  );
  boardDesk(source).changed();
  return { round, passed, next: nextStep({ round, passed }) };
}

/** A report that does not name every line of the card once. */
export class LinesDiffer extends Error {
  override name = "LinesDiffer";
}
