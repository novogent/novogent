import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { installationChoiceSchema } from "./enrollment.ts";
import { settingValueSchema } from "./hermes-settings.ts";

/** Existing company status checks ask about the primary. */
export const healthInputSchema = z.object({ home: installationChoiceSchema }).optional();

/** Where a log comes from: one of Hermes's logs, or Novogent's own server. */
export const logSourceSchema = z.enum(["agent", "errors", "gateway", "mcp", "update", "server"]);
export type LogSource = z.infer<typeof logSourceSchema>;

/** The lowest level a Hermes log line is shown at; `all` shows every line. */
export const logLevelSchema = z.enum(["all", "info", "warning", "error"]);
export type LogLevelChoice = z.infer<typeof logLevelSchema>;

const search = z.string().trim().max(200);

/** The company server has no profile. Every Hermes source requires a specific Bot. */
export const serverLogInputSchema = z.discriminatedUnion("source", [
  z.strictObject({ source: z.literal("server"), search }),
  z.strictObject({
    source: logSourceSchema.exclude(["server"]),
    botId: botIdSchema,
    level: logLevelSchema,
    search,
  }),
]);

/** The newest lines, oldest first; null when this server keeps no log of its own here. */
export const serverLogSchema = z.object({ lines: z.array(z.string()).nullable() });
export type ServerLog = z.infer<typeof serverLogSchema>;

/**
 * What a problem in a Bot's settings is about, for a page to say it in the reader's language: a value
 * Hermes cannot use (`value`, `timezone`), a list kept as text (`list`), a setting in a place Hermes
 * reads none (`misplaced`), the model servers (`servers`), the backup model (`backup`), a file that
 * does not read (`unreadable`), or something only Hermes's words tell (`other`).
 */
export const settingProblemSchema = z.object({
  /** Names the problem to `settings.fixProblem`. */
  id: z.string().regex(/^[0-9a-f]{32}$/),
  severity: z.enum(["error", "warning"]),
  /** Hermes's own words, technical and in English. */
  message: z.string(),
  hint: z.string().nullable(),
  kind: z.enum([
    "value",
    "timezone",
    "list",
    "misplaced",
    "servers",
    "backup",
    "unreadable",
    "other",
  ]),
  key: z.string().nullable(),
  /** The value that is wrong; null when it is not known or not to be shown. */
  now: settingValueSchema,
  /** What counts after the repair, or for `misplaced` what the Bot's model has under this name. */
  next: settingValueSchema,
  /** One repair is certain, and `settings.fixProblem` does it. */
  fixable: z.boolean(),
});
export type SettingProblem = z.infer<typeof settingProblemSchema>;

/**
 * The problems in each Bot's settings: those Hermes finds, and
 * the Bots whose turns run in Codex instead of Hermes (`inCodex`), which Novogent does not support.
 */
export const configIssuesSchema = z.object({
  inCodex: z.array(botIdSchema),
  issues: z.array(settingProblemSchema.extend({ botId: botIdSchema })),
});
export type ConfigIssues = z.infer<typeof configIssuesSchema>;

export const fixProblemInputSchema = z.object({
  botId: botIdSchema,
  id: settingProblemSchema.shape.id,
});
export const fixProblemResultSchema = z.object({
  /** The change log's entry, which `company.undo` takes back; null when nothing was changed. */
  entry: z.string().nullable(),
  /** The problems that are left. */
  left: configIssuesSchema,
});

export const auditSeveritySchema = z.enum(["critical", "high", "moderate", "low", "unknown"]);
export type AuditSeverity = z.infer<typeof auditSeveritySchema>;

/** Hermes's audit of the packages it runs on; `at` is when the run started. */
export const securityAuditSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("never") }),
  z.strictObject({ state: z.literal("running"), at: z.number().nullable() }),
  z.strictObject({
    state: z.literal("done"),
    at: z.number().nullable(),
    components: z.number().int().nonnegative(),
    findings: z.array(
      z.strictObject({
        severity: auditSeveritySchema,
        package: z.string(),
        version: z.string(),
        id: z.string(),
        source: z.string(),
        summary: z.string().nullable(),
        fixedIn: z.array(z.string()),
      }),
    ),
  }),
  z.strictObject({
    state: z.literal("failed"),
    at: z.number().nullable(),
    output: z.array(z.string()),
  }),
]);
export type SecurityAudit = z.infer<typeof securityAuditSchema>;

/** When the server's computer is kept from falling asleep: never, while a Bot works, or always. */
export const keepAwakeModeSchema = z.enum(["off", "working", "always"]);

/**
 * The owner's choice, whether it applies on this computer (not in a container, where the computer
 * is not this server's to keep awake), and whether the server holds the computer awake now.
 */
export const keepAwakeSchema = z.object({
  mode: keepAwakeModeSchema,
  applies: z.boolean(),
  holding: z.boolean(),
});
export type KeepAwake = z.infer<typeof keepAwakeSchema>;
