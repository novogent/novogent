import { botModels, type HermesHub } from "@novogent/hermes";
import { sql, type AnyColumn } from "drizzle-orm";

import type { UsageHistory, UsageLine, UsageWindow } from "../schemas/budget";
import { BindingError, type BoundProfile } from "./bindings";
import { directoryParts, type CompanySource } from "./installations";
import type { RemoteHome } from "./remote";
import { verifyTargets } from "./identity";

type Line = UsageLine;

// Hermes reports cumulative snapshots. Replace each Bot's reading on every pass, never append
// a second charge when a connection repeats a response. An offline Bot is present with no reading.
export async function measurements<T>(
  context: CompanySource,
  read: (home: HermesHub | RemoteHome, bot: BoundProfile) => Promise<T>,
  /** The one Bot to read, in place of all of them. */
  only?: string,
) {
  const parts = await directoryParts(context);
  const rows = await Promise.all(
    parts.map(async ({ source, bots, complete }) => {
      if (!complete) throw new BindingError("unreachable");
      const values = new Map<string, T | null>(bots.map((bot) => [bot.id, null]));
      if (!source) return values;
      const { home } = source;
      const wanted = source.bots.filter((bot) => only === undefined || bot.botId === only);
      if (wanted.length === 0) return values;
      // Leave room on the companion channel for approvals and policy updates while reading usage.
      for (let i = 0; i < wanted.length; i += 4) {
        await Promise.all(
          wanted.slice(i, i + 4).map(async (bot) => {
            const value = await read(home, bot).catch(() => null);
            values.set(bot.botId, value);
          }),
        );
      }
      if ("signal" in home) {
        if (home.signal.aborted) for (const key of values.keys()) values.set(key, null);
      } else {
        const current = await verifyTargets(home).catch(() => []);
        const verified = new Set(current.map((bot) => bot.bindingId));
        for (const bot of wanted) if (!verified.has(bot.bindingId)) values.set(bot.botId, null);
      }
      return values;
    }),
  );
  return new Map(rows.flatMap((row) => [...row]));
}

export function companySpend(context: CompanySource) {
  return measurements(context, (home, bot) =>
    "spend" in home ? home.spend(bot) : botModels.botUsage(home, bot.profile.name),
  );
}

const empty = (): Line => ({
  cost: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, reasoning: 0 },
  calls: 0,
});

function add(into: Line, line: botModels.UsageLine): void {
  into.cost += line.cost;
  into.tokens.input += line.tokens.input;
  into.tokens.output += line.tokens.output;
  into.tokens.cacheRead += line.tokens.cacheRead;
  into.tokens.reasoning += line.tokens.reasoning;
  into.calls += line.calls;
}

const tokensOf = (line: Line) => line.tokens.input + line.tokens.output;
const biggestFirst = (a: Line, b: Line) => b.cost - a.cost || tokensOf(b) - tokensOf(a);

/** The server's local date `back` days before `now`, as Hermes names a day (`2026-12-03`). */
export function localDay(now: number, back: number): string {
  const at = new Date(now);
  at.setDate(at.getDate() - back);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/** One local day, service and model of calls Novogent meters itself: memory's (ADR-026), apps' (ADR-028). */
export interface MeteredUsageRow {
  day: string;
  service: string;
  model: string;
  line: UsageLine;
}

/** What a table of metered calls sums for each of its rows. */
interface MeteredCounts {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  reasoningTokens: number;
  cost: number;
}

/** A stored sum of metered calls as the usage view counts it. */
export const meteredUsageRow = (
  row: MeteredCounts & { day: string; service: string; model: string },
): MeteredUsageRow => ({
  day: row.day,
  service: row.service,
  model: row.model,
  line: {
    cost: row.cost,
    tokens: {
      input: row.inputTokens,
      output: row.outputTokens,
      cacheRead: row.cacheReadTokens,
      reasoning: row.reasoningTokens,
    },
    calls: row.calls,
  },
});

/** The `set` of an upsert that adds `used` to the sums a metered table already holds. */
export const addedUsage = (
  table: Record<keyof MeteredCounts, AnyColumn>,
  used: Partial<MeteredCounts>,
) => {
  const add = (count: keyof MeteredCounts) => sql`${table[count]} + ${used[count] ?? 0}`;
  return {
    calls: add("calls"),
    inputTokens: add("inputTokens"),
    outputTokens: add("outputTokens"),
    cacheReadTokens: add("cacheReadTokens"),
    reasoningTokens: add("reasoningTokens"),
    cost: add("cost"),
  };
};

/**
 * The usage over the last `days` of every Bot that `counts`, with the model calls of the memory
 * service and of apps' pages (`metered`), summed per day, model service, model and Bot.
 */
export async function companyUsage(
  context: CompanySource,
  days: UsageWindow,
  now = Date.now(),
  metered: {
    memory: readonly MeteredUsageRow[];
    apps: readonly MeteredUsageRow[];
    /** Priced calls of the Bots' tools, which are no model calls. */
    tools?: readonly { botId: string; day: string; cost: number; calls: number }[];
  } = {
    memory: [],
    apps: [],
  },
  counts: (botId: string) => boolean = () => true,
): Promise<UsageHistory> {
  const [read, names] = await Promise.all([
    measurements(context, (home, bot) =>
      "usage" in home
        ? home.usage(bot, days)
        : botModels.usageHistory(home, bot.profile.name, days),
    ),
    context
      .hermes()
      .then((hub) => botModels.serviceNames(hub))
      .catch((): Record<string, string> => ({})),
  ]);
  const total = empty();
  const byDay = new Map<string, Line>();
  for (let back = days - 1; back >= 0; back -= 1) byDay.set(localDay(now, back), empty());
  const byService = new Map<string, Line>();
  const byModel = new Map<string, Line & { model: string; service: string }>();
  const byBot: (Line & { botId: string })[] = [];
  const missing: string[] = [];
  let unpriced = false;
  for (const [botId, result] of read) {
    if (!counts(botId)) continue;
    if (!result) {
      missing.push(botId);
      continue;
    }
    const bot = { botId, ...empty() };
    for (const route of result.routes) {
      add(total, route);
      add(bot, route);
      const service = byService.get(route.service) ?? empty();
      add(service, route);
      byService.set(route.service, service);
      const key = `${route.service}\u0000${route.model}`;
      const model = byModel.get(key) ?? { model: route.model, service: route.service, ...empty() };
      add(model, route);
      byModel.set(key, model);
      if (route.calls > 0 && route.cost === 0) unpriced = true;
    }
    // Hermes's window reaches back to the same hour, so its first day may fall outside ours.
    for (const day of result.days) {
      const line = byDay.get(day.day);
      if (line) add(line, day);
    }
    if (bot.calls > 0 || tokensOf(bot) > 0) byBot.push(bot);
  }
  const sums = { memory: empty(), apps: empty() };
  const lines = (["memory", "apps"] as const).flatMap((of) =>
    metered[of].map((row) => ({ ...row, sum: sums[of] })),
  );
  for (const row of lines) {
    add(total, row.line);
    add(row.sum, row.line);
    const service = byService.get(row.service) ?? empty();
    add(service, row.line);
    byService.set(row.service, service);
    const key = `${row.service}\u0000${row.model}`;
    const model = byModel.get(key) ?? { model: row.model, service: row.service, ...empty() };
    add(model, row.line);
    byModel.set(key, model);
    const day = byDay.get(row.day);
    if (day) add(day, row.line);
    if (row.line.calls > 0 && row.line.cost === 0) unpriced = true;
  }
  const tools = { cost: 0, calls: 0 };
  for (const row of metered.tools ?? []) {
    if (!counts(row.botId)) continue;
    tools.cost += row.cost;
    tools.calls += row.calls;
    total.cost += row.cost;
    const day = byDay.get(row.day);
    if (day) day.cost += row.cost;
    let bot = byBot.find(({ botId }) => botId === row.botId);
    if (!bot) byBot.push((bot = { botId: row.botId, ...empty() }));
    bot.cost += row.cost;
  }
  return {
    days,
    total,
    byDay: [...byDay.entries()].map(([day, line]) => ({ day, ...line })),
    byService: [...byService.entries()]
      .map(([service, line]) => ({
        service,
        name: service ? (names[service] ?? service) : "",
        ...line,
      }))
      .sort(biggestFirst),
    byModel: [...byModel.values()].sort(biggestFirst),
    byBot: byBot.sort(biggestFirst),
    ...sums,
    ...(tools.calls > 0 ? { tools } : {}),
    unpriced,
    missing,
  };
}
