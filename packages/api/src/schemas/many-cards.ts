import { z } from "zod";

import { cardStatusSchema, CARD_MOVES } from "./board.ts";
import { botIdSchema } from "./bots.ts";
import { cardIdSchema } from "./hub.ts";

/** The most cards one change takes. */
export const MANY_CARDS = 100;

const cardIds = z
  .array(cardIdSchema)
  .min(1)
  .max(MANY_CARDS)
  .refine((ids) => new Set(ids).size === ids.length, "Name each card once.");

/** Where several cards can be moved at once; waiting on a person asks for words, one card at a time. */
export const MANY_MOVES = ["triage", "ready", "scheduled", "done", "archived"] as const;
export type ManyMove = (typeof MANY_MOVES)[number];

export const changeCardsInputSchema = z.object({
  ids: cardIds,
  change: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("move"), to: z.enum(MANY_MOVES) }),
    /** Null takes them off everyone. */
    z.object({ kind: z.literal("give"), botId: botIdSchema.nullable() }),
  ]),
});

/** A card that was changed: what it was before, and a mark that says whether it changed again. */
export const changedCardSchema = z.object({
  id: cardIdSchema,
  mark: z.string().max(200),
  was: z.object({
    status: cardStatusSchema,
    botId: botIdSchema.nullable(),
    until: z.number().nullable(),
  }),
});
export type ChangedCard = z.infer<typeof changedCardSchema>;

export const changedCardsSchema = z.object({
  cards: z.array(changedCardSchema),
  /** How many the caller may not change, or that do not take the change from where they stand. */
  skipped: z.number().int().nonnegative(),
});
export type ChangedCards = z.infer<typeof changedCardsSchema>;

/** The way back of each changed card; one whose mark no longer fits is left alone. */
export const undoCardsInputSchema = z.object({
  cards: z
    .array(
      z.object({
        id: cardIdSchema,
        mark: changedCardSchema.shape.mark,
        back: z.discriminatedUnion("kind", [
          z.object({
            kind: z.literal("move"),
            to: z.enum(CARD_MOVES),
            until: z.number().int().positive().optional(),
          }),
          z.object({ kind: z.literal("give"), botId: botIdSchema.nullable() }),
        ]),
      }),
    )
    .min(1)
    .max(MANY_CARDS),
});

export const undoneCardsSchema = z.object({
  undone: z.number().int().nonnegative(),
  /** How many changed again since, or could not go back. */
  left: z.number().int().nonnegative(),
});
