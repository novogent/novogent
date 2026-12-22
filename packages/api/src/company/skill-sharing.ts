import { skillWriting, skillCache, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { CallerActor } from "../index";
import type { SkillUse, SkillReaders } from "../schemas/abilities";
import { activeBinding, BindingError } from "./bindings";
import { runSkillAction } from "./ability-dispatch";
import { changeKnowledge } from "./delivery";
import { companyHomes, directoryParts, type CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { savedUse, chooseUse } from "./skill-choices";

export async function canonicalSkill(source: CompanySource, name: string, version?: string) {
  const hub = await source.hermes();
  const profile = await skillWriting.readerOf(hub, name);
  const current = await skillWriting.readSkill(hub, profile, name);
  if (current.place !== "company" || (version && current.version !== version))
    throw new skillWriting.SkillChanged(name);
  return { hub, profile };
}

export async function changeUse(source: CompanySource, botId: string, name: string, use: SkillUse) {
  const { primary } = await activeBinding(source.db, botId);
  const saved = primary ? undefined : await savedUse(source.db, botId, name);
  // Offline revocation needs no executable access to the profile. Reconnection applies it first.
  if (saved !== undefined && use === "off") {
    const reader = await runSkillAction(source, botId, { op: "reader", name }).catch(
      (error: unknown) => {
        if (error instanceof BindingError && error.reason === "unreachable") return null;
        throw error;
      },
    );
    if (!reader?.other) {
      await changeKnowledge(source, () => chooseUse(source.db, botId, name, use));
      return { use };
    }
  }
  if (!primary) {
    const { detail } = await runSkillAction(source, botId, { op: "read", name });
    if (detail.place === "company") {
      await canonicalSkill(source, name, detail.version);
      await changeKnowledge(source, () => chooseUse(source.db, botId, name, use));
      return { use };
    }
  }
  await runSkillAction(source, botId, { op: "use", name, use });
  return { use };
}

async function portable(hub: HermesHub, name: string) {
  const localOnly = new Set<string>();
  const library = await skillCache.readCompanySkills(hub, localOnly);
  return library.find((skill) => skill.name === name);
}

export async function readersFor(
  source: CompanySource,
  botId: string,
  name: string,
): Promise<SkillReaders | null> {
  const { detail } = await runSkillAction(source, botId, { op: "read", name });
  if (detail.place === "fixed") return null;
  const shared = detail.place === "company";
  const primary = await source.hermes();
  const homes = await companyHomes(source.db);
  const target = await locateProfile(source, botId);
  let newBots = false;
  let hostOnly = detail.place === "installed" && !(await activeBinding(source.db, botId)).primary;
  if (shared) {
    const { profile } = await canonicalSkill(source, name, detail.version);
    newBots = (await skillWriting.skillReaders(primary, profile, name))?.newBots ?? false;
    hostOnly = homes.length > 1 && !(await portable(primary, name));
  }
  const bots: SkillReaders["bots"] = [];
  for (const part of await directoryParts(source)) {
    const sameHome = part.id === target.bot.installationId;
    const localOnly = hostOnly && (!part.primary || (!sameHome && !shared));
    for (const bot of part.bots) {
      if (bot.id === botId) continue;
      const use = shared && !part.primary ? await savedUse(source.db, bot.id, name) : undefined;
      const reader =
        part.current && !localOnly
          ? await runSkillAction(source, bot.id, { op: "reader", name }).catch((error: unknown) => {
              if (error instanceof BindingError) return null;
              throw error;
            })
          : null;
      const state = localOnly
        ? "localOnly"
        : !reader || (shared && !reader.other && use !== undefined && use !== reader.use)
          ? "pending"
          : "current";
      bots.push({
        id: bot.id,
        other: reader?.other ?? false,
        use: reader?.other ? "off" : (use ?? reader?.use ?? "off"),
        state,
      });
    }
  }
  return { bots, newBots };
}

/**
 * Turns the skill `name` of `botId` on for the Bots `ids`, at the `version` the caller read. One
 * from another machine is that machine's text, so only an owner makes it the company's, whatever
 * place the machine gives it.
 */
export async function shareWith(
  source: CompanySource,
  actor: CallerActor,
  admin: boolean,
  {
    botId,
    name,
    version,
    with: ids,
  }: { botId: string; name: string; version: string; with: string[] },
) {
  const { detail } = await runSkillAction(source, botId, { op: "read", name });
  const onPrimary = (await activeBinding(source.db, botId)).primary;
  if (!admin && (detail.place === "installed" || (detail.place !== "company" && !onPrimary)))
    throw new ORPCError("FORBIDDEN");
  if (detail.place === "fixed") throw new skillWriting.SkillFixed(name);
  if (detail.version !== version) throw new skillWriting.SkillChanged(name);
  const primary = await source.hermes();
  const owner = await locateProfile(source, botId);
  const local: string[] = [];
  const other: string[] = [];
  for (const id of new Set(ids)) {
    if (id === botId) continue;
    const target = await locateProfile(source, id);
    const reader = await runSkillAction(source, id, { op: "reader", name });
    if (reader.other) throw new skillWriting.SkillTaken(name);
    if ((await activeBinding(source.db, id)).primary) local.push(target.bot.profile.name);
    else other.push(id);
  }
  if (!local.length && !other.length) throw new ORPCError("BAD_REQUEST");
  await changeKnowledge(source, async () => {
    await owner.verify();
    if (detail.place === "company") {
      const { profile } = await canonicalSkill(source, name, detail.version);
      if (other.length && !(await portable(primary, name))) throw new skillWriting.SkillFixed(name);
      await skillWriting.shareSkill(primary, profile, name, local);
    } else if (onPrimary) {
      const current = await skillWriting.readSkill(primary, owner.bot.profile.name, name);
      if (current.version !== detail.version) throw new skillWriting.SkillChanged(name);
      if (actor.kind === "bot" && current.skill.locked) throw new skillWriting.SkillFixed(name);
      if (other.length) await skillCache.readBundle(current.path, name);
      await skillWriting.shareSkill(primary, owner.bot.profile.name, name, local);
    } else {
      if (detail.place !== "own") throw new skillWriting.SkillFixed(name);
      const { bundle, use } = await runSkillAction(source, botId, {
        op: "promotion",
        actor: actor.kind,
        name,
      });
      if (bundle.version !== detail.version) throw new skillWriting.SkillChanged(name);
      if ((await skillWriting.companySkillNames(primary)).has(name))
        throw new skillWriting.SkillTaken(name);
      await skillWriting.addCompanySkill(
        primary,
        name,
        [{ path: "SKILL.md", content: bundle.content }, ...bundle.files],
        local,
      );
      await canonicalSkill(source, name, bundle.version);
      await chooseUse(source.db, botId, name, use);
      await runSkillAction(source, botId, {
        op: "retire",
        name,
        actor: actor.kind,
        version: bundle.version,
      });
    }
    for (const id of other) {
      const use = await savedUse(source.db, id, name);
      await chooseUse(source.db, id, name, use === "always" ? "always" : "needed");
    }
  });
  return { shared: true as const };
}
