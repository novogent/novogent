import { botBinding } from "@novogent/db/schema/installations";
import { and, eq, isNull } from "drizzle-orm";

import { accessFor } from "../access/access";
import { askerId, type Asker } from "../access/authority";
import { companyDirectory, type CompanySource } from "./installations";
import { leadsOf, parseMember, reportingLines } from "./organization";

/** The Bots here that answer for `botId`, nearest first: those above it in the chart, then the main Bot. */
export async function botsAbove(source: CompanySource, botId: string): Promise<string[]> {
  const { bots } = await companyDirectory(source);
  const here = new Set(bots.map((bot) => bot.id));
  const above = leadsOf(await reportingLines(source.db), `bot:${botId}`)
    .map(parseMember)
    .flatMap(({ kind, ref }) => (kind === "bot" && here.has(ref) ? [ref] : []));
  const [main] = await source.db
    .select({ botId: botBinding.botId })
    .from(botBinding)
    .where(and(eq(botBinding.main, true), isNull(botBinding.retiredAt)));
  return [...new Set([...above, ...(main ? [main.botId] : [])])].filter((id) => id !== botId);
}

/** The first of `candidates` that is here and that the person behind the work may give it to. */
export async function nearestWorker(
  source: CompanySource,
  candidates: readonly string[],
  asker: Asker,
): Promise<string | null> {
  const userId = askerId(asker);
  if (!userId) return null;
  const { bots } = await companyDirectory(source);
  const here = new Set(bots.map((bot) => bot.id));
  const access = await accessFor(source, userId);
  return candidates.find((id) => here.has(id) && access.may(id, "assign")) ?? null;
}
