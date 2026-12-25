import type { botModels } from "@novogent/hermes";
import { z } from "zod";

// What a Bot spent this month, from Hermes's own accounting. Hermes keys a session's whole cost to
// the local day it started, and a Bot Chat runs for weeks, so a month's spend is the cost of the
// sessions that started in it plus what older sessions added since the month began. The server
// keeps two readings per Bot: the last one before the month began (the baseline) and the latest.

/** A Bot's usage as read at one moment. */
export interface UsageReading extends botModels.BotUsage {
  at: number;
}

const amounts = z.record(z.string(), z.number().nonnegative());
export const botUsageSchema = z.strictObject({
  byDay: amounts,
  byModel: amounts,
  unpriced: z.record(z.string(), amounts),
  auxiliary: z.number().nonnegative(),
});
const readingSchema = botUsageSchema.extend({ at: z.number() });

/**
 * A reading the database holds, or null when it is not one (written by another shape of this
 * table): the month then counts from the next reading, as for a Bot read for the first time.
 */
export function storedReading(value: unknown): UsageReading | null {
  const parsed = readingSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The local calendar month a moment falls in, named as Hermes names days: `2026-12`. */
export function monthOf(at: number): string {
  const day = new Date(at);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}`;
}

/** The local moment `month` began. */
export function monthStart(month: string): number {
  const [year, number] = month.split("-").map(Number);
  return new Date(year ?? 1970, (number ?? 1) - 1, 1).getTime();
}

/** The month before `month`: `2026-11` for `2026-12`, `2025-12` for `2026-01`. */
export function monthBefore(month: string): string {
  return monthOf(monthStart(month) - 1);
}

/**
 * The baseline for `month` when a new reading arrives: the stored baseline while the month is the
 * same, else the latest reading of the month before. With nothing stored, the first reading is the
 * baseline, so older sessions count from the moment the server first read them.
 */
export function baselineFor(
  month: string,
  stored: { month: string; baseline: UsageReading; latest: UsageReading } | null,
  now: UsageReading,
): UsageReading {
  if (!stored) return now;
  return stored.month === month ? stored.baseline : stored.latest;
}

/** A model that ran at no price Hermes can count, with the service Hermes billed it to. */
export interface UnpricedModel {
  model: string;
  service: string;
}

/**
 * US dollars spent in `month`, in total and per model, and the models that ran in it at no price
 * Hermes can count, which no dollar budget measures.
 */
export interface MonthSpend {
  total: number;
  byModel: Record<string, number>;
  unpriced: UnpricedModel[];
  /** The part of `total` its priced tool calls made. */
  tools?: number;
}

const keptSchema = z.object({
  month: z.string(),
  spend: z.object({
    total: z.number().nonnegative(),
    byModel: amounts,
    unpriced: z.array(z.object({ model: z.string(), service: z.string() })),
  }),
});

/** A closed month's spend the database keeps, or null when there is none (or not one of these). */
export function storedSpend(value: unknown): { month: string; spend: MonthSpend } | null {
  const parsed = keptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * The spend of `month` from the latest reading and the month's baseline. A day of the month counts
 * whole; an older day counts what it grew by since the baseline, and an older day the baseline
 * lacks (its sessions started between the baseline and the month, while the server was off)
 * counts nothing. Hermes's auxiliary calls belong to no day, so they count what they grew by since
 * the baseline. Per model, the whole window's growth since the baseline, never below zero.
 */
export function monthSpend(month: string, now: UsageReading, baseline: UsageReading): MonthSpend {
  let total = 0;
  for (const [day, cost] of Object.entries(now.byDay)) {
    if (day.startsWith(`${month}-`)) total += cost;
    else if (day < month) total += Math.max(0, cost - (baseline.byDay[day] ?? cost));
  }
  total += Math.max(0, now.auxiliary - baseline.auxiliary);
  const byModel: Record<string, number> = {};
  for (const [model, cost] of Object.entries(now.byModel)) {
    const grown = cost - (baseline.byModel[model] ?? 0);
    if (grown > 0) byModel[model] = grown;
  }
  const unpriced = Object.entries(now.unpriced)
    .flatMap(([service, models]) =>
      Object.entries(models)
        .filter(([model, calls]) => calls > (baseline.unpriced[service]?.[model] ?? 0))
        .map(([model]) => ({ model, service })),
    )
    .sort((a, b) => a.model.localeCompare(b.model) || a.service.localeCompare(b.service));
  return { total, byModel, unpriced };
}
