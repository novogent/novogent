import type { MissingPart } from "@novogent/api/schemas/missing-parts";

import { connectionName } from "../connections/catalog.ts";

/** Parts a reply was written without that share a reason, as one line names them. */
export interface MissingGroup {
  why: MissingPart["why"];
  /** The connections' names as people read them. */
  connections: string[];
  /** The Bot's memory is among them. */
  memory: boolean;
}

/**
 * The parts of a reply by reason, so ten connections that failed together make one line. The memory
 * is left out while `memorySaid`: the line over the message box says it then.
 */
export function missingGroups(parts: readonly MissingPart[], memorySaid: boolean): MissingGroup[] {
  const groups = new Map<MissingPart["why"], MissingGroup>();
  for (const { kind, name, why } of parts) {
    if (kind === "memory" && memorySaid) continue;
    const group = groups.get(why) ?? { why, connections: [], memory: false };
    groups.set(why, group);
    if (kind === "memory") group.memory = true;
    else if (name !== null) group.connections.push(connectionName(name));
  }
  return [...groups.values()];
}
