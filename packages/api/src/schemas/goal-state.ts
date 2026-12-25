import { z } from "zod";

import {
  goalStateSchema,
  type GoalKind,
  type GoalRhythm,
  type GoalState,
  type GoalValues,
} from "./company.ts";
import { dayKey } from "./time-zone.ts";

// How a goal stands (ADR-024), from its kind and its newest number. The server judges and every
// client words the same result, so the state and the sentence beside it never disagree.

const DAY_MS = 24 * 60 * 60 * 1000;
/** A number older than this is marked old, and its Bot is asked for the next one: its rhythm and a day. */
const OLD_AFTER_MS: Record<GoalRhythm, number> = {
  day: 2 * DAY_MS,
  week: 8 * DAY_MS,
  month: 32 * DAY_MS,
};
/** Missing by at most this share of the bound is at risk; by more is behind. */
const NEAR = 0.25;
/** The unit of a yes or no goal, whose number is 1 for yes and 0 for no. */
export const YES_NO_UNIT = "yes/no";

/** What decides whether a goal's number is good. */
export type GoalAim = Pick<GoalValues, "target" | "targetTo" | "unit" | "dueDay" | "rhythm"> & {
  kind: GoalKind | null;
  hand: { state: GoalState } | null;
};

/** How a goal stands. `state` is null while it has no number yet. */
export const goalStandingSchema = z.object({
  state: goalStateSchema.nullable(),
  /** The newest number in the goal's unit, and when it was read. */
  value: z.number().nullable(),
  at: z.number().nullable(),
  /** The number is older than the goal's rhythm allows. */
  old: z.boolean(),
  /** A person gave the state, in place of the one the number says. */
  byHand: z.boolean(),
});
export type GoalStanding = z.infer<typeof goalStandingSchema>;

/** How far `value` lies from good, and the bound it misses; null when it is good. */
function missed(aim: GoalAim & { kind: GoalKind }, value: number) {
  const { kind, target } = aim;
  if (kind === "yesNo") return value >= 1 ? null : { by: 1, bound: 1 };
  if (kind !== "atMost" && value < target) return { by: target - value, bound: target };
  const most = kind === "atMost" ? target : kind === "between" ? (aim.targetTo ?? target) : null;
  return most !== null && value > most ? { by: value - most, bound: most } : null;
}

/** Whether a goal's number is due again. A yes stays true, so it does not age. */
export function numberIsOld(
  aim: Pick<GoalAim, "kind" | "rhythm">,
  read: { value: number; at: number },
  now: number,
): boolean {
  if (aim.kind === "yesNo" && read.value >= 1) return false;
  return now - read.at >= OLD_AFTER_MS[aim.rhythm];
}

/**
 * How a goal stands at `now` with its newest number; null while nobody said which way is better. A
 * number in another unit than the goal's is of an earlier goal and counts as none.
 */
export function goalStanding(
  aim: GoalAim,
  newest: { value: number; unit: string; at: number } | null,
  now: number,
  zone: string,
): GoalStanding | null {
  const read = newest?.unit === aim.unit ? newest : null;
  const number = {
    value: read?.value ?? null,
    at: read?.at ?? null,
    old: read !== null && numberIsOld(aim, read, now),
  };
  if (aim.hand) return { ...number, state: aim.hand.state, byHand: true };
  const { kind } = aim;
  if (!kind) return null;
  if (!read) return { ...number, state: null, byHand: false };
  const miss = missed({ ...aim, kind }, read.value);
  const late = aim.dueDay !== null && dayKey(now, zone) > aim.dueDay;
  const near =
    kind === "yesNo"
      ? aim.dueDay !== null
      : miss !== null && miss.by <= Math.abs(miss.bound) * NEAR;
  const state = !miss ? "onTrack" : near && !late ? "atRisk" : "behind";
  return { ...number, state, byHand: false };
}
