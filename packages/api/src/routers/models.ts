import { accounts, botModels, profiles } from "@novogent/hermes";
import { z } from "zod";

import { profileName } from "../company/identity";
import { protectedProcedure } from "../index";
import { refreshBotInfo } from "../live/bot-live";
import { restingModelsOf, restingUntil } from "./accounts";
import { botIdSchema } from "../schemas/bots";
import {
  modelOptionsSchema,
  modelPickSchema,
  setModelInputSchema,
  setModelResultSchema,
  thinkingOf,
  thinkingSchema,
  type ModelOptions,
  type Thinking,
} from "../schemas/models";

// A Bot's model and thinking level. Connecting a model service (a sign-in or an API key) is the
// accounts router's; this router only picks among what is connected.

/** Novogent's levels in Hermes's effort words. */
export const EFFORT: Record<Thinking, botModels.Effort> = {
  auto: "medium",
  quick: "low",
  deep: "high",
  max: "max",
};

export const modelsRouter = {
  /** The models a Bot can use, the one it uses, the installation's pins and its thinking level. */
  options: protectedProcedure
    .input(z.object({ botId: botIdSchema, refresh: z.boolean().default(false) }))
    .output(modelOptionsSchema)
    .handler(async ({ context, input }): Promise<ModelOptions> => {
      const hub = await context.hermes(input.botId);
      const profile = profileName(hub, input.botId);
      const [options, pins, effort] = await Promise.all([
        botModels.botModelOptions(hub, profile, input.refresh),
        botModels.modelPins(hub).catch(() => []),
        botModels.botEffort(hub, profile).catch(() => "medium"),
      ]);
      const now = Date.now();
      return {
        current:
          options.model && options.provider
            ? { service: options.provider, model: options.model }
            : null,
        groups: options.providers.map((provider) => {
          const resting = restingModelsOf(provider.limit, now);
          return {
            service: provider.slug,
            name: provider.name,
            restingUntil: restingUntil(provider.limit, now),
            signInExpired: accounts.signInExpired(provider),
            featured: (provider.featured_models ?? []).filter((id) => provider.models.includes(id)),
            models: provider.models.map((id) => ({
              id,
              reasoning: provider.capabilities?.[id]?.reasoning !== false,
              price: botModels.modelPrice(provider, id),
              restingUntil: resting.find((row) => row.model === id)?.until ?? null,
            })),
          };
        }),
        pins,
        thinking: thinkingOf(effort),
      };
    }),

  /** Gives the Bot a model; its Bot Chat uses it from the next reply on. */
  set: protectedProcedure
    .input(setModelInputSchema)
    .output(setModelResultSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const outcome = await botModels.setBotModel(
        hub,
        profileName(hub, input.botId),
        { provider: input.service, model: input.model },
        input.confirmCostly,
      );
      if (outcome === "saved") await refreshBotInfo(hub, input.botId);
      return { outcome };
    }),

  /** Sets how hard the Bot thinks, for every chat it has. */
  setThinking: protectedProcedure
    .input(z.object({ botId: botIdSchema, thinking: thinkingSchema }))
    .output(z.object({ thinking: thinkingSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await botModels.setBotEffort(hub, profileName(hub, input.botId), EFFORT[input.thinking]);
      await refreshBotInfo(hub, input.botId);
      return { thinking: input.thinking };
    }),

  /** Pins a model to the top of every model list of this installation, or takes it off. */
  pin: protectedProcedure
    .input(modelPickSchema.extend({ pinned: z.boolean() }))
    .output(z.object({ pins: z.array(z.string()) }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const key = `${input.service}::${input.model}`;
      await profiles.configureProfile(hub, "default", {
        uiMeta: (row) =>
          botModels.pinsRecord(row, (pins) => [
            ...pins.filter((pin) => pin !== key),
            ...(input.pinned ? [key] : []),
          ]),
      });
      return { pins: await botModels.modelPins(hub) };
    }),
};
