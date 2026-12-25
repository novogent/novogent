import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { pickOnHome as picker } from "../company/bot-model";
import { hasBudget } from "../company/budget";
import { organizationDesk } from "../company/organization";
import { MainFollowsNothing, ModelForNobody, teamModels } from "../company/team-models";
import { protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { memberKeySchema } from "../schemas/company";
import {
  confirmedSchema,
  followedModelSchema,
  helpersCarryOnSchema,
  helpersModelSchema,
  helpersSettingsSchema,
  modelOptionsSchema,
  modelPickSchema,
  setHelpersInputSchema,
  setModelInputSchema,
  setModelResultSchema,
  setTeamModelInputSchema,
  setTeamModelResultSchema,
  thinkingSchema,
} from "../schemas/models";

// A Bot's model and thinking level. Connecting a model service (a sign-in or an API key) is the
// accounts router's; this router only picks among what is connected.

/** No connected service of the Bots offers the model, or the main Bot was asked to follow one. */
function refused(error: unknown): never {
  if (error instanceof ModelForNobody || error instanceof MainFollowsNothing)
    throw new ORPCError("CONFLICT");
  throw error;
}

export const modelsRouter = {
  /** The models a Bot can use, the one it uses, the installation's pins and its thinking level. */
  options: protectedProcedure
    .input(z.object({ botId: botIdSchema, refresh: z.boolean().default(false) }))
    .output(modelOptionsSchema)
    .handler(async ({ context, input, signal }) => {
      const result = await picker(
        context,
        input.botId,
        { op: "options", refresh: input.refresh },
        signal,
      );
      if (result.op !== "options") throw new ORPCError("CONFLICT");
      return result.options;
    }),

  /**
   * Gives the Bot a model of its own; its Bot Chat uses it from the next reply on. The main Bot's is
   * the workspace's when an owner sets it, so the Bots that follow the workspace take it too.
   */
  set: protectedProcedure
    .input(setModelInputSchema)
    .output(setModelResultSchema)
    .handler(({ context, input: { botId, confirmed, ...pick }, signal }) =>
      teamModels(context).choose(botId, pick, context.access.owner, async () => {
        const result = await picker(context, botId, { op: "set", ...pick, confirmed }, signal);
        if (result.op !== "set") throw new ORPCError("CONFLICT");
        return { outcome: result.outcome, warnings: result.warnings };
      }),
    ),

  /** Whether the Bot has a model of its own, and which team or the workspace it follows without. */
  source: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(followedModelSchema)
    .handler(async ({ context, input }) => {
      const source = await teamModels(context).read(input);
      const hidden = source.team !== null && !context.access.seesMember(source.team);
      return hidden ? { ...source, team: null } : source;
    }),

  /** Takes the Bot's own model away, so it follows its team or the workspace again. */
  follow: protectedProcedure
    .input(z.object({ botId: botIdSchema, confirmed: confirmedSchema }))
    .output(setModelResultSchema)
    .handler(({ context, input: { botId, confirmed } }) =>
      teamModels(context).follow(botId, confirmed).catch(refused),
    ),

  /** The model of a team, and what it takes without one of its own. */
  team: superadminProcedure
    .input(z.object({ team: memberKeySchema }))
    .output(followedModelSchema)
    .handler(({ context, input }) => teamModels(context).read(input)),

  /**
   * Gives a team a model, or takes it away with null. Every Bot of the team without a model of its
   * own takes it at once. An audit entry with its undo.
   */
  setTeam: superadminProcedure
    .input(setTeamModelInputSchema)
    .output(setTeamModelResultSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input: { team, pick, confirmed }, errors }) => {
      if (pick && !(await organizationDesk(context).chart(true)).teams.includes(team))
        throw errors.NOT_FOUND();
      return teamModels(context).setTeam(context.actor, team, pick, confirmed).catch(refused);
    }),

  /** Sets how hard the Bot thinks, for every chat it has. */
  setThinking: protectedProcedure
    .input(z.object({ botId: botIdSchema, thinking: thinkingSchema }))
    .output(z.object({ thinking: thinkingSchema }))
    .handler(async ({ context, input, signal }) => {
      const result = await picker(
        context,
        input.botId,
        { op: "thinking", thinking: input.thinking },
        signal,
      );
      if (result.op !== "thinking") throw new ORPCError("CONFLICT");
      return { thinking: result.thinking };
    }),

  /**
   * The model the Bot's helpers work with, or null for the Bot's own, and whether one that a limit or
   * a restart cut off goes on by itself.
   */
  helpers: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(helpersSettingsSchema)
    .handler(async ({ context, input, signal }) => {
      const [result, budgeted] = await Promise.all([
        picker(context, input.botId, { op: "helpers" }, signal),
        hasBudget(context.db, input.botId),
      ]);
      if (result.op !== "helpers") throw new ORPCError("CONFLICT");
      return { pick: result.pick, carryOn: result.carryOn, budgeted };
    }),

  /**
   * Whether helpers go on by themselves after a limit or a restart. Nobody watches such a run, so it
   * is turned on only for a Bot whose budget stops it: `CONFLICT` without one.
   */
  setHelpersCarryOn: superadminProcedure
    .input(helpersCarryOnSchema.extend({ botId: botIdSchema }))
    .output(helpersCarryOnSchema)
    .handler(async ({ context, input: { botId, carryOn }, signal }) => {
      if (carryOn && !(await hasBudget(context.db, botId))) throw new ORPCError("CONFLICT");
      const result = await picker(context, botId, { op: "setCarryOn", carryOn }, signal);
      if (result.op !== "setCarryOn") throw new ORPCError("CONFLICT");
      return { carryOn: result.carryOn };
    }),

  /** Gives the Bot's helpers their own model, or the Bot's with null, from the next helper on. */
  setHelpers: superadminProcedure
    .input(setHelpersInputSchema)
    .output(helpersModelSchema)
    .handler(async ({ context, input: { botId, pick }, signal }) => {
      const result = await picker(context, botId, { op: "setHelpers", pick }, signal);
      if (result.op !== "setHelpers") throw new ORPCError("CONFLICT");
      return { pick: result.pick };
    }),

  /** Pins a model to the top of every model list of this installation, or takes it off. */
  pin: protectedProcedure
    .input(modelPickSchema.extend({ botId: botIdSchema, pinned: z.boolean() }))
    .output(z.object({ pins: z.array(z.string()) }))
    .handler(async ({ context, input: { botId, ...pick }, signal }) => {
      const result = await picker(context, botId, { op: "pin", ...pick }, signal);
      if (result.op !== "pin") throw new ORPCError("CONFLICT");
      return { pins: result.pins };
    }),
};
