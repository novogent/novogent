import type { PlanAccount, PlanWindow, Service } from "@novogent/api/schemas/accounts";

// How much of a subscription plan is left, said briefly: "Plenty left this week · resets Tue",
// "12% left · resets 5 PM", "All used". The words come from each client's catalog; this module
// decides which words and which numbers.

/** Under this percentage the plan reads as low and its gauge turns warm. */
export const PLAN_LOW_BELOW = 20;
/** From this percentage the plan reads as plenty. */
export const PLAN_PLENTY_FROM = 50;

export type PlanLevel = "empty" | "low" | "some" | "plenty";

/** When a window starts again, as briefly as it can be said. */
export type ResetWhen =
  | { kind: "minutes"; minutes: number }
  | { kind: "today"; at: Date }
  | { kind: "tomorrow"; at: Date }
  | { kind: "weekday"; at: Date }
  | { kind: "date"; at: Date };

export interface PlanSummary {
  level: PlanLevel;
  /** Percent left of the tightest window. */
  left: number;
  /** The period it covers, dropped when the plan is low: the percentage matters then. */
  period: PlanWindow["period"];
  reset: ResetWhen | null;
}

const MINUTE = 60_000;
const DAY = 86_400_000;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Days from `now`'s calendar day to `at`'s, in the device's own time zone. */
export const daysBetween = (now: Date, at: Date) =>
  Math.round((startOfDay(at) - startOfDay(now)) / DAY);

export function resetWhen(at: Date, now: Date): ResetWhen {
  const ms = at.getTime() - now.getTime();
  if (ms < 60 * MINUTE) return { kind: "minutes", minutes: Math.max(1, Math.round(ms / MINUTE)) };
  const days = daysBetween(now, at);
  if (days <= 0) return { kind: "today", at };
  if (days === 1) return { kind: "tomorrow", at };
  if (days <= 7) return { kind: "weekday", at };
  return { kind: "date", at };
}

export function levelOf(left: number): PlanLevel {
  if (left <= 0) return "empty";
  if (left < PLAN_LOW_BELOW) return "low";
  if (left >= PLAN_PLENTY_FROM) return "plenty";
  return "some";
}

/**
 * The plan line for a service's windows, led by the tightest one over the whole account; a window
 * that caps one model family never leads it. Null without such a window.
 */
export function planSummary(windows: readonly PlanWindow[], now = new Date()): PlanSummary | null {
  const tightest = windows.reduce<PlanWindow | null>(
    (a, b) => (b.family !== null ? a : a === null || b.left < a.left ? b : a),
    null,
  );
  if (!tightest) return null;
  const level = levelOf(tightest.left);
  return {
    level,
    left: tightest.left,
    period: level === "low" || level === "empty" ? null : tightest.period,
    reset: tightest.resetsAt ? resetWhen(tightest.resetsAt, now) : null,
  };
}

/** One signed-in account's limits, as every place that lists them shows it. */
export interface PlanMeter {
  /** Its place among the service's accounts from 1, or null when the service has one. */
  account: number | null;
  state: PlanAccount["state"];
  windows: PlanWindow[];
  /** When an account at its limit is back. */
  backAt: Date | null;
  /** Set when the windows are an older reading, because a newer one cannot be had. */
  readAt: Date | null;
}

type Planned = Pick<
  Service,
  "kind" | "plan" | "planAccounts" | "planLast" | "restingUntil" | "expiredSignIn"
>;

/**
 * The limits of a service, one meter per account. A signed-in account always has one, so that one
 * that reports nothing says so; a key or a server has one only when its limits are known.
 */
export function planMeters(service: Planned): PlanMeter[] {
  if (service.planAccounts.length > 0) {
    return service.planAccounts.map(({ state, windows, resetsAt }, index) => ({
      account: index + 1,
      state,
      windows,
      backAt: resetsAt,
      readAt: null,
    }));
  }
  const last = service.plan.length > 0 ? null : service.planLast;
  const windows = last?.windows ?? service.plan;
  const state = service.expiredSignIn
    ? "unavailable"
    : service.restingUntil
      ? "limited"
      : windows.length > 0
        ? "ready"
        : "unknown";
  if (service.kind !== "account" && state === "unknown") return [];
  return [
    { account: null, state, windows, backAt: service.restingUntil, readAt: last?.readAt ?? null },
  ];
}
