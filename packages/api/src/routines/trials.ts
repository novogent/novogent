import { shortArgs, type routineTrials } from "@novogent/hermes";

import { draftOf } from "../company/decisions";
import type { RoutineTrial } from "../schemas/routine-trials";

const ms = (seconds: number | null) => (seconds === null ? null : Math.round(seconds * 1000));

/** A trial as every client shows it. Its messages read as the drafts a person would send. */
export function toTrial(reading: routineTrials.TrialReading): RoutineTrial {
  return {
    status: reading.running ? "running" : reading.failed === null ? "done" : "failed",
    startedAt: ms(reading.startedAt),
    runs: reading.runs,
    twice: reading.twice,
    output: reading.failed === null ? reading.output : null,
    reason: reading.failed,
    held: reading.held.map(({ kind, tool, args }) => {
      const short = shortArgs(tool, args);
      const { to, words } = draftOf(tool, args);
      return {
        kind,
        tool,
        ...(short ? { args: short } : {}),
        // Hermes's message to another Bot names it as `target`.
        to: tool === "message_agent" && typeof args.target === "string" ? args.target : to,
        words,
      };
    }),
    untried: reading.untried,
  };
}
