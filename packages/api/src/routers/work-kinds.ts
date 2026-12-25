import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { standingOf } from "../access/authority";
import { runTeammateAction } from "../company/ability-dispatch";
import { LinkRefused } from "../company/board";
import { KindGone, removeKind, saveKind, startKind, workKinds } from "../company/work-kinds";
import type { Context } from "../context";
import { protectedProcedure, signature } from "../index";
import {
  kindIdSchema,
  saveKindInputSchema,
  startKindInputSchema,
  workKindSchema,
  workPlanSchema,
} from "../schemas/work-plans";
import type { CompanySource } from "../company/installations";

// Kinds of work with fixed steps (ADR-024). Whoever may give the Bots of its steps work sets one up
// and starts it; each change is an audit entry that can be undone.

const kindsSchema = z.array(workKindSchema);

function refused(error: unknown): never {
  if (error instanceof KindGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof LinkRefused)
    throw new ORPCError("STEPS_APART", {
      status: 409,
      message: "Steps that follow each other need Bots of one computer.",
    });
  throw error;
}

/** The Bot that starts the work is told of its end in the chat it is asked in. */
async function giverOf(source: CompanySource & Pick<Context, "bot">) {
  const { bot } = source;
  if (!bot) return null;
  const origin = bot.session
    ? await runTeammateAction(source, bot.profile, { op: "origin", session: bot.session })
    : null;
  return { botId: bot.profile, topic: origin?.op === "origin" ? (origin.topic ?? null) : null };
}

export const workKindsRouter = {
  /** The company's kinds of work, each with its steps, their Bots and what each step does. */
  list: protectedProcedure.output(kindsSchema).handler(({ context }) => workKinds(context)),

  /** Creates a kind of work, or changes the one `id` names; what is under way keeps its steps. */
  save: protectedProcedure
    .input(saveKindInputSchema)
    .output(z.object({ id: kindIdSchema, kinds: kindsSchema }))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input }) => {
      for (const { botId } of input.steps) context.access.require(botId, "assign");
      const id = await saveKind(context, context.actor, input).catch(refused);
      return { id, kinds: await workKinds(context) };
    }),

  /** Takes a kind of work away; what was started stays on the board. */
  remove: protectedProcedure
    .input(z.object({ id: kindIdSchema }))
    .output(kindsSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input }) => {
      await removeKind(context, context.actor, input.id).catch(refused);
      return workKinds(context);
    }),

  /** Starts a piece of work of a kind: the first step's Bot begins, and each step follows by itself. */
  start: protectedProcedure
    .input(startKindInputSchema)
    .output(workPlanSchema)
    .errors({ NOT_FOUND: {}, STEPS_APART: { status: 409 } })
    .handler(async ({ context, input }) =>
      startKind(context, input, {
        giver: await giverOf(context),
        name: signature(context),
        asker: standingOf(context),
      }).catch(refused),
    ),
};
