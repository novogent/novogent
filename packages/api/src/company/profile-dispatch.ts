import { ORPCError } from "@orpc/server";

import { toBot } from "../bot-record";
import { companyRoster } from "../live/company-roster";
import { rosterWatch } from "../live/roster";
import { BindingError, type BoundProfile } from "./bindings";
import { bindingOf, discoverBots } from "./identity";
import { companyHomes, machineFor, type CompanySource } from "./installations";
import { organizationDesk } from "./organization";
import { atProfile, type ProfileAction } from "./profile-actions";

export async function showProfile(source: CompanySource, binding: BoundProfile) {
  const homes = await companyHomes(source.db);
  const bot = toBot(binding);
  if (homes.length === 1 && homes[0]?.primary) return bot;
  const member = homes.find(({ id }) => id === binding.installationId);
  if (!member) throw new BindingError("changed");
  return { ...bot, machine: machineFor(member, "online", Date.now()) };
}

export function profileChanged(source: CompanySource) {
  organizationDesk(source).changedElsewhere();
  void companyRoster(source).refresh();
}

export async function locateProfile(source: CompanySource, botId: string) {
  const remote = await source.installations?.remoteBinding(botId);
  if (remote) return { kind: "remote" as const, db: source.db, ...remote };
  const hub = await source.hermes(botId);
  const bot = bindingOf(hub, botId);
  return {
    kind: "local" as const,
    db: source.db,
    hub,
    bot,
    verify: async () => {
      if ((await source.hermes(botId)) !== hub) throw new BindingError("changed");
      const current = bindingOf(hub, botId);
      if (current.bindingId !== bot.bindingId) throw new BindingError("changed");
      return current;
    },
  };
}

export async function runProfile(
  source: CompanySource,
  botId: string,
  action: ProfileAction,
  signal?: AbortSignal,
) {
  const target = await locateProfile(source, botId);
  const binding = target.bot;
  const { name } = binding.profile;
  if ((action.op === "delete" || action.op === "park") && (name === "default" || binding.main))
    throw new ORPCError("FORBIDDEN", {
      message: "The installation's default profile cannot be deleted.",
    });
  signal?.throwIfAborted();
  const result =
    target.kind === "local"
      ? await atProfile(target.hub, name, action)
      : await target.home.profile(binding, action, signal);
  if (result.op !== action.op) throw new BindingError("mismatch");
  if (result.op === "delete") {
    const rows =
      target.kind === "local"
        ? await discoverBots(target.hub)
        : (await source.installations?.remoteRoster(binding.installationId))?.bots;
    if (!rows || rows.some((row) => row.bindingId === binding.bindingId))
      throw new BindingError("changed");
    if (target.kind === "local") rosterWatch(target.hub).forget(botId);
    profileChanged(source);
    return { result, binding };
  }
  const current = await target.verify();
  if (current.bindingId !== binding.bindingId) throw new BindingError("changed");
  if (result.op === "edit") {
    if (target.kind === "local") void rosterWatch(target.hub).refresh();
    profileChanged(source);
  }
  return { result, binding: current };
}
