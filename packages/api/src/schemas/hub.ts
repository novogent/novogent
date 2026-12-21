import { CARD_ID } from "./card-id.ts";
import { botIdSchema } from "./bots";
import { z } from "zod";

/** Hermes's card ids are short words; anything else never reaches a route. */
export const cardIdSchema = z.string().regex(CARD_ID);

/**
 * A Kanban card a Bot blocked on a person: it needs an answer, something no agent can do, the end of
 * a passing problem, or, with no kind, a look.
 */
export const blockedCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  /** The company Bot assigned to this card, or null when unassigned. */
  botId: botIdSchema.nullable(),
  kind: z.enum(["needs_input", "capability", "transient", "other"]),
  /** What the Bot needs, in its words. */
  reason: z.string().nullable(),
  /** When it was blocked (ms). */
  since: z.number().nullable(),
});
export type BlockedCard = z.infer<typeof blockedCardSchema>;

/** A card a Bot works on right now. */
export const workingCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  botId: botIdSchema.nullable(),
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

/** A person's answer to a blocked card. */
export const answerCardInputSchema = z.object({
  id: cardIdSchema,
  text: z.string().trim().min(1).max(2000),
});
