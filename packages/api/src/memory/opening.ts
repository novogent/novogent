import { parseMemoryKey, peerOf, PERSON_PEER, type MemoryRef } from "@novogent/memory";

import type { Access } from "../access/access";
import { parseMember } from "../company/organization";

// Who opens which memory and which fact in it (ADR-026, ADR-029), for the memory pages and for the
// lines under a reply.

/** Whether the caller leads the team `lead` names: themselves, or through a Bot they manage. */
export function leads(access: Access, lead: string): boolean {
  const { kind, ref } = parseMember(lead);
  return kind === "bot" ? access.may(ref, "manage") : ref === access.person?.id;
}

/** Whether the caller may open the memory. A group's is for whoever takes part, which Hermes knows. */
export function opensMemory(access: Access, ref: MemoryRef): boolean {
  switch (ref.kind) {
    case "company":
      return true;
    case "person":
      return ref.userId === access.person?.id;
    case "bot":
      return access.owner;
    case "team":
      return access.owner || leads(access, ref.lead);
    case "group":
      return false;
  }
}

/** Whether a fact is about the caller, who may open and change it in whichever memory keeps it. */
export const aboutCaller = (access: Access, observed: string): boolean =>
  access.person !== null && observed === peerOf({ kind: "person", userId: access.person.id });

/**
 * Whether the caller may open a fact of `memory` about `observed`, in the group `room` when they
 * read it there. `several`: the company has more accounts than one, so what is about another person
 * is that person's alone.
 */
export function opensFact(
  access: Access,
  fact: { memory: string; observed: string },
  { room, several }: { room: string | null; several: boolean },
): boolean {
  if (aboutCaller(access, fact.observed)) return true;
  if (several && fact.observed.startsWith(PERSON_PEER)) return false;
  const ref = parseMemoryKey(fact.memory);
  if (!ref) return false;
  return ref.kind === "group" ? ref.roomId === room : opensMemory(access, ref);
}
