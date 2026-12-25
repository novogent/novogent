import type { BoundProfile } from "./bindings";

import { botStarters, toBot } from "../bot-record";
import type { Context } from "../context";
import type { BotConnection } from "../schemas/connections";
import { STARTER_KINDS, type Starter, type StarterKind } from "../schemas/starters";
import type { FirstWork } from "../schemas/setup";
import type { TemplateLanguage } from "../schemas/template-format";
import { templateCatalog } from "../templates/catalog";
import { runConnectionAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";
import { readRecord } from "./onboarding-record";

/** The role whose starters the main Bot shows; it carries no template of its own. */
const MAIN_ROLE = "main";

/**
 * The Bot's starters in `language`: those it was given, else those of the ready-made Bot it was made
 * from. An empty list it was given means none.
 */
export function startersOf(
  { templatesDir }: Pick<Context, "templatesDir">,
  bot: Pick<BoundProfile, "botId" | "profile" | "main">,
  language: TemplateLanguage,
): Starter[] {
  const own = botStarters(bot.profile);
  if (own) return own;
  const role = toBot(bot).template ?? (bot.main ? MAIN_ROLE : null);
  if (!role) return [];
  return templateCatalog(templatesDir).role(role, language)?.manifest.starters ?? [];
}

const KINDS: Record<StarterKind, RegExp> = {
  mail: /mail|outlook/i,
  calendar: /calend/i,
};

type Connected = Pick<BotConnection, "name" | "host" | "enabled">;

/** Whether one of the connections that are on is what a starter needs. */
export function connected(needs: string, connections: readonly Connected[]): boolean {
  const kind = STARTER_KINDS.find((each) => each === needs);
  return connections.some(
    ({ name, host, enabled }) =>
      enabled && (name === needs || (kind && KINDS[kind].test(`${name} ${host ?? ""}`))),
  );
}

/** The Bot's connections; none when its computer does not answer, so nothing is offered in vain. */
export async function connectionsOf(
  source: CompanySource,
  botId: string,
  signal?: AbortSignal,
): Promise<Connected[]> {
  const answer = await runConnectionAction(source, botId, { op: "list" }, signal).catch(() => null);
  return answer?.op === "list" ? (answer.servers ?? []) : [];
}

/**
 * What an owner's first piece of work with the main Bot is offered by: the purpose they chose and,
 * once an account is connected, the kind the Bot can read. Null once that work is settled, and
 * wherever no setup runs.
 */
export async function firstWorkOf(
  source: CompanySource,
  botId: string,
  signal?: AbortSignal,
): Promise<FirstWork | null> {
  const row = await readRecord(source.db);
  if (!row || row.ended || row.botId !== botId || row.settled.firstWork) return null;
  const connections = await connectionsOf(source, botId, signal);
  return {
    purpose: row.purpose,
    reads: STARTER_KINDS.find((kind) => connected(kind, connections)) ?? null,
  };
}

/** The starters that work with what the Bot has connected. */
export async function readyStarters(
  source: CompanySource,
  botId: string,
  starters: readonly Starter[],
  signal?: AbortSignal,
): Promise<Starter[]> {
  if (!starters.some(({ needs }) => needs)) return [...starters];
  const connections = await connectionsOf(source, botId, signal);
  return starters.filter(({ needs }) => !needs || connected(needs, connections));
}
