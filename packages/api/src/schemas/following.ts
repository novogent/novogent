import { z } from "zod";

import { boardCardSchema, cardEventSchema } from "./board.ts";
import { botIdSchema } from "./bots.ts";
import { cardIdSchema } from "./hub.ts";
import { routineIdSchema, routineRunSchema, routineSchema } from "./routines.ts";
import { endedWaitSchema, placedWaitSchema } from "./waits.ts";

/** How far back the looks are counted and what ended is still listed. */
export const FOLLOWING_DAYS = 7;

/** A card, routine or wait of a matter; any of them names the whole matter. */
export const matterKeySchema = z.string().regex(/^(?:card|routine|wait):[\w.~-]{1,200}$/);

export const matterRoutineSchema = routineSchema
  .pick({ id: true, name: true, review: true, status: true, running: true, nextRunAt: true })
  .extend({
    /** What wakes its Bot beside the time; null for one that works on every run. */
    looksAt: z.enum(["page", "changes", "app", "check"]).nullable(),
    failing: z.boolean(),
    /**
     * How often it ran and how often that woke the Bot, since `since` (ms): a week ago, or later
     * when Hermes no longer holds every run. Null when Hermes did not say.
     */
    looks: z
      .object({ looked: z.number().int(), woke: z.number().int(), since: z.number() })
      .nullable(),
  });
export type MatterRoutine = z.infer<typeof matterRoutineSchema>;

/**
 * One thing a Bot looks after between chats, put together from its open cards, the routines that
 * watch something and what it waits for in the reader's chats. Nothing of it is stored.
 */
export const matterSchema = z.object({
  key: matterKeySchema,
  /** The card's title, else the routine's name or what the wait is for. */
  title: z.string(),
  /** The newest thing its Bot said about it, and when (ms). */
  latest: z.object({ text: z.string(), at: z.number() }).nullable(),
  /** When anything about it last changed (ms). */
  at: z.number().nullable(),
  cards: z.array(boardCardSchema.pick({ id: true, title: true, status: true, until: true })),
  routines: z.array(matterRoutineSchema),
  waits: z.array(placedWaitSchema),
  /** Set once nothing of it is open. `gone`: the task it was about is no longer on the board. */
  over: z.enum(["done", "ended", "gone"]).nullable(),
  /** A routine still follows a task that is no longer on the board. */
  taskGone: z.boolean(),
});
export type Matter = z.infer<typeof matterSchema>;

export const followingSchema = z.object({
  matters: z.array(matterSchema),
  /** The Bot's Hermes did not answer, so its routines and tasks may be missing. */
  partial: z.boolean(),
});
export type Following = z.infer<typeof followingSchema>;

/** One dated line of a matter's history. */
export const matterEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("card"),
    at: z.number(),
    cardId: cardIdSchema,
    event: cardEventSchema,
  }),
  z.object({
    kind: z.literal("run"),
    at: z.number(),
    routineId: routineIdSchema,
    run: routineRunSchema,
  }),
  z.object({
    kind: z.literal("wait"),
    at: z.number(),
    id: z.string(),
    label: z.string(),
    /** Why it ended; null for the moment it began. */
    end: endedWaitSchema.shape.end.nullable(),
  }),
]);
export type MatterEntry = z.infer<typeof matterEntrySchema>;

export const matterRefSchema = z.object({ botId: botIdSchema, matter: matterKeySchema });
