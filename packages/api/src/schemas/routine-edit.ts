import { z } from "zod";

/** The parts of a routine whose change by a Bot the change log keeps, so its undo brings them back. */
export const ROUTINE_EDIT_FIELDS = [
  "name",
  "instruction",
  "when",
  "timezone",
  "model",
  "thinking",
  "watch",
  "onlyAfterChanges",
  "startsWhen",
  "ifMissed",
  "remembers",
  "startsFrom",
  "check",
  "groupId",
  "on",
] as const;
export const routineEditFieldSchema = z.enum(ROUTINE_EDIT_FIELDS);
export type RoutineEditField = z.infer<typeof routineEditFieldSchema>;
