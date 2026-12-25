import { routines } from "@novogent/hermes";

import { currentPerson } from "../access/access";
import { authorityOf } from "../access/authority";
import { runRoutineAction } from "../company/ability-dispatch";
import type { Run } from "../company/callbacks";
import type { CompanySource } from "../company/installations";
import { readMemoryRow } from "./runtime";

/** The instruction of the memory Bot's daily review, which also tells it from a person's routine. */
export const REVIEW_PROMPT =
  "Run your memory review now: go through the conversations since your last review and keep the company's memory correct, current and short, as your instructions describe.";

/**
 * Whether nobody but the server and the owners ever set what this routine of the Bot does. The
 * review's instruction is public, so it proves nothing about who wrote it.
 */
export async function setByOwners(
  source: CompanySource,
  botId: string,
  routineId: string,
): Promise<boolean> {
  const userId = await authorityOf(source.db, { kind: "routine", botId, routineId });
  // The server makes the review with no one on record.
  if (userId === undefined) return true;
  return userId !== null && (await currentPerson(source, userId))?.superadmin === true;
}

/**
 * Whether the routine is the memory Bot's own review, which reaches memories no single person may
 * open. One a person wrote, whose instruction they changed, or that a check or another routine's
 * result hands more to read, is their work instead.
 */
export async function isMemoryReview(
  source: CompanySource,
  botId: string,
  run: Run | null | undefined,
): Promise<boolean> {
  if (run?.kind !== "routine" || (await readMemoryRow(source.db))?.memoryBot !== botId)
    return false;
  if (!(await setByOwners(source, botId, run.id))) return false;
  const found = await runRoutineAction(source, botId, { op: "get", routineId: run.id }).catch(
    () => null,
  );
  return (
    found?.op === "get" &&
    found.value.job.prompt === REVIEW_PROMPT &&
    found.value.check === null &&
    routines.readsFirst(found.value.job).others.length === 0
  );
}
