import type { Database } from "@novogent/db";
import { toolCharge, toolPrice } from "@novogent/db/schema/tool-prices";
import { eq, gte, inArray, like, sql } from "drizzle-orm";

import { inToolName } from "../waiting/causes";
import type { ActionArgs } from "./actions";
import type { MonthSpend } from "./spend";
import { localDay } from "./usage";

// Tools that bill per use (ADR-024). Hermes counts them only against a limit inside one chat, so
// each finished call is priced here, from the record the plugin sends of every tool call.

type Reader = Pick<Database, "select">;

/** Adds the finished calls of priced tools to the Bot's spend; one that failed costs nothing. */
export async function chargeCalls(
  db: Database,
  botId: string,
  actions: readonly Pick<ActionArgs["actions"][number], "tool" | "outcome" | "session" | "at">[],
  now = Date.now(),
): Promise<void> {
  const calls = actions.filter(({ tool, outcome }) => outcome === "ok" && tool.startsWith("mcp__"));
  if (calls.length === 0) return;
  const priced = new Map<string, { connection: string; tool: string; cost: number }>();
  for (const row of await db.select().from(toolPrice).where(eq(toolPrice.botId, botId)))
    for (const [tool, price] of Object.entries(row.prices))
      priced.set(`mcp__${inToolName(row.connection)}__${inToolName(tool)}`, {
        connection: row.connection,
        tool,
        cost: row.unit === "credit" ? price * (row.creditUsd ?? 0) : price,
      });
  for (const call of calls) {
    const price = priced.get(call.tool);
    if (!price) continue;
    await db
      .insert(toolCharge)
      .values({
        botId,
        session: call.session ?? "",
        day: localDay(Math.min(call.at, now), 0),
        calls: 1,
        ...price,
      })
      .onConflictDoUpdate({
        target: [
          toolCharge.botId,
          toolCharge.session,
          toolCharge.day,
          toolCharge.connection,
          toolCharge.tool,
        ],
        set: {
          calls: sql`${toolCharge.calls} + 1`,
          cost: sql`${toolCharge.cost} + ${price.cost}`,
        },
      });
  }
}

/** Each Bot's spend of `month` with what its priced tool calls cost in it. */
export async function withToolSpend(
  db: Reader,
  month: string,
  spends: ReadonlyMap<string, MonthSpend>,
): Promise<Map<string, MonthSpend>> {
  const all = new Map(spends);
  const rows = await db
    .select({ botId: toolCharge.botId, cost: sql<number>`sum(${toolCharge.cost})` })
    .from(toolCharge)
    .where(like(toolCharge.day, `${month}-%`))
    .groupBy(toolCharge.botId);
  for (const { botId, cost } of rows) {
    const spend = all.get(botId) ?? { total: 0, byModel: {}, unpriced: [] };
    all.set(botId, { ...spend, total: spend.total + Number(cost), tools: Number(cost) });
  }
  return all;
}

/** What one Bot's priced tool calls cost on one local day. */
export interface ToolUsageRow {
  botId: string;
  day: string;
  cost: number;
  calls: number;
}

/** The priced tool calls of the last `days`, for the usage history. */
export async function toolUsageOver(
  db: Reader,
  days: number,
  now = Date.now(),
): Promise<ToolUsageRow[]> {
  const rows = await db
    .select({
      botId: toolCharge.botId,
      day: toolCharge.day,
      cost: sql<number>`sum(${toolCharge.cost})`,
      calls: sql<number>`sum(${toolCharge.calls})`,
    })
    .from(toolCharge)
    .where(gte(toolCharge.day, localDay(now, days - 1)))
    .groupBy(toolCharge.botId, toolCharge.day);
  return rows.map((row) => ({ ...row, cost: Number(row.cost), calls: Number(row.calls) }));
}

/** The same sessions with what their priced tool calls cost, so a piece of work costs all of it. */
export async function withToolCharges<
  Row extends { botId: string; sessionId: string; cost: number },
>(db: Reader, rows: readonly Row[]): Promise<Row[]> {
  const bots = [...new Set(rows.map(({ botId }) => botId))];
  if (bots.length === 0) return [];
  const charges = await db
    .select({
      botId: toolCharge.botId,
      session: toolCharge.session,
      cost: sql<number>`sum(${toolCharge.cost})`,
    })
    .from(toolCharge)
    .where(inArray(toolCharge.botId, bots))
    .groupBy(toolCharge.botId, toolCharge.session);
  const of = new Map(charges.map((row) => [`${row.botId}\n${row.session}`, Number(row.cost)]));
  return rows.map((row) => {
    const cost = of.get(`${row.botId}\n${row.sessionId}`);
    return cost ? { ...row, cost: row.cost + cost } : row;
  });
}
