import type { BudgetScope } from "@novogent/api/schemas/budget";
import type { WorkLimits } from "@novogent/api/schemas/work-limits";

export type LimitPeriod = WorkLimits["uses"][number]["period"];

/** Tokens a limit moves by for a Bot without an ordinary day on record. */
const STEP_WITHOUT_USUAL = 50_000;
/** A limit nobody chose yet leaves room for twice the ordinary use. */
const FIRST_TIMES = 2;

/** What the Bots of a budget's scope use in an ordinary day or week; null without a day on record. */
export function usualUse(
  limits: Pick<WorkLimits, "usual">,
  scope: BudgetScope,
  teamBots: readonly string[],
  period: LimitPeriod,
): number | null {
  const covered = limits.usual.filter(({ botId }) =>
    scope.team !== null ? teamBots.includes(botId) : scope.botId === null || scope.botId === botId,
  );
  const day = covered.reduce((sum, { tokens }) => sum + tokens, 0);
  return day > 0 ? day * (period === "week" ? 7 : 1) : null;
}

/** The limit a scope starts from, one step up or down, and how many ordinary periods it makes. */
export const firstLimit = (usual: number | null) =>
  usual === null ? STEP_WITHOUT_USUAL * 10 : usual * FIRST_TIMES;
export const limitStep = (usual: number | null) =>
  usual === null ? STEP_WITHOUT_USUAL : Math.max(1, Math.round(usual / 2));
export const usualTimes = (amount: number, usual: number | null) =>
  usual === null ? null : Math.round((amount / usual) * 10) / 10;
