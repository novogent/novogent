import { z } from "zod";

import { cardStatusSchema } from "./board";
import { cardIdSchema } from "./hub";

/** How many things one Bot may wait for at the same time, over all its chats. */
export const WAITS_MAX = 10;
/** How long a wait lasts when nobody says. */
export const WAIT_DEFAULT_MS = 24 * 3_600_000;
export const WAIT_MAX_MS = 7 * 86_400_000;

const waitIdSchema = z.string().min(1).max(64);

/** The one thing a wait looks at. */
export const waitConditionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("page"),
    /** A page anybody can open without signing in. */
    url: z.url({ protocol: /^https?$/ }).max(2000),
    /** Words to find in the page's text; capitals and line breaks do not matter. */
    text: z.string().trim().min(1).max(200),
    /** Wait until the page no longer contains the words. */
    gone: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("card"),
    cardId: cardIdSchema,
    /** Any of these ends the wait. It looks once a minute, so name lasting ones such as `done`. */
    states: z.array(cardStatusSchema).min(1).max(9),
  }),
  z.object({
    kind: z.literal("answer"),
    /** A question, draft or other item that waits for a person's decision. */
    decisionId: z.string().min(1).max(64),
  }),
  /** The time `until` itself. */
  z.object({ kind: z.literal("time") }),
]);

/** ISO 8601 with its offset, at most seven days on. */
const untilSchema = z.iso.datetime({ offset: true });

/** What a Bot waits for in the chat the request came from. */
export const setWaitSchema = z.object({
  condition: waitConditionSchema,
  /**
   * What it waits for, in a few words of the person's language, as in "Bora's price list". The
   * chat shows it beside the deadline.
   */
  label: z.string().trim().min(1).max(120),
  /** What you do in this chat once it holds, complete: you read it as your only instruction then. */
  next: z.string().trim().min(1).max(4000),
  /** When it ends whatever happens; a day from now without it. For `time`, the time itself. */
  until: untilSchema.optional(),
});

export const waitSchema = z.object({
  id: waitIdSchema,
  kind: z.enum(["page", "card", "answer", "time"]),
  label: z.string(),
  /** Epoch ms. */
  until: z.number(),
  /** `due`: it is over and the chat goes on in a moment. `failed`: the chat could not go on. */
  state: z.enum(["waiting", "due", "failed"]),
  /** Whether the caller may change or end it: whoever asked for it, or manages the Bot. */
  mine: z.boolean(),
});
export type Wait = z.infer<typeof waitSchema>;

/** One that is over, with why and, when a person canceled it, who. */
export const endedWaitSchema = z.object({
  id: waitIdSchema,
  label: z.string(),
  end: z.enum(["met", "deadline", "canceled", "gone", "failed"]),
  at: z.number(),
  by: z.string().nullable(),
});
export type EndedWait = z.infer<typeof endedWaitSchema>;

export const waitRefSchema = z.object({ id: waitIdSchema });
export const changeWaitSchema = z.object({ until: untilSchema });
/** `canceled` false takes a cancel back. */
export const cancelWaitSchema = z.object({ canceled: z.boolean().default(true) });
