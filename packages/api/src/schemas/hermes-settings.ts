import { z } from "zod";

import { botIdSchema } from "./bots";

/** A setting of a Bot's Hermes config by its dotted key, as Hermes's schema names it. */
export const settingKeySchema = z
  .string()
  .trim()
  .max(200)
  .regex(/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/, "A dotted key such as compression.threshold");

/** A value Hermes keeps in config.yaml: text, a number, true or false, empty, or a list of those. */
export const settingValueSchema = z.union([
  z.string().max(4000),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.union([z.string().max(1000), z.number(), z.boolean()])).max(200),
]);

export const settingsListInputSchema = z.object({
  botId: botIdSchema,
  /** A section (`compression`) or a dotted part of one; without it, only the sections are listed. */
  within: settingKeySchema.optional(),
});

/** One setting of a Bot's Hermes config, with Hermes's own words for it. */
export const hermesSettingSchema = z.object({
  key: z.string(),
  /** Hermes's type: boolean, number, string, list, select, or any where Hermes names none. */
  type: z.string(),
  description: z.string(),
  category: z.string(),
  /** The values a `select` takes; null for other types and for a list too long to show. */
  options: z.array(z.string()).nullable(),
  /** The value the Bot runs with; null for a secret, which is never shown. */
  value: z.unknown(),
  /** Why `set` refuses this setting, naming the action that changes it; null when `set` takes it. */
  refused: z.string().nullable(),
});
export type HermesSettingView = z.infer<typeof hermesSettingSchema>;

export const settingsListSchema = z.object({
  /** Every top-level section with its number of settings, in Hermes's order. */
  sections: z.array(z.object({ name: z.string(), count: z.number().int().positive() })),
  /** The settings within `within`; empty without it. */
  settings: z.array(hermesSettingSchema),
});

export const settingSetInputSchema = z.object({
  botId: botIdSchema,
  key: settingKeySchema,
  value: settingValueSchema,
});

/** When a change takes effect: with the Bot's next message, its next session, or a messaging restart. */
export const settingAppliesSchema = z.enum(["now", "nextSession", "messagingRestart"]);

export const settingSetResultSchema = z.object({
  key: z.string(),
  before: z.unknown(),
  after: z.unknown(),
  /** False when the setting already had the value; nothing was written or recorded. */
  changed: z.boolean(),
  applies: settingAppliesSchema,
});

/** A setting's value as the change log records it before and after a change. */
export const settingRecordSchema = z.object({ value: z.unknown() });
