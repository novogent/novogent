import { setup } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { directoryParts } from "../company/installations";
import { readReadiness } from "../company/readiness";
import { beginSetup } from "../company/setup";
import { protectedProcedure, superadminProcedure } from "../index";
import { changeMenu } from "../menu";
import { companyMain } from "../schemas/bot-id";
import type { Bot } from "../schemas/bots";
import { startingMenu } from "../schemas/menu";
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
      parts.map(async ({ source, bots }) => {
        if (!source) return { bots, counts: null };
        const { home } = source;
        const read =
          "conversationCounts" in home ? home.conversationCounts() : setup.conversationCounts(home);
        return { bots, counts: await read.catch(() => null) };
      }),
    );
    return {
      canSetUp: context.person?.superadmin === true,
      model,
      main,
      bots: setupBots(homes).filter(({ id }) => id === main.id || context.access.sees(id)),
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
   * Starts the conversation the owner chose in a fresh workspace. A template or imported settings
   * already establish the workspace, so the main Bot leaves those alone.
   */
  begin: superadminProcedure
    .input(beginSetupInputSchema)
    .output(beginSetupSchema)
    .handler(async ({ context, input }) => {
      const owner = { id: `person:${context.person.id}`, name: context.person.name };
      const started = await beginSetup(
        context.db,
        await context.hermes(),
        owner,
        input.language,
        input.purpose,
      );
      // Only a choice made in the welcome seeds this person's menu. A saved layout always wins.
      if (started && !context.bot && input.purpose !== "custom") {
        try {
          await changeMenu(context.db, context.person.id, context.actor, {
            revision: 0,
            layout: startingMenu(input.purpose),
          });
        } catch (error) {
          if (!(error instanceof ORPCError && error.code === "CONFLICT")) throw error;
        }
      }
      return { started };
    }),
};
