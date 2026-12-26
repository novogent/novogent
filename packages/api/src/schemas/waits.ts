import { z } from "zod";

import { cardStatusSchema } from "./board.ts";
import { cardIdSchema } from "./hub.ts";

/** How many things one Bot may wait for at the same time, over all its chats. */
export const WAITS_MAX = 10;
/** How long a wait lasts when nobody says. */
export const WAIT_DEFAULT_MS = 24 * 3_600_000;
export const WAIT_MAX_MS = 7 * 86_400_000;
/** How far on a Bot may come back to a chat. Only its clock is asked, so it may be further away. */
export const RETURN_MAX_MS = 31 * 86_400_000;
/** How many returns one chat holds at a time. */
export const RETURNS_MAX = 3;
/** How often a Bot comes back on its own account before a person has to write again. */
export const RETURNS_IN_A_ROW = 10;

export const waitMaxMs = (kind: Wait["kind"]) => (kind === "time" ? RETURN_MAX_MS : WAIT_MAX_MS);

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
  /** The time `until` itself: you come back to this chat then, with its history. */
  z.object({
    kind: z.literal("time"),
    /** Come back only if nobody writes in this chat before. An answer by email does not count. */
    unlessWritten: z.boolean().default(false),
  }),
]);
export type WaitGiven = z.infer<typeof waitConditionSchema>;

/** ISO 8601 with its offset, at most seven days on, for a `time` 31. */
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
  /** `teammate`: the late answer of a Bot this one asked, which the server waits for by itself. */
  kind: z.enum(["page", "card", "answer", "time", "teammate"]),
  label: z.string(),
  /** Epoch ms. */
  until: z.number(),
  /**
   * `due`: it is over and the chat goes on in a moment. `failed`: the chat could not go on.
   * `missed`: the Bot could not come back within an hour of its time. `written`: it did not have to,
   * because somebody wrote first.
   */
  state: z.enum(["waiting", "due", "failed", "missed", "written"]),
  /** A `time` that ends when somebody writes in the chat first. */
  unlessWritten: z.boolean(),
  /** Whether the caller may change or end it: whoever asked for it, or manages the Bot. */
  mine: z.boolean(),
});
export type Wait = z.infer<typeof waitSchema>;

/** One with the chat it is in; `topic` is null for the Bot Chat. */
export const placedWaitSchema = waitSchema.extend({
  botId: z.string(),
  topic: z.string().nullable(),
});
export type PlacedWait = z.infer<typeof placedWaitSchema>;

/** One that is over, with why and, when a person canceled it, who. */
export const endedWaitSchema = z.object({
  id: waitIdSchema,
  label: z.string(),
  end: z.enum(["met", "deadline", "canceled", "gone", "failed", "written", "missed"]),
  at: z.number(),
  by: z.string().nullable(),
});
export type EndedWait = z.infer<typeof endedWaitSchema>;

export const waitRefSchema = z.object({ id: waitIdSchema });
export const changeWaitSchema = z.object({ until: untilSchema });
/** `canceled` false takes a cancel back. */
export const cancelWaitSchema = z.object({ canceled: z.boolean().default(true) });
