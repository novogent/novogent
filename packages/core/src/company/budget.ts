import type { AppRouterClient } from "@novogent/api/routers/index";
import type { BudgetMonth, BudgetScope, BudgetStopper } from "@novogent/api/schemas/budget";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever spend, a budget or a stop changes, so a client reads them again. */
export function useBudgetTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "budget", onChange });
}

/** How far a budget is used: none set, under its warning share, past it, or at its limit. */
export type BudgetLevel = "none" | "under" | "near" | "reached";

export interface BudgetStanding {
  rule: BudgetMonth["rules"][number] | null;
  spentCents: number;
  /** The spent share of the limit, 0 to 1 and beyond; null without a budget. */
  share: number | null;
  level: BudgetLevel;
}

/** The company's budget scope. */
export const COMPANY_SCOPE: BudgetScope = { botId: null, team: null };

/**
 * Where the company's budget, a Bot's or a team's stands in a month, this one or the month before.
 * The thresholds are the server's: people are told from `warnPercent` of the limit, and its Bots
 * stop at the limit.
 */
export function budgetStanding(state: BudgetMonth, scope: BudgetScope): BudgetStanding {
  const { botId, team } = scope;
  const rule = state.rules.find((each) => each.botId === botId && each.team === team) ?? null;
  const dollars =
    team !== null
      ? (state.teams.find((each) => each.lead === team)?.spent ?? 0)
      : botId === null
        ? state.spent
        : (state.bots.find((bot) => bot.botId === botId)?.spent ?? 0);
  const spentCents = Math.round(dollars * 100);
  if (!rule) return { rule, spentCents, share: null, level: "none" };
  const warnAt = Math.ceil((rule.limitCents * rule.warnPercent) / 100);
  return {
    rule,
    spentCents,
    share: spentCents / rule.limitCents,
    level: spentCents >= rule.limitCents ? "reached" : spentCents >= warnAt ? "near" : "under",
  };
}

export type { BudgetStopper };

/** What holds a Bot's new work: the company-wide pause, or the budget or plan that stopped it. */
export type SendStop = BudgetStopper | "paused";

/**
 * Why the server refused a send: the company is paused (the API's `PAUSED`) or a budget stopped
 * the Bot (`BUDGET_STOPPED`, naming the budget); null for any other failure.
 */
export function sendStopOf(error: unknown): SendStop | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  if (error.code === "PAUSED") return "paused";
  if (error.code !== "BUDGET_STOPPED" || !("data" in error)) return null;
  if (!error.data || typeof error.data !== "object") return null;
  const by = "by" in error.data ? error.data.by : null;
  switch (by) {
    case "bot":
    case "team":
    case "teamPause":
    case "company":
    case "plan":
      return by;
    default:
      return null;
  }
}
