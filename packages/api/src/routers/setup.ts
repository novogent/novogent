import { directoryParts } from "../company/installations";
import { companyMain } from "../schemas/bot-id";
import type { Bot } from "../schemas/bots";
import { setup } from "@novogent/hermes";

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
  homes: readonly { bots: Bot[]; counts: { byBot: Record<string, number> } | null }[],
): SetupState["bots"] {
  return homes
    .flatMap(({ bots, counts }) =>
      bots.map(({ id, profileName, isDefault }) => ({
        id,
        chats: counts?.byBot[profileName] ?? 0,
        main: isDefault,
        order: profileName,
      })),
    )
    .sort(
      (a, b) =>
        Number(b.main) - Number(a.main) ||
        b.chats - a.chats ||
        a.order.localeCompare(b.order) ||
        a.id.localeCompare(b.id),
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
    const [parts, model] = await Promise.all([directoryParts(context), setup.modelReadiness(hub)]);
    const main = companyMain(parts.find((part) => part.primary && part.current)?.bots ?? []);
    if (!main) throw new Error("Cannot identify the main Bot");
    const homes = await Promise.all(
      parts.map(async ({ id, primary, bots, current }) => {
        const home = primary ? hub : id && context.installations?.destination(id);
        if (!current || !home) return { bots, counts: null };
        const read =
          "conversationCounts" in home ? home.conversationCounts() : setup.conversationCounts(home);
        return { bots, counts: await read.catch(() => null) };
      }),
    );
    return {
      canSetUp: context.person?.superadmin === true,
      model,
      main,
      bots: setupBots(homes),
      chats: homes.reduce<number | null>(
        (sum, { counts }) => (sum === null || !counts ? null : sum + counts.total),
        0,
      ),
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
