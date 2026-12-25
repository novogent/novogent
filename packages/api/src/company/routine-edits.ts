import { isDeepStrictEqual } from "node:util";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { z } from "zod";

import { ROUTINE_EDIT_FIELDS, type RoutineEditField } from "../schemas/routine-edit";
import { modelPickSchema, thinkingSchema } from "../schemas/models";
import { startsWhenSchema } from "../schemas/routine-starts";
import {
  routineCheckSchema,
  routineGroupSchema,
  routineIfMissedSchema,
  whenSchema,
  type Routine,
} from "../schemas/routines";
import { latestEntry, NotUndoable, routineOf } from "./audit";
import type { RoutineAction } from "./routine-actions";

// What a Bot changes about a routine, in the change log with its undo (ADR-004): a Bot that adds a
// check or a longer interval by itself has to be easy to take back. Hermes keeps no older job.

/** The audit subject of a Bot's change to a routine; the record is `<bot>/<routine>`. */
export const ROUTINE_EDIT = "routineEdit";

export const routineEditSchema = z.object({
  name: z.string(),
  instruction: z.string(),
  /** Null for a schedule none of the picked forms says, which cannot be written back. */
  when: whenSchema.nullable(),
  timezone: z.string().nullable(),
  model: modelPickSchema.nullable(),
  thinking: thinkingSchema,
  watch: z.string().nullable(),
  onlyAfterChanges: z.boolean(),
  startsWhen: startsWhenSchema.nullable().default(null),
  ifMissed: routineIfMissedSchema,
  remembers: z.boolean(),
  startsFrom: z.string().nullable(),
  check: routineCheckSchema.nullable(),
  groupId: routineGroupSchema.nullable().default(null),
  on: z.boolean(),
});
type RoutineEdit = z.infer<typeof routineEditSchema>;

export function editOf(routine: Routine): RoutineEdit {
  const { schedule, status, check, group, ...rest } = routine;
  return routineEditSchema.parse({
    ...rest,
    when: whenSchema.safeParse(schedule).data ?? null,
    // A check set outside the working folder is not Novogent's to write back.
    check: check?.managed ? (routineCheckSchema.safeParse(check).data ?? null) : null,
    groupId: group?.id ?? null,
    on: status !== "paused",
  });
}

export const editedFields = (before: RoutineEdit, after: RoutineEdit): RoutineEditField[] =>
  ROUTINE_EDIT_FIELDS.filter((field) => !isDeepStrictEqual(before[field], after[field]));

/** Records what differs between the two; nothing when nothing does. */
export async function recordEdit(
  db: Database,
  actor: Actor,
  before: Routine,
  after: Routine,
  undoes: string | null = null,
): Promise<void> {
  const [was, is] = [editOf(before), editOf(after)];
  if (!undoes && editedFields(was, is).length === 0) return;
  await db.transaction(async (tx) => {
    await recordChange(tx, {
      actor,
      at: await entryMoment(tx, Date.now()),
      subject: ROUTINE_EDIT,
      subjectId: `${after.botId}/${after.id}`,
      before: was,
      after: is,
      undoes,
    });
  });
}

/** What the change replaced, when `id` is such an entry; only the latest one can be undone. */
export async function replacedRoutine(db: Pick<Database, "select">, id: string) {
  const entry = await latestEntry(db, id, ROUTINE_EDIT);
  if (!entry) return null;
  if (entry.undoes !== null) throw new NotUndoable(id);
  return {
    ...routineOf(entry.subjectId),
    before: routineEditSchema.parse(entry.before),
    after: routineEditSchema.parse(entry.after),
  };
}

type Fields = Omit<Extract<RoutineAction, { op: "update" }>, "op" | "routineId"> & {
  groupId?: string | null;
};

/**
 * What to write so the routine is as it was before entry `id`. A person's own change since is not in
 * the log, so a routine that no longer stands as the Bot left it is refused.
 */
export function changeBack(
  id: string,
  { before, after }: { before: RoutineEdit; after: RoutineEdit },
  now: RoutineEdit,
): { fields: Fields; on: boolean | null } {
  if (editedFields(after, now).length > 0) throw new NotUndoable(id);
  const changed = new Set(editedFields(before, after));
  const { when, timezone, on, ...rest } = before;
  // Hermes takes neither back: a schedule in words of its own, and a zone set where none was.
  if ((changed.has("when") && !when) || (changed.has("timezone") && !timezone))
    throw new NotUndoable(id);
  const fields: Fields = {
    ...rest,
    ...(when ? { when } : {}),
    ...(timezone ? { timezone } : {}),
  };
  for (const field of ROUTINE_EDIT_FIELDS)
    if (field !== "on" && !changed.has(field)) delete fields[field];
  return { fields, on: changed.has("on") ? on : null };
}
