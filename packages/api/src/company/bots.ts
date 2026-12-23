import type { Database } from "@novogent/db";
import { company, provision, type HermesHub } from "@novogent/hermes";

import { relinkPlugins } from "@novogent/hermes/plugin-links";

import { RemoteHome } from "./remote";
import { discoverBots } from "./identity";
import { joinMemory } from "../memory/setup";
import { BindingError, type BoundProfile } from "./bindings";
import { budgetDesk, budgetHermes } from "./budget";
import { acknowledgedBot, publishCompany } from "./delivery";
import { companyHomes, type CompanySource } from "./installations";
import { readPolicy } from "./policy";
import { runProfile } from "./profile-dispatch";

/** The Bots this server could not bring in by itself. */
const failed = new WeakMap<Database, Set<string>>();

export const joinFailed = (db: Database, botId: string): boolean =>
  failed.get(db)?.has(botId) ?? false;

const LOOK_EVERY_MS = 30_000;

/**
 * Brings every Bot of the company's own computer in that was made outside Novogent, once each: all
 * of them when the server takes the channel (`start`), then the ones that appear (`look`). A Bot
 * whose plugin somebody turned off in Hermes stays as it is. One that cannot be brought in is left to
 * its page, which says so and offers to try again.
 */
export function followNewBots(
  source: CompanySource,
  hub: HermesHub,
  {
    log,
    now = Date.now,
    join = joinCompany,
  }: { log: (line: string) => void; now?: () => number; join?: typeof joinCompany },
) {
  const settled = new Set<string>();
  let next = Number.POSITIVE_INFINITY;
  const pass = async (starting: boolean) => {
    next = now() + LOOK_EVERY_MS;
    for (const bot of await discoverBots(hub)) {
      if (settled.has(bot.bindingId)) continue;
      const { name } = bot.profile;
      try {
        // As the server starts, a receipt is of a Bot whose making was given up.
        if (!starting && (await provision.beingMade(hub, name, bot.proof))) continue;
        settled.add(bot.bindingId);
        const choice = await company.pluginChoice(hub, name);
        // The setting alone loads nothing: the plugin's folder has to be in the profile too.
        if (choice === "off" || (choice === "on" && (await relinkPlugins(hub.install, name))))
          continue;
        await join(source, bot);
        log(`company: ${name} has the company's tools and rules now`);
      } catch (error) {
        settled.add(bot.bindingId);
        const missed = failed.get(source.db) ?? new Set();
        failed.set(source.db, missed.add(bot.botId));
        log(`company: ${name} works without the company's tools and rules (${String(error)})`);
      }
    }
  };
  return {
    start: () => pass(true),
    look: async () => {
      if (now() >= next) await pass(false);
    },
  };
}

/** The effective reviewer on a home must be a member of its own verified directory. */
export async function joinCompany(
  source: CompanySource,
  bot: BoundProfile,
  original?: BoundProfile,
): Promise<boolean> {
  const { db } = source;
  const { policy } = await readPolicy(db);
  const homes = await companyHomes(db);
  const home = homes.find((row) => row.id === bot.installationId);
  if (!home) throw new BindingError("unknown");
  const target = home.primary ? await source.hermes() : source.installations?.destination(home.id);
  if (!target) throw new BindingError("unreachable");
  const members =
    target instanceof RemoteHome
      ? (await source.installations?.remoteRoster(home.id))?.bots
      : await discoverBots(target);
  if (!members?.some((row) => row.bindingId === bot.bindingId)) throw new BindingError("changed");
  const reviewer = members.find((member) => member.botId === policy.reviewBot);
  const { result, binding } = await runProfile(source, bot.botId, {
    op: "join",
    reviewer: reviewer?.profile.name ?? null,
    approvalMode: policy.approvalMode,
    fileSnapshots: policy.fileSnapshots,
    ...(original?.installationId === home.id
      ? { duplicateOf: { name: original.profile.name, proof: original.proof } }
      : {}),
  });
  if (result.op !== "join" || !result.on || binding.bindingId !== bot.bindingId)
    throw new BindingError("changed");
  await joinMemory(source, bot.botId);
  failed.get(db)?.delete(bot.botId);
  if (homes.length > 1) {
    await budgetDesk(source).prepare(budgetHermes(source), [bot.botId]);
    await publishCompany(source);
    if (!acknowledgedBot(db, binding, target)) throw new BindingError("unreachable");
  }
  return true;
}
