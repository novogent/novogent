import { z } from "zod";

import { botIdSchema } from "./bots.ts";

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
export type SettingValue = z.infer<typeof settingValueSchema>;

/** Which settings to list, by one of three ways; with none, only the sections are listed. */
export const settingsWantedSchema = z.object({
  /** A section (`compression`) or a dotted part of one. */
  within: settingKeySchema.optional(),
  /** Exactly these settings, in the order asked; one Hermes does not have is left out. */
  keys: z.array(settingKeySchema).max(60).optional(),
  /** Words that all occur in a setting's key or Hermes's description of it. */
  search: z.string().trim().min(2).max(100).optional(),
});

export const settingsListInputSchema = settingsWantedSchema.extend({ botId: botIdSchema });

/** Why a guarded setting is nobody's to change here, for a screen to say in the reader's words. */
export const settingGuardSchema = z.enum([
  "approvals",
  "allowedCommands",
  "container",
  "suggestions",
  "apiHost",
  "remoteAccess",
  "skillWords",
]);
export type SettingGuard = z.infer<typeof settingGuardSchema>;

/** What stands before `set`, as data beside the words in `refused`. */
export const settingHeldSchema = z.discriminatedUnion("by", [
  /** Another action owns the setting. */
  z.object({ by: z.literal("action"), action: z.string() }),
  z.object({ by: z.literal("guard"), guard: settingGuardSchema }),
  z.object({ by: z.literal("secret") }),
  /** Its value has parts of its own, so no single value replaces it. */
  z.object({ by: z.literal("shape") }),
  /** `BOT_SETTINGS` does not list it, so a Bot leaves it alone. */
  z.object({ by: z.literal("bot") }),
]);
export type SettingHeld = z.infer<typeof settingHeldSchema>;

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
  /** Hermes's own default, which `set` puts back; null for a secret. */
  standard: z.unknown(),
  /** Why `set` refuses this setting, naming the action that changes it; null when `set` takes it. */
  refused: z.string().nullable(),
  held: settingHeldSchema.nullable(),
});
export type HermesSettingView = z.infer<typeof hermesSettingSchema>;

export const settingsListSchema = z.object({
  /** Every top-level section with its number of settings, in Hermes's order. */
  sections: z.array(z.object({ name: z.string(), count: z.number().int().positive() })),
  /** The settings asked for; empty when none were. */
  settings: z.array(hermesSettingSchema),
  /** How many settings a search found, which may be more than it lists. */
  found: z.number().int().nonnegative(),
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
export const settingRecordSchema = z.object({
  value: z.unknown().optional(),
  /** A repair took this value out because Hermes found fault with it. */
  repaired: z.literal(true).optional(),
});
