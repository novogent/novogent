import type { Database } from "@novogent/db";
import { budgetReading, budgetRule, COMPANY_BUDGET } from "@novogent/db/schema/budget";
import { memoryUsage } from "@novogent/db/schema/memory";
import { eq, gte } from "drizzle-orm";

import { latestPause } from "./pause";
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

export async function memorySpend(db: Reader, month: string) {
  const rows = await db
    .select({ day: memoryUsage.day, cost: memoryUsage.cost })
    .from(memoryUsage)
    .where(gte(memoryUsage.day, `${month}-01`));
  return rows.reduce((sum, row) => (row.day.startsWith(`${month}-`) ? sum + row.cost : sum), 0);
}

// A retired Bot's charge stays with the company. Memory belongs to no individual Bot.
export function companyTotal(spends: ReadonlyMap<string, MonthSpend>, memory: number) {
  let total = memory;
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
  const memory = await memorySpend(db, month);
  return { spends, memory, total: companyTotal(spends, memory) };
}

export async function memoryHold(db: Reader) {
  if ((await latestPause(db))?.paused) return "paused";
  const [rule] = await db.select().from(budgetRule).where(eq(budgetRule.id, COMPANY_BUDGET));
  if (!rule) return null;
  const { total } = await currentSpend(db, monthOf(Date.now()));
  return cents(total) >= rule.limitCents ? "limit" : null;
}
