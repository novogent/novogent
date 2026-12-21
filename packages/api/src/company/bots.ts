import { RemoteHome } from "./remote";
import { discoverBots } from "./identity";
import { joinMemory } from "../memory/setup";
import { BindingError, type BoundProfile } from "./bindings";
import { budgetDesk, budgetHermes } from "./budget";
import { acknowledgedBot, publishCompany } from "./delivery";
import { companyHomes, type CompanySource } from "./installations";
import { readPolicy } from "./policy";
import { runProfile } from "./profile-dispatch";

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
  if (homes.length > 1) {
    await budgetDesk(source).prepare(budgetHermes(source), [bot.botId]);
    await publishCompany(source);
    if (!acknowledgedBot(db, binding, target)) throw new BindingError("unreachable");
  }
  return true;
}
