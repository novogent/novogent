import type { Repair } from "@novogent/api/schemas/repairs";

import { connectionName } from "../connections/catalog.ts";

/** The words of a repair, the same in its note and in For you. */
export type RepairKey =
  | "notifications.note.repair.credit"
  | "notifications.note.repair.key"
  | "notifications.note.repair.signIn"
  | "notifications.note.repair.model"
  | "notifications.note.repair.none"
  | "notifications.note.repair.down"
  | "notifications.note.repair.ending"
  | "notifications.note.repair.waits"
  | "notifications.note.repair.waitsMore";

type Say = (key: RepairKey, values?: Record<string, string | number>) => string;

const NAMED = 3;

/** What needs a person: "Gmail needs you to sign in again". */
export const repairTitle = (
  { kind, cause, name }: Pick<Repair, "kind" | "cause" | "name">,
  t: Say,
) =>
  t(`notifications.note.repair.${cause}`, {
    name: kind === "connection" ? connectionName(name) : name,
  });

/** Which routines cannot run until then, the first few by name; empty when none waits. */
export function repairWaits(
  routines: readonly string[],
  t: Say,
  join: (names: string[]) => string,
): string {
  if (routines.length === 0) return "";
  const names = join(routines.slice(0, NAMED).map((name) => name.replace(/\s+/g, " ").trim()));
  const more = routines.length - NAMED;
  return more > 0
    ? t("notifications.note.repair.waitsMore", { names, count: more })
    : t("notifications.note.repair.waits", { names });
}
