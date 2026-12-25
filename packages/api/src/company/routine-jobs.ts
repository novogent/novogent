import { routineJobSchema, type RoutineJob } from "../schemas/routines";

// A ready routine that reads a person's mail or calendar says which one it is on the first line of
// its instruction, as the reviews do. Novogent's plugin reads that line and keeps the run to what the
// job needs (`hermes-plugin/fence.py`), so no words of a mail and no edit of the routine lift it.

const MARK = /^\s*\[novogent:job:([a-z-]{1,40})\]\s*/;

export const jobMark = (job: RoutineJob): string => `[novogent:job:${job}]`;

/** The ready job an instruction is marked as; null for any other routine. */
export function jobOf(prompt: string | null | undefined): RoutineJob | null {
  const found = MARK.exec(prompt ?? "")?.[1];
  return routineJobSchema.safeParse(found).data ?? null;
}

/** The instruction as people and Bots read it, without the mark. */
export const plainInstruction = (prompt: string | null | undefined): string =>
  (prompt ?? "").replace(MARK, "").trim();

/** The instruction as Hermes keeps it. Whatever mark the text brings gives way to `job`. */
export const withJob = (job: RoutineJob | null, instruction: string): string =>
  job ? `${jobMark(job)}\n${plainInstruction(instruction)}` : instruction;
