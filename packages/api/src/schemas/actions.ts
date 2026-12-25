import { z } from "zod";

import { botIdSchema } from "./bots.ts";

/** How many days a Bot's actions are kept; older ones are deleted as new ones arrive. */
export const BOT_ACTION_DAYS = 7;

/** How a Bot's action ended: done, failed, or refused before it ran. */
export const actionOutcomeSchema = z.enum(["ok", "error", "blocked"]);

/** The longest summary of an action's arguments the plugin sends and the server keeps. */
export const ACTION_SUMMARY_MAX = 200;

/** The longest reason of a refused call the plugin sends and the server keeps. */
export const ACTION_REASON_MAX = 300;

/** One tool call a Bot made, newest first in a list. */
export const botActionSchema = z.object({
  id: z.string(),
  /** Hermes's tool name, such as `send_message`; shown as words on the page. */
  tool: z.string(),
  outcome: actionOutcomeSchema,
  /** The arguments in short, with secrets hidden; null for a conversation the reader may not open. */
  summary: z.string().nullable(),
  durationMs: z.number().int().nonnegative(),
  at: z.date(),
});
export type BotAction = z.infer<typeof botActionSchema>;

export const actionsInputSchema = z.object({
  botId: botIdSchema,
  /** The `next` of the page already shown, for the actions before it. */
  cursor: z.string().max(100).optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export const actionsPageSchema = z.object({
  actions: z.array(botActionSchema),
  /** The cursor of the next, older page; null on the last one. */
  next: z.string().nullable(),
});

export const obstaclesInputSchema = z.object({
  /** One Bot; every Bot the caller manages when left out. */
  botId: botIdSchema.optional(),
  days: z.number().int().min(1).max(BOT_ACTION_DAYS).default(BOT_ACTION_DAYS),
});

/** What stopped Bots, the same obstacle once, the most frequent first. */
export const obstaclesSchema = z.object({
  obstacles: z.array(
    z.object({
      botId: z.string(),
      tool: z.string(),
      /** The Novogent action it asked for, when the tool was `run_novogent_action`. */
      action: z.string().nullable(),
      outcome: actionOutcomeSchema.exclude(["ok"]),
      /** The words the Bot read; null for a conversation the reader may not open. */
      reason: z.string().nullable(),
      times: z.number().int().positive(),
      last: z.date(),
    }),
  ),
  /** Different obstacles beyond the ones listed. */
  more: z.number().int().nonnegative(),
});
export type Obstacles = z.infer<typeof obstaclesSchema>;

/** A Bot that went on making the same call after Hermes refused to run it again. */
export const repeatSchema = z.object({
  botId: z.string(),
  /** With the Bot, what names the item. */
  turn: z.string(),
  tool: z.string(),
  /** The call's arguments in short, with secrets hidden. */
  summary: z.string(),
  /** How often the call was made, and how often it was refused. */
  tries: z.number().int().positive(),
  refusals: z.number().int().positive(),
  /** The routine or card it works on; null in a conversation. */
  work: z
    .object({
      kind: z.enum(["routine", "card"]),
      id: z.string().nullable(),
      name: z.string().nullable(),
    })
    .nullable(),
  /** The topic it happens in; null in the person's main chat with the Bot, and for a run. */
  topic: z.string().nullable(),
  /** When it last happened, epoch milliseconds. */
  at: z.number(),
});
export type Repeat = z.infer<typeof repeatSchema>;

export const repeatRefSchema = z.object({ botId: botIdSchema, turn: z.string().min(1).max(256) });

/**
 * Novogent actions (the procedures a Bot runs with `run_novogent_action`) that change something
 * the company keeps on a page of its own: the line a chat shows after the step, and that page's
 * path. A test keeps every name to a procedure that exists.
 */
export const ACTION_PAGES = {
  "goals.save": { event: "goal", path: "/company/goals" },
  "goals.mark": { event: "goal", path: "/company/goals" },
  "goals.saveProject": { event: "goal", path: "/company/goals" },
  "goals.archive": { event: "goal", path: "/company/goals" },
  "goals.archiveProject": { event: "goal", path: "/company/goals" },
  "board.create": { event: "task", path: "/board" },
  "routines.create": { event: "routine", path: "/routines" },
  "botAdmin.create": { event: "bot", path: "/bots" },
  "company.setPolicy": { event: "policy", path: "/company/policy" },
  "rules.save": { event: "rule", path: "/company/rules" },
  "rules.remove": { event: "rule", path: "/company/rules" },
  "budget.set": { event: "budget", path: "/company/budget" },
  "organization.set": { event: "organization", path: "/company/organization" },
  "organization.handOver": { event: "organization", path: "/company/organization" },
} as const;
export type ActionPageEvent = (typeof ACTION_PAGES)[keyof typeof ACTION_PAGES]["event"];
