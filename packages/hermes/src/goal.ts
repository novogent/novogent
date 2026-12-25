import { z } from "zod";

// What ends a chat's goal, as Hermes keeps it (`GoalContract` in `hermes_cli/goals/manager.py`), and
// the `/goal` line that has Hermes write it (`hermes_cli/goal_command.py`).

/** What a goal's check goes by, each empty when nothing was said. */
export interface GoalTerms {
  /** What must be true for the goal to be done, with whatever proves it. */
  done: string;
  /** What must stay as it is. */
  doNot: string;
  /** What the work keeps to. */
  within: string;
  /** When to stop and ask. */
  stopIf: string;
}

const words = z.string().nullish();
export const goalContractSchema = z.object({
  outcome: words,
  verification: words,
  constraints: words,
  boundaries: words,
  stop_when: words,
});

/** Hermes's contract and the criteria added to it later, as the parts a person reads. */
export function toGoalTerms(
  title: string,
  contract: z.infer<typeof goalContractSchema> | null | undefined,
  added: readonly string[] | null | undefined,
): GoalTerms {
  // Once a goal was checked, Hermes opens each added criterion with a mark of whether it is met.
  const criteria = (added ?? []).map((each) => each.replace(/^[✓○]\s*/, ""));
  const done = [contract?.outcome, contract?.verification, ...criteria]
    .map((each) => each?.trim().replace(/[.;]+$/, "") ?? "")
    .filter((each) => each && each !== title.trim());
  return {
    done: done.join("; "),
    doNot: contract?.constraints?.trim() ?? "",
    within: contract?.boundaries?.trim() ?? "",
    stopIf: contract?.stop_when?.trim() ?? "",
  };
}

/** First words that make `/goal` something else than a new goal, besides `draft` and `--`. */
const CONTROLS = new Set([
  "resume",
  "continue",
  "unpause",
  "pause",
  "status",
  "show",
  "unwait",
  "subgoals",
  "wait",
  "gate",
  "add",
  "remove",
  "draft",
  "--",
]);
const ALONE = new Set(["", "clear", "stop", "done"]);

/**
 * The argument of `/goal` so that Hermes also writes from the sentence when the goal is done, what
 * to leave alone and when to stop. When its side model gives nothing, the goal runs without them. A
 * goal of several lines says its own terms and goes as it is.
 */
export function draftedGoal(arg: string): string {
  const goal = arg.trim();
  const [verb = ""] = goal.toLowerCase().split(/\s/, 1);
  const own = CONTROLS.has(verb) || ALONE.has(goal.toLowerCase()) || goal.includes("\n");
  return own ? arg : `draft ${goal}`;
}
