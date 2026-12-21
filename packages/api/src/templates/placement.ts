import { ORPCError } from "@orpc/server";

import { runSkillAction, runToolAction } from "../company/ability-dispatch";
import { directoryParts, type CompanySource } from "../company/installations";
import { runProfile } from "../company/profile-dispatch";
import { botIdSchema, newProfileNameSchema } from "../schemas/bots";
import { installationChoiceSchema } from "../schemas/enrollment";
import type { PlanPlacement } from "../schemas/plans";
import type { Plan, PlanBot } from "./plan";

type Role = PlanPlacement["roles"][number];

export const bindingKey = (role: string, botId: string) => `bound@${role}=${botId}`;
export const homeKey = (role: string, home: string) => `home@${role}=${home}`;

export function savedBindings(done: readonly string[]) {
  return saved(done, "bound@");
}

function saved(done: readonly string[], prefix: string) {
  const values = new Map<string, string>();
  for (const key of done) {
    if (!key.startsWith(prefix)) continue;
    const [alias, target] = key.slice(prefix.length).split("=");
    const role = newProfileNameSchema.parse(alias);
    const value =
      prefix === "bound@" ? botIdSchema.parse(target) : installationChoiceSchema.parse(target);
    if (values.has(role) && values.get(role) !== value) throw new ORPCError("CONFLICT");
    values.set(role, value);
  }
  return values;
}

/** A target is pinned before the first profile write. An unacknowledged creation must resume
 * through Hermes's creation receipt even if the new profile is already visible. */
export async function planTargets(
  source: CompanySource,
  plan: Plan,
  done: readonly string[],
  homes: Record<string, string>,
) {
  const pinned = saved(done, "home@");
  const bound = savedBindings(done);
  const parts = await directoryParts(source);
  const roles: Role[] = [];
  for (const { id } of plan.bots) {
    const savedId = bound.get(id);
    const former = savedId && parts.find((part) => part.bots.some((bot) => bot.id === savedId));
    const choice =
      pinned.get(id) ?? (former ? (former.primary ? "primary" : former.id) : undefined);
    const requested = Object.hasOwn(homes, id) ? homes[id] : undefined;
    const home = choice ?? requested ?? "primary";
    const part = parts.find((part) => (part.primary ? home === "primary" : home === part.id));
    const existing = part?.bots.find((bot) =>
      savedId ? bot.id === savedId : bot.profileName === id,
    );
    const role: Role = {
      id,
      home,
      botId: savedId ?? null,
      locked: !!choice || !!savedId,
      issue: null,
    };
    if (requested && requested !== home) role.issue = "profile";
    else if (!part) role.issue = "missing";
    else if (!part.current) role.issue = "offline";
    else if (savedId && !existing) role.issue = "missing";
    else if (!savedId && !pinned.has(id) && existing) {
      if (parts.length > 1 || existing.isDefault || [...bound.values()].includes(existing.id))
        role.issue = "profile";
      else role.botId = existing.id;
    }
    roles.push(role);
  }
  return { roles, parts };
}

async function requirements(
  source: CompanySource,
  plan: Plan,
  bot: PlanBot,
  target: string,
): Promise<Role["issue"]> {
  const { result } = await runProfile(source, target, { op: "details" });
  if (result.op !== "details" || !result.details.model) return "model";
  const names = [...bot.tools.on, ...bot.tools.off];
  if (names.length) {
    const tools = await runToolAction(source, target, { op: "tools" });
    if (tools.op !== "tools" || names.some((name) => !tools.families.some((f) => f.name === name)))
      return "tools";
  }
  for (const skill of plan.skills) {
    if (!skill.bots.includes(bot.id)) continue;
    const reader = await runSkillAction(source, target, { op: "reader", name: skill.name });
    if (reader.other) return "skills";
  }
  return null;
}

/** New profiles inherit their own installation's model and tool inventory. */
export async function previewPlacement(
  source: CompanySource,
  plan: Plan,
  done: readonly string[],
  homes: Record<string, string>,
): Promise<PlanPlacement> {
  if (Object.keys(homes).some((id) => !plan.bots.some((bot) => bot.id === id)))
    throw new ORPCError("BAD_REQUEST");
  const { roles, parts } = await planTargets(source, plan, done, homes);
  for (const role of roles) {
    if (role.issue) continue;
    const bot = plan.bots.find((bot) => bot.id === role.id);
    const part = parts.find((part) =>
      part.primary ? role.home === "primary" : role.home === part.id,
    );
    const target = role.botId ?? part?.bots.find((bot) => bot.profileName === "default")?.id;
    if (!target || !bot) role.issue = "missing";
    else role.issue = await requirements(source, plan, bot, target).catch(() => "offline" as const);
  }
  return { roles };
}
