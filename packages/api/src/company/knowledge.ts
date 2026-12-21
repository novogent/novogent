import {
  company,
  profiles,
  skills,
  skillWriting,
  skillCache,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { digest } from "../files/attachments";
import { skillNameSchema, skillUseSchema } from "../schemas/abilities";
import { BindingError } from "./bindings";
import { hostTarget } from "./callbacks";

export const knowledge = z.strictObject({
  bundles: z.array(skillCache.skillBundle),
  members: z.array(hostTarget.extend({ uses: z.record(skillNameSchema, skillUseSchema) })).min(1),
});
export type Knowledge = z.infer<typeof knowledge>;

export function knowledgeRevision(value: Knowledge) {
  return digest(Buffer.from(JSON.stringify(value)));
}

/** A companion never accepts a reader list from a previous incarnation of a profile. */
export async function applyKnowledge(hub: HermesHub, value: Knowledge, signal?: AbortSignal) {
  const { members, bundles } = value;
  const verify = async () => {
    signal?.throwIfAborted();
    const { profiles: found } = await hub.discover(members.map((item) => item.name));
    if (
      found.length !== members.length ||
      !found.every(({ profile, proof }) =>
        members.some((member) => member.name === profile.name && member.proof === proof),
      )
    )
      throw new BindingError("changed");
  };
  return skills.inTurn("*", async () => {
    await verify();
    if (!hub.workspace && !bundles.length) return knowledgeRevision(value);
    // A freshly paired profile can receive knowledge before its first policy publication.
    if (bundles.length) {
      for (const { name } of members) await company.joinCompanySkills(hub, name, null);
    }
    const before = await skillCache.cachedNames(hub);
    const names = new Set([...before, ...bundles.map((item) => item.name)]);
    const readers = new Map<string, Set<string>>();
    for (const { name: profile, uses } of members) {
      const applicable = new Set<string>();
      readers.set(profile, applicable);
      await skills.inTurn(profile, async () => {
        for (const name of names) {
          const place = await skillWriting.readsUnder(hub, profile, name);
          if (place === "other") continue;
          if (place === "company" && !before.includes(name))
            throw new skillWriting.SkillTaken(name);
          applicable.add(name);
          // Suppress a new arrival before Hermes can see its folder, including on a warm Bot.
          if (
            (place === "none" || !uses[name] || uses[name] === "off") &&
            (await skills.readSkillUse(hub.api, profile, name)) !== "off"
          )
            await skills.writeSkillUse(hub.api, profile, name, "off");
        }
      });
    }
    await verify();
    await skillCache.applySkillCache(hub, bundles);
    for (const { name: profile, uses } of members) {
      const applicable = readers.get(profile);
      if (!applicable?.size) continue;
      await skills.inTurn(profile, async () => {
        for (const { name, version } of bundles) {
          if (!applicable.has(name)) continue;
          const current = await skillWriting.readSkill(hub, profile, name);
          if (current.place !== "company" || current.version !== version)
            throw new BindingError("mismatch");
          const use = uses[name] ?? "off";
          if ((await skills.readSkillUse(hub.api, profile, name)) !== use)
            await skills.writeSkillUse(hub.api, profile, name, use);
          if ((await skills.readSkillUse(hub.api, profile, name)) !== use)
            throw new BindingError("mismatch");
        }
      });
      await profiles.refreshPrompts(hub, profile);
    }
    await verify();
    return knowledgeRevision(value);
  });
}
