import type { Database } from "@novogent/db";
import { budgetReading, budgetRule, COMPANY_BUDGET } from "@novogent/db/schema/budget";
import { appAskUsage } from "@novogent/db/schema/apps";
import { memoryUsage } from "@novogent/db/schema/memory";
import { eq, gte } from "drizzle-orm";

import { latestPause } from "./pause";
import { withToolSpend } from "./tool-charges";
import { monthOf, monthSpend, storedReading, type MonthSpend, type UsageReading } from "./spend";

type Reader = Pick<Database, "select">;

/** A Bot's stored readings, or null when either is not a reading this desk writes. */
export function readings(
  row: { month: string; baseline: unknown; latest: unknown } | undefined,
): { month: string; baseline: UsageReading; latest: UsageReading } | null {
  if (!row) return null;
  const baseline = storedReading(row.baseline);
  const latest = storedReading(row.latest);
  return baseline && latest ? { month: row.month, baseline, latest } : null;
}

export const cents = (dollars: number) => Math.round(dollars * 100);

/** What a month's calls outside the Bots' own work cost: the memory service's and apps' pages'. */
export interface MeteredSpend {
  memory: number;
  apps: number;
}

export async function meteredSpend(db: Reader, month: string): Promise<MeteredSpend> {
  const from = `${month}-01`;
  const [memory, apps] = await Promise.all([
    db
      .select({ day: memoryUsage.day, cost: memoryUsage.cost })
      .from(memoryUsage)
      .where(gte(memoryUsage.day, from)),
    db
      .select({ day: appAskUsage.day, cost: appAskUsage.cost })
      .from(appAskUsage)
      .where(gte(appAskUsage.day, from)),
  ]);
  const sum = (rows: { day: string; cost: number }[]) =>
    rows.reduce((total, row) => (row.day.startsWith(`${month}-`) ? total + row.cost : total), 0);
  return { memory: sum(memory), apps: sum(apps) };
}

// A retired Bot's charge stays with the company. Memory and apps belong to no individual Bot.
export function companyTotal(spends: ReadonlyMap<string, MonthSpend>, metered: MeteredSpend) {
  let total = metered.memory + metered.apps;
  for (const spend of spends.values()) total += spend.total;
  return total;
}

export async function currentSpend(db: Reader, month: string) {
  const spends = new Map<string, MonthSpend>();
  for (const stored of await db.select().from(budgetReading)) {
    const row = readings(stored);
    if (!row) continue;
    const baseline = row.month === month ? row.baseline : row.latest;
    spends.set(stored.botId, monthSpend(month, row.latest, baseline));
  }
  const all = await withToolSpend(db, month, spends);
  const metered = await meteredSpend(db, month);
  return { spends: all, metered, total: companyTotal(all, metered) };
}

/** Why the company starts no model call of its own now: work is paused, or its budget is spent. */
export async function companyHold(db: Reader) {
  if ((await latestPause(db))?.paused) return "paused";
  const [rule] = await db.select().from(budgetRule).where(eq(budgetRule.id, COMPANY_BUDGET));
  if (!rule) return null;
  const { total } = await currentSpend(db, monthOf(Date.now()));
  return cents(total) >= rule.limitCents ? "limit" : null;
}
