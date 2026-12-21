import { bindingKey } from "./placement";
import type { z } from "zod";

import type { MakeStepper } from "../bot-making";
import { makeBot } from "../company/provision";
import type { BotSaved } from "../schemas/bots";
import type { addBotInputSchema } from "../schemas/plans";
import { madeKey, type ApplyContext } from "./apply";
import type { Role, TemplateCatalog } from "./catalog";
import { applyInstall, recordInstall } from "./installs";
import { planOfRole, type Plan } from "./plan";
import { partName } from "./view";

/** What of a role comes with one Bot: the routines and the first task the person kept. */
function partsKept(
  plan: Plan,
  { routines, firstTask = true }: Pick<z.infer<typeof addBotInputSchema>, "routines" | "firstTask">,
): Plan {
  return {
    ...plan,
    routines: routines ? plan.routines.filter(({ id }) => routines.includes(id)) : plan.routines,
    bots: firstTask ? plan.bots : plan.bots.map((bot) => ({ ...bot, firstTask: null })),
  };
}

/**
 * Makes a Bot from a role with everything its job needs, through the same engine a company's plan
 * uses. The Bot stays when a part of it does not arrive; `missed` then names the part.
 */
export async function addBot(
  context: ApplyContext,
  catalog: TemplateCatalog,
  role: Role,
  { language, routines, firstTask, ...draft }: z.infer<typeof addBotInputSchema>,
  at: MakeStepper,
): Promise<BotSaved> {
  const { db, actor } = context;
  const saved = await makeBot(context, draft, at);
  at("parts");
  const { name, hue, role: purpose } = draft;
  // A one-role plan has its own alias, even when the profile is named `main` or `owner`.
  const id = "member";
  const plan = partsKept(planOfRole(catalog, role, { id, name, hue, purpose }, language), {
    ...(routines ? { routines } : {}),
    ...(firstTask === undefined ? {} : { firstTask }),
  });
  const install = await recordInstall(db, actor, {
    kind: "role",
    template: role.manifest.id,
    version: role.manifest.version,
    subject: saved.bot.id,
  });
  const { problems } = await applyInstall(
    { context, catalog },
    { ...install, done: [bindingKey(id, saved.bot.id), madeKey(saved.bot.id)] },
    { plan },
  );
  const missed = [...new Set(problems.map(({ part }) => partName(plan, part) ?? part))];
  return missed.length > 0 ? { ...saved, missed } : saved;
}
