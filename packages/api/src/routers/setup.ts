import type { BoundProfile } from "../company/bindings";
import { discoverBots } from "../company/identity";
import { setup } from "@novogent/hermes";

import { primaryProfile, toBot } from "../bot-record";
import { readReadiness } from "../company/readiness";
import { beginSetup } from "../company/setup";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  beginSetupInputSchema,
  beginSetupSchema,
  readinessSchema,
  setupStateSchema,
  type SetupState,
} from "../schemas/setup";

/**
 * The Bots in welcome order: the main Bot first, then by how many conversations people had with
 * each, then by id so the order holds between reads.
 */
export function setupBots(
  listed: readonly Pick<BoundProfile, "botId" | "profile" | "main">[],
  chatsByBot: Readonly<Record<string, number>>,
): SetupState["bots"] {
  return listed
    .map((row) => ({
      id: row.botId,
      chats: chatsByBot[row.profile.name] ?? 0,
      main: row.main,
      order: row.profile.name,
    }))
    .sort(
      (a, b) =>
        Number(b.main) - Number(a.main) || b.chats - a.chats || a.order.localeCompare(b.order),
    )
    .map(({ id, chats }) => ({ id, chats }));
}

export const setupRouter = {
  /**
   * What this installation still needs: a model for the main Bot, a first Bot, or nothing. Members
   * read it too, to learn that the company is still being set up.
   */
  state: protectedProcedure.output(setupStateSchema).handler(async ({ context }) => {
    const hub = await context.hermes();
    const [listed, model, counts] = await Promise.all([
      discoverBots(hub),
      setup.modelReadiness(hub),
      setup.conversationCounts(hub).catch(() => null),
    ]);
    const listedMain = primaryProfile(listed);
    if (!listedMain) throw new Error("Cannot identify the main Bot");
    return {
      canSetUp: context.person?.superadmin === true,
      model,
      main: toBot(listedMain),
      bots: setupBots(listed, counts?.byBot ?? {}),
      chats: counts ? counts.total : null,
    };
  }),

  /**
   * How ready the installation is, one item per capability it sets up: its state, what is missing,
   * the action that fixes it and whose input that needs. Any caller reads it; a member reads only
   * whether the owners' items (backups, remote access, memory, their phones, Hermes) are ready.
   */
  readiness: protectedProcedure
    .output(readinessSchema)
    .handler(({ context }) => readReadiness(context)),

  /**
   * Hands a new company's setup to its main Bot (references/company.md of Novogent's guide), which
   * then asks the owner about the company in its chat. Does nothing for a company already set up or
   * made from a template or settings file.
   */
  begin: superadminProcedure
    .input(beginSetupInputSchema)
    .output(beginSetupSchema)
    .handler(async ({ context, input }) => {
      const owner = { id: `person:${context.person.id}`, name: context.person.name };
      const started = await beginSetup(context.db, await context.hermes(), owner, input.language);
      return { started };
    }),
};
