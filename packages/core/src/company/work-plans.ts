import type { PartState, PlanPart } from "@novogent/api/schemas/work-plans";

type Placed = Pick<PlanPart, "number" | "after">;

/** The parts in the order they can start: each group beside each other, after the group before it. */
export function planGroups<Part extends Placed>(parts: readonly Part[]): Part[][] {
  const depths = new Map<number, number>();
  const groups: Part[][] = [];
  // A part starts only after parts with smaller numbers, so one pass finds every depth.
  for (const part of parts.toSorted((a, b) => a.number - b.number)) {
    const depth = Math.max(0, ...part.after.map((each) => (depths.get(each) ?? -1) + 1));
    depths.set(part.number, depth);
    (groups[depth] ??= []).push(part);
  }
  return groups.filter(Boolean);
}

const STOPPABLE: ReadonlySet<PartState> = new Set(["running", "next", "later", "putOff"]);

export const planDone = (parts: readonly Pick<PlanPart, "state">[]): number =>
  parts.filter(({ state }) => state === "done").length;
/** A plan with an open part can be held. */
export const canStopPlan = (parts: readonly Pick<PlanPart, "state">[]): boolean =>
  parts.some(({ state }) => STOPPABLE.has(state));
/** A plan with a held or failed part can go on. */
export const canResumePlan = (parts: readonly Pick<PlanPart, "state">[]): boolean =>
  parts.some(({ state }) => state === "held" || state === "failed");
