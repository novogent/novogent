import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { profileName } from "../company/identity";
import { protectedProcedure, superadminProcedure } from "../index";
import type { Context } from "../context";
import { pickModel, type PickerAction } from "../company/model-picker";
import { botIdSchema } from "../schemas/bots";
import {
  helpersModelSchema,
  modelOptionsSchema,
  modelPickSchema,
  setHelpersInputSchema,
  setModelInputSchema,
  setModelResultSchema,
  thinkingSchema,
} from "../schemas/models";

// A Bot's model and thinking level. Connecting a model service (a sign-in or an API key) is the
// accounts router's; this router only picks among what is connected.

async function picker(context: Context, botId: string, action: PickerAction, signal?: AbortSignal) {
  const remote = await context.installations?.remoteBinding(botId);
  if (remote) {
    const result = await remote.home.picker(remote.bot, action, signal);
    await remote.verify();
    return result;
  }
  const hub = await context.hermes(botId);
  return pickModel(hub, profileName(hub, botId), action);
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

  /** Gives the Bot a model; its Bot Chat uses it from the next reply on. */
  set: protectedProcedure
    .input(setModelInputSchema)
    .output(setModelResultSchema)
    .handler(async ({ context, input: { botId, ...pick }, signal }) => {
      const result = await picker(context, botId, { op: "set", ...pick }, signal);
      if (result.op !== "set") throw new ORPCError("CONFLICT");
      return { outcome: result.outcome, warnings: result.warnings };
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

  /** The model the Bot's helpers work with, or null for the Bot's own. */
  helpers: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(helpersModelSchema)
    .handler(async ({ context, input, signal }) => {
      const result = await picker(context, input.botId, { op: "helpers" }, signal);
      if (result.op !== "helpers") throw new ORPCError("CONFLICT");
      return { pick: result.pick };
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
