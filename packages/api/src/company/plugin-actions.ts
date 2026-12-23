import { keys, plugins, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  pluginKeySchema,
  pluginNameSchema,
  pluginUpdateAcceptSchema,
  pluginUpdateProgressSchema,
  pluginUpdatesSchema,
} from "../schemas/abilities";
import { keyNameSchema } from "../schemas/passwords";
import { keyValue } from "./password-actions";

const name = pluginNameSchema;

/** What a person does with plugins a Bot already has; `tool-actions.ts` lists and installs them. */
export const pluginAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("updates") }),
  z.strictObject({
    op: z.literal("update"),
    name: name.optional(),
    accept: pluginUpdateAcceptSchema.optional(),
  }),
  z.strictObject({ op: z.literal("updateState"), job: z.uuid() }),
  z.strictObject({ op: z.literal("setAuto"), on: z.boolean() }),
  z.strictObject({ op: z.literal("remove"), name }),
  z.strictObject({ op: z.literal("keys"), name }),
  z.strictObject({ op: z.literal("saveKey"), name, key: keyNameSchema, value: keyValue }),
]);
export type PluginAction = z.infer<typeof pluginAction>;

export const pluginResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("updates"), updates: pluginUpdatesSchema }),
  z.strictObject({ op: z.literal("update"), job: z.uuid() }),
  z.strictObject({ op: z.literal("updateState"), progress: pluginUpdateProgressSchema }),
  z.strictObject({ op: z.literal("setAuto"), on: z.boolean() }),
  z.strictObject({ op: z.literal("remove") }),
  z.strictObject({ op: z.literal("keys"), keys: z.array(pluginKeySchema) }),
  z.strictObject({ op: z.literal("saveKey") }),
]);
export type PluginResult = z.infer<typeof pluginResult>;

async function run(hub: HermesHub, profile: string, action: PluginAction): Promise<PluginResult> {
  const { op } = action;
  switch (op) {
    case "updates":
      return { op, updates: await plugins.pluginUpdates(hub.bot(profile)) };
    case "update":
      return { op, job: plugins.startPluginUpdate(hub, profile, action) };
    case "updateState":
      return { op, progress: plugins.pluginUpdateState(hub.bot(profile), action.job) };
    case "setAuto":
      return { op, on: await plugins.setPluginAutoUpdate(hub.bot(profile), action.on) };
    case "remove":
      await plugins.removePlugin(hub, profile, action.name);
      return { op };
    case "keys":
      return { op, keys: await plugins.pluginKeys(hub, profile, action.name) };
    case "saveKey":
      await plugins.savePluginKey(hub, profile, action.name, action.key, action.value);
      return { op };
  }
}

export function executePlugin(
  hub: HermesHub,
  profile: string,
  action: PluginAction,
): Promise<PluginResult> {
  return run(hub, profile, action).catch((error: unknown) => {
    if (error instanceof plugins.PluginUnknown || error instanceof keys.KeyNameRefused)
      throw new ORPCError("NOT_FOUND");
    throw error;
  });
}
