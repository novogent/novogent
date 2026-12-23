import { setup } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { accessAfterRoster } from "../access/access";
import { freshBots } from "../bot-record";
import { directoryParts } from "../company/installations";
import { finishIntroduction } from "../company/introduction";
import { readOnboarding } from "../company/onboarding";
import { endRecord, markRecord, startRecord } from "../company/onboarding-record";
import { readReadiness } from "../company/readiness";
import { beginSetup } from "../company/setup";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import { changeMenu } from "../menu";
import { companyMain } from "../schemas/bot-id";
import type { Bot } from "../schemas/bots";
import { startingMenu } from "../schemas/menu";
import {
  beginSetupInputSchema,
  beginSetupSchema,
  markStepInputSchema,
  onboardingSchema,
  readinessSchema,
  setupStateSchema,
  startOnboardingInputSchema,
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
    const access = await accessAfterRoster(context);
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
      bots: setupBots(homes).filter(({ id }) => id === main.id || access.sees(id)),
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
      const started = await beginSetup(context, context.person, input.language, input.purpose);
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

  /** The owner's setup with the main Bot: its steps and how each stands; null while none started. */
  onboarding: superadminProcedure
    .output(onboardingSchema.nullable())
    .handler(({ context }) => readOnboarding(context)),

  /**
   * Starts the setup with the main Bot, or starts it again with what was skipped. The Bot brings it
   * up in the owner's next conversation; nothing is sent.
   */
  startOnboarding: superadminProcedure
    .input(startOnboardingInputSchema)
    .output(onboardingSchema.nullable())
    .handler(async ({ context, input }) => {
      const main = companyMain(await freshBots(await context.hermes()));
      if (!main) throw new Error("Cannot identify the main Bot");
      await startRecord(context.db, context.person.id, { botId: main.id, purpose: input.purpose });
      return readOnboarding(context);
    }),

  /** Settles a step of the running setup, or opens it again. */
  markStep: superadminProcedure
    .input(markStepInputSchema)
    .output(onboardingSchema.nullable())
    .handler(async ({ context, input }) => {
      if (!(await markRecord(context.db, context.person.id, input.step, input.state)))
        throw new ORPCError("CONFLICT", { message: "No setup is running." });
      return readOnboarding(context);
    }),

  /** Ends the setup before its last step; the Bot brings none of it up again. */
  closeOnboarding: superadminProcedure
    .output(onboardingSchema.nullable())
    .handler(async ({ context }) => {
      await endRecord(context.db, "closed", context.person.id);
      return readOnboarding(context);
    }),

  /** Ends the introduction a Bot gives a person who came with an invitation, for that person. */
  finishIntroduction: personProcedure
    .output(z.object({ finished: z.literal(true) }))
    .handler(async ({ context }) => {
      await finishIntroduction(context.db, context.person.id);
      return { finished: true as const };
    }),
};
