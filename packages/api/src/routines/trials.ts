import { shortArgs, type routineTrials } from "@novogent/hermes";

import { draftOf } from "../company/decisions";
import { FAILED_MARK, isSilent, plainReason } from "../routers/routines";
import type { RoutineTrial } from "../schemas/routine-trials";

/** The field that names the teammate in the tools a Bot writes one with. */
const TEAMMATE_FIELDS: Record<string, string> = {
  ask_teammate: "teammate",
  message_agent: "target",
};

const ms = (seconds: number | null) => (seconds === null ? null : Math.round(seconds * 1000));

/** A trial as every client shows it. Its messages read as the drafts a person would send. */
export function toTrial(reading: routineTrials.TrialReading): RoutineTrial {
  const output = reading.output?.trim() ?? "";
  // A Bot that could not do the work says so in its answer, as in a real run.
  const failed =
    reading.failed ??
    (output.startsWith(FAILED_MARK) ? output.slice(FAILED_MARK.length).trim() : null);
  const quiet = failed === null && isSilent(output);
  return {
    status: reading.running ? "running" : failed === null ? "done" : "failed",
    startedAt: ms(reading.startedAt),
    runs: reading.runs,
    twice: reading.twice,
    output: failed === null && !quiet ? output || null : null,
    quiet,
    reason: failed === null ? null : plainReason(failed),
    held: reading.held.map(({ kind, tool, args }) => {
      const short = shortArgs(tool, args);
      const { to, words } = draftOf(tool, args);
      const teammate = args[TEAMMATE_FIELDS[tool] ?? ""];
      return {
        kind,
        tool,
        ...(short ? { args: short } : {}),
        to: typeof teammate === "string" ? teammate : to,
        words,
      };
    }),
    untried: reading.untried,
  };
}
