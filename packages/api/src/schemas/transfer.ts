import { z } from "zod";

import { botIdSchema, profileNameSchema } from "./bots";
import {
  budgetLimitSchema,
  goalKindSchema,
  goalNumberSchema,
  goalRhythmSchema,
  goalTitleSchema,
  goalUnitSchema,
  memberKeepsSchema,
  operatingPolicySchema,
  sourceFileSchema,
  warnPercentSchema,
} from "./company";

/** What a settings file says it is, so another file is refused before anything is written. */
export const SETTINGS_FILE_KIND = "novogent-settings";

/** The largest settings file an import reads; the company's settings are a few kilobytes. */
export const SETTINGS_FILE_MAX_BYTES = 2 * 1024 * 1024;
const MAX_MEMBERS = 1000;
const MAX_BUDGETS = 1001;
// A review Bot, both ends of each reporting line and one Bot per budget.
const MAX_REFERENCES = 1 + MAX_MEMBERS * 2 + MAX_BUDGETS;

/**
 * The company's settings as a file another Novogent brings in: the operating policy, the goals
 * with their projects, each Bot's reporting line to another Bot and its directory entry, and the
 * budgets. People, their titles and the company's history stay with the installation they are in.
 */
export const settingsFileSchema = z.strictObject({
  kind: z.literal(SETTINGS_FILE_KIND),
  exportedAt: z.number().int(),
  /** Source labels help the owner choose. Only the keys identify Bots. */
  labels: z.record(botIdSchema, profileNameSchema),
  policy: operatingPolicySchema,
  goals: z
    .array(
      z.object({
        title: goalTitleSchema,
        target: goalNumberSchema,
        unit: goalUnitSchema,
        sourceFile: sourceFileSchema.nullable(),
        // Absent in a file from before a goal said which way is better.
        kind: goalKindSchema.nullable().default(null),
        targetTo: goalNumberSchema.nullable().default(null),
        dueDay: z.iso.date().nullable().default(null),
        rhythm: goalRhythmSchema.default("week"),
        projects: z.array(goalTitleSchema).max(200),
      }),
    )
    .max(500),
  bots: z
    .array(
      z.object({
        id: botIdSchema,
        /** The Bot it reports to; a line to a person stays behind. */
        reportsTo: botIdSchema.nullable(),
        keeps: memberKeepsSchema.nullable(),
      }),
    )
    .max(MAX_MEMBERS)
    .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length),
  budgets: z
    .array(
      z.object({
        /** The Bot the budget limits; null for the company's and a team's. */
        botId: botIdSchema.nullable(),
        /** The Bot whose team the budget limits; a team a person leads stays behind with them. */
        team: botIdSchema.nullable(),
        limitCents: budgetLimitSchema,
        warnPercent: warnPercentSchema,
      }),
    )
    .max(MAX_BUDGETS)
    .refine((rows) => rows.every(({ botId, team }) => botId === null || team === null))
    .refine(
      (rows) =>
        new Set(rows.map(({ botId, team }) => JSON.stringify([botId, team]))).size === rows.length,
    ),
});
export type SettingsFile = z.infer<typeof settingsFileSchema>;

export const settingsMappingSchema = z
  .array(z.strictObject({ source: botIdSchema, target: botIdSchema }))
  .max(MAX_REFERENCES);
export type SettingsMapping = z.infer<typeof settingsMappingSchema>;

/** Unmatched source references and verified destinations left after exact matches. */
export const settingsChoicesSchema = z.object({
  sources: z
    .array(z.object({ id: botIdSchema, label: profileNameSchema.nullable() }))
    .max(MAX_REFERENCES),
  targets: z.array(botIdSchema),
});
export type SettingsChoices = z.infer<typeof settingsChoicesSchema>;

/** What an import changed, each as an entry in the change log. */
export const settingsImportSchema = z.object({
  /** Whether the operating policy changed. */
  policy: z.boolean(),
  goals: z.number().int(),
  projects: z.number().int(),
  /** Bots whose reporting line and directory entry came from the file. */
  bots: z.number().int(),
  budgets: z.number().int(),
});
export type SettingsImport = z.infer<typeof settingsImportSchema>;

/** Makes a person with an account an owner of the installation, or a member again. */
export const setOwnerInputSchema = z.object({
  userId: z.string().min(1).max(64),
  owner: z.boolean(),
});
