import { botModels, type HermesApi, type HermesProfile } from "@novogent/hermes";

import type { UsageHistory, UsageLine, UsageWindow } from "../schemas/budget";

type Line = UsageLine;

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

/** One local day, service and model of the memory service's own model calls (ADR-026). */
export interface MemoryUsageRow {
  day: string;
  service: string;
  model: string;
  line: UsageLine;
}

/**
 * Every Bot's usage over the last `days`, with the memory service's model calls (`memory`), summed
 * per day, model service, model and Bot.
 */
export async function companyUsage(
  hub: { api: Pick<HermesApi, "request">; listBots(): Promise<Pick<HermesProfile, "name">[]> },
  days: UsageWindow,
  now = Date.now(),
  memory: readonly MemoryUsageRow[] = [],
): Promise<UsageHistory> {
  const bots = (await hub.listBots()).map((row) => row.name);
  const [read, names] = await Promise.all([
    Promise.allSettled(bots.map((bot) => botModels.usageHistory(hub, bot, days))),
    botModels.serviceNames(hub).catch(() => ({}) as Record<string, string>),
  ]);
  const total = empty();
  const byDay = new Map<string, Line>();
  for (let back = days - 1; back >= 0; back -= 1) byDay.set(localDay(now, back), empty());
  const byService = new Map<string, Line>();
  const byModel = new Map<string, Line & { model: string; service: string }>();
  const byBot: (Line & { botId: string })[] = [];
  const missing: string[] = [];
  let unpriced = false;
  read.forEach((result, index) => {
    const botId = bots[index] ?? "";
    if (result.status === "rejected") {
      missing.push(botId);
      return;
    }
    const bot = { botId, ...empty() };
    for (const route of result.value.routes) {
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
    for (const day of result.value.days) {
      const line = byDay.get(day.day);
      if (line) add(line, day);
    }
    if (bot.calls > 0 || tokensOf(bot) > 0) byBot.push(bot);
  });
  const memoryTotal = empty();
  for (const row of memory) {
    add(total, row.line);
    add(memoryTotal, row.line);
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
    memory: memoryTotal,
    unpriced,
    missing,
  };
}
