import { accounts, botModels, profiles, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { refreshBotInfo } from "../live/bot-live";
import { restingModelsOf, restingUntil } from "./account-actions";
import {
  modelOptionsSchema,
  modelPickSchema,
  setModelInputSchema,
  setModelResult,
  setModelResultSchema,
  thinkingOf,
  thinkingSchema,
  type ModelOptions,
  type Thinking,
} from "../schemas/models";

/** Novogent's levels in Hermes's effort words. */
export const EFFORT: Record<Thinking, botModels.Effort> = {
  auto: "medium",
  quick: "low",
  deep: "high",
  max: "max",
};

export const pickerAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("options"), refresh: z.boolean() }),
  setModelInputSchema
    .omit({ botId: true })
    .extend({ op: z.literal("set"), confirmed: z.boolean() })
    .strict(),
  z.strictObject({ op: z.literal("thinking"), thinking: thinkingSchema }),
  modelPickSchema.extend({ op: z.literal("pin"), pinned: z.boolean() }).strict(),
]);
export type PickerAction = z.infer<typeof pickerAction>;
export const pickerResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("options"), options: modelOptionsSchema }),
  setModelResultSchema.extend({ op: z.literal("set") }),
  z.strictObject({ op: z.literal("thinking"), thinking: thinkingSchema }),
  z.strictObject({ op: z.literal("pin"), pins: z.array(z.string()) }),
  z.strictObject({ op: z.literal("unavailable") }),
]);

async function optionsFor(
  hub: HermesHub,
  profile: string,
  refresh: boolean,
): Promise<ModelOptions> {
  const [options, pins, effort] = await Promise.all([
    botModels.botModelOptions(hub, profile, refresh),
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
}

/** Service and model names are local to the authenticated installation, even when two catalogs overlap. */
export async function pickModel(
  hub: HermesHub,
  profile: string,
  input: PickerAction,
): Promise<z.infer<typeof pickerResult>> {
  const { op } = input;
  if (op === "options") return { op, options: await optionsFor(hub, profile, input.refresh) };
  if (op === "thinking") {
    await botModels.setBotEffort(hub, profile, EFFORT[input.thinking]);
    await refreshBotInfo(hub.bot(profile));
    return { op, thinking: input.thinking };
  }
  if (op === "set" || input.pinned) {
    // Hermes serves the first list from disk. A new profile can share a login
    // before its cache contains the models that login offers.
    const available = async (refresh: boolean) => {
      const { providers } = await botModels.botModelOptions(hub, profile, refresh);
      return providers.some(
        (row) =>
          row.slug === input.service &&
          !accounts.signInExpired(row) &&
          row.models.includes(input.model),
      );
    };
    if (!(await available(false)) && !(await available(true))) return { op: "unavailable" };
  }
  if (op === "set") {
    const pick = { provider: input.service, model: input.model };
    const result = setModelResult(await botModels.setBotModel(hub, profile, pick, input.confirmed));
    if (result.outcome === "saved") await refreshBotInfo(hub.bot(profile));
    return { op, ...result };
  }
  const key = `${input.service}::${input.model}`;
  const saved = await profiles.configureProfile(hub, "default", {
    uiMeta: (row) =>
      botModels.pinsRecord(row, (pins) => [
        ...pins.filter((pin) => pin !== key),
        ...(input.pinned ? [key] : []),
      ]),
  });

  if (saved.look !== "saved") return { op: "unavailable" };
  return { op, pins: await botModels.modelPins(hub) };
}
