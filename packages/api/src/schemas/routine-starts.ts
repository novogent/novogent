import { z } from "zod";

import { botIdSchema } from "./bots.ts";

// What can start a routine besides a time and a webhook: something new at an app its Bot is
// connected to. Novogent reads the app every few minutes without a model.

/** The most words or senders one filter lists. */
export const START_WORDS_MAX = 10;
/** How often a ready start looks, in minutes, unless the routine's schedule says otherwise. */
export const START_LOOK_MINUTES = 10;

const word = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\0\n\r]+$/);
const words = z.array(word).max(START_WORDS_MAX).default([]);

const common = {
  /** One of these words has to be in it; empty takes everything. */
  about: words,
  /**
   * What it has to be, in plain words. A small model reads each new one for it before the Bot wakes;
   * without its answer the Bot decides.
   */
  condition: z.string().trim().min(1).max(500).optional(),
  /** The most runs it starts within an hour; later ones wait for room. */
  perHour: z.int().min(1).max(60).default(6),
};

export const startsWhenSchema = z.discriminatedUnion("kind", [
  /** New mail in the Gmail account the Bot is connected to. */
  z.object({
    kind: z.literal("mail"),
    /** Addresses, domains or names, one of which sent it; empty takes everybody. */
    from: words,
    ...common,
  }),
  /** An event put into Google Calendar (`new`), or one that begins within `minutes` (`soon`). */
  z.object({
    kind: z.literal("calendar"),
    moment: z.enum(["new", "soon"]),
    minutes: z.int().min(10).max(1440).default(60),
    ...common,
  }),
  /** A row added below the others in a Google Sheets table. */
  z.object({
    kind: z.literal("row"),
    /** The spreadsheet's address or id. */
    table: z.string().trim().min(10).max(500),
    /** The sheet's name; the first one without it. */
    sheet: word.optional(),
    ...common,
  }),
  /** A new item in the list a read-only tool of any other connected app answers with. */
  z.object({
    kind: z.literal("item"),
    /** The app as the Bot's connections name it: `notion`, or `mcp:<name>` for an MCP server. */
    app: z.string().regex(/^(?:mcp:)?[\w.-]{1,128}$/),
    /** The tool that lists the items, the newest among them. It has to be one that only reads. */
    tool: z.string().regex(/^[\w.-]{1,128}$/),
    args: z.record(z.string().max(100), z.unknown()).default({}),
    ...common,
  }),
]);
export type StartsWhen = z.infer<typeof startsWhenSchema>;
export type StartsWhenInput = z.input<typeof startsWhenSchema>;
export type StartKind = StartsWhen["kind"];

/** The app each start reads, as Hermes's catalog names it; `item` names its own. */
export const START_APPS = {
  mail: "gmail",
  calendar: "googlecalendar",
  row: "googlesheets",
} as const satisfies Record<Exclude<StartKind, "item">, string>;

/** Reads of the app that failed in a row. `signIn`: a person has to sign in to it again. */
export const startTroubleSchema = z.object({
  cause: z.enum(["signIn", "unreadable"]),
  times: z.number().int().min(1),
  at: z.number(),
});
export type StartTrouble = z.infer<typeof startTroubleSchema>;

/** The ready starts of a Bot, and whether it is connected to the app each one reads. */
export const readyStartsSchema = z.object({
  starts: z.array(
    z.object({
      kind: z.enum(["mail", "calendar", "row"]),
      app: z.string(),
      connected: z.boolean(),
    }),
  ),
});
export type ReadyStarts = z.infer<typeof readyStartsSchema>;

/** `signIn`: the account is there and needs a new sign-in. `unknown`: it could not be read. */
export const jobAccountSchema = z.enum(["ready", "signIn", "missing", "unknown"]);
export type JobAccount = z.infer<typeof jobAccountSchema>;

/** Which Bots the reader may give a ready job, and whether each has the accounts it needs. */
export const readyAccountsSchema = z.object({
  bots: z.array(
    z.object({ botId: botIdSchema, mail: jobAccountSchema, calendar: jobAccountSchema }),
  ),
  /** The reader is an owner, who connects an account; anyone else has to ask one. */
  connects: z.boolean(),
});
export type ReadyAccounts = z.infer<typeof readyAccountsSchema>;

/**
 * What the last seven days would have started, before the plain-words condition. `count` is null for
 * a start whose app does not say when a record was made; `trouble` says that the app was not read.
 */
export const startPreviewSchema = z.object({
  trouble: startTroubleSchema.shape.cause.nullable(),
  count: z.number().int().nullable(),
  /** The newest three, by title. */
  titles: z.array(z.string()),
  /** There may be more than counted. */
  more: z.boolean(),
});
export type StartPreview = z.infer<typeof startPreviewSchema>;
