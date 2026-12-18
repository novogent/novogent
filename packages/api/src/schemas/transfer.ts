import { z } from "zod";

import { botIdSchema } from "./bots";
import {
  budgetLimitSchema,
  goalNumberSchema,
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

/**
 * The company's settings as a file another Novogent brings in: the operating policy, the goals
 * with their projects, each Bot's reporting line to another Bot and its directory entry, and the
 * budgets. People, their titles and the company's history stay with the installation they are in.
 */
export const settingsFileSchema = z.object({
  kind: z.literal(SETTINGS_FILE_KIND),
  exportedAt: z.number().int(),
  policy: operatingPolicySchema,
  goals: z
    .array(
      z.object({
        title: goalTitleSchema,
        target: goalNumberSchema,
        unit: goalUnitSchema,
        sourceFile: sourceFileSchema.nullable(),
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
    .max(1000),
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
    .max(1001),
});
export type SettingsFile = z.infer<typeof settingsFileSchema>;

/** What an import changed, each as an entry in the change log, and the Bots it found missing. */
export const settingsImportSchema = z.object({
  /** Whether the operating policy changed. */
  policy: z.boolean(),
  goals: z.number().int(),
  projects: z.number().int(),
  /** Bots whose reporting line and directory entry came from the file. */
  bots: z.number().int(),
  budgets: z.number().int(),
  /** Bots the file names that this installation does not have; what concerns them is skipped. */
  missingBots: z.array(z.string()),
});
export type SettingsImport = z.infer<typeof settingsImportSchema>;

/** Makes a person with an account an owner of the installation, or a member again. */
export const setOwnerInputSchema = z.object({
  userId: z.string().min(1).max(64),
  owner: z.boolean(),
});
