import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { profileName } from "../company/identity";
import { protectedProcedure } from "../index";
import type { Context } from "../context";
import { pickModel, type PickerAction } from "../company/model-picker";
import { botIdSchema } from "../schemas/bots";
import {
  modelOptionsSchema,
  modelPickSchema,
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
