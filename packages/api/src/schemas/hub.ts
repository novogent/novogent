import { CARD_ID } from "./card-id.ts";
import { botIdSchema } from "./bots.ts";
import { z } from "zod";

/** Hermes's card ids are short words; anything else never reaches a route. */
export const cardIdSchema = z.string().regex(CARD_ID);

/**
 * Why a card stands still until a person acts: its Bot asked, it was blocked again and again for the
 * same cause, or its attempts failed and no other starts.
 */
export const stuckSchema = z.enum(["asked", "loop", "failed"]);

/**
 * A Kanban card waiting on a person: its Bot needs an answer, something no agent can do, the end of
 * a passing problem, or, with no kind, a look; or the card is stuck in a loop or failed.
 */
export const blockedCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  /** The company Bot assigned to this card, or null when unassigned. */
  botId: botIdSchema.nullable(),
  /** As on the board's cards. */
  leftBy: botIdSchema.nullable().optional(),
  kind: z.enum(["needs_input", "capability", "transient", "other", "loop", "failed"]),
  /** What the Bot needs, in its words, or what the last attempt failed on. */
  reason: z.string().nullable(),
  /** When it was blocked (ms). */
  since: z.number().nullable(),
  /**
   * The open cards that cannot start before it is done, through every step; absent when none waits
   * or its links could not be read.
   */
  later: z
    .array(
      z.object({
        id: cardIdSchema,
        title: z.string(),
        botId: botIdSchema.nullable(),
        leftBy: botIdSchema.nullable().optional(),
      }),
    )
    .optional(),
  /** How many more wait that the caller may not see. */
  laterHidden: z.number().int().positive().optional(),
});
export type BlockedCard = z.infer<typeof blockedCardSchema>;

/** A card a Bot works on right now. */
export const workingCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  botId: botIdSchema.nullable(),
  leftBy: botIdSchema.nullable().optional(),
  /** When the work started (ms). */
  startedAt: z.number().nullable(),
});
export type WorkingCard = z.infer<typeof workingCardSchema>;

/** What the Hub reads from Hermes's board; `boardRead` is false when the board could not be read. */
export const hubBoardSchema = z.object({
  blocked: z.array(blockedCardSchema),
  working: z.array(workingCardSchema),
  boardRead: z.boolean(),
});
export type HubBoard = z.infer<typeof hubBoardSchema>;

/** As much as an answer in a chat takes: one may settle several questions. */
export const CARD_ANSWER_MAX = 10_000;

/** A person's answer to a card that waits on them; a failed card may go back without one. */
export const answerCardInputSchema = z.object({
  id: cardIdSchema,
  text: z.string().trim().max(CARD_ANSWER_MAX),
  /** When the card stopped for what is answered (ms): one that asks something newer takes no answer. */
  since: z.number().optional(),
});
