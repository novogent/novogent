import { z } from "zod";

import { cardStatusSchema } from "./board.ts";
import { botIdSchema } from "./bots.ts";
import { cardIdSchema } from "./hub.ts";
import { routineIdSchema } from "./routines.ts";

// Choices a Bot puts under its comment on a card, each of which carries itself out (ADR-024).

/** The most choices one comment has. */
export const CHOICES_MAX = 3;

const routine = { botId: botIdSchema, routineId: routineIdSchema };

/** The closed list of what a press does; all of it a person can also do by hand. */
export const cardChoiceSchema = z.discriminatedUnion("do", [
  /** Marks the card done. */
  z.object({ do: z.literal("done") }),
  /** Puts it up next, so its Bot takes it. */
  z.object({ do: z.literal("start") }),
  /** Puts the card and its open parts away. */
  z.object({ do: z.literal("cancel") }),
  z.object({ do: z.literal("give"), botId: botIdSchema }),
  /** Puts it off until then (ms). */
  z.object({ do: z.literal("later"), until: z.number().int().positive() }),
  z.object({ do: z.literal("pauseRoutine"), ...routine }),
  z.object({ do: z.literal("resumeRoutine"), ...routine }),
]);
export type CardChoice = z.infer<typeof cardChoiceSchema>;

/**
 * `done`: the card or routine is that way already; `changed`: it moved on since the comment, so the
 * press does nothing; `busy`: its Bot still works on it, which `give` waits for; `denied`: the
 * reader may not give that Bot work.
 */
export const choiceStateSchema = z.enum(["open", "done", "changed", "busy", "denied"]);
export type ChoiceState = z.infer<typeof choiceStateSchema>;

const choiceIdSchema = z.string().regex(/^choice-[0-9a-f]{12}$/, "The id of a comment's choices");

export const choiceSetSchema = z.object({
  id: choiceIdSchema,
  botId: botIdSchema,
  /** The comment they stand under is the Bot's of this moment (ms). */
  commentAt: z.number(),
  options: z.array(
    z.object({
      choice: cardChoiceSchema,
      state: choiceStateSchema,
      /** The routine's name, for a choice about one. */
      routine: z.string().nullable(),
      /** For `cancel`, how many open parts go with the card. */
      parts: z.number().int().nonnegative(),
    }),
  ),
  /** The one a person pressed, by its place in the list. */
  pressed: z
    .object({ index: z.number().int(), by: z.string().nullable(), at: z.number() })
    .nullable(),
});
export type ChoiceSet = z.infer<typeof choiceSetSchema>;

export const offerChoicesInputSchema = z.object({
  id: cardIdSchema,
  text: z.string().trim().min(1).max(4000),
  choices: z.array(cardChoiceSchema).min(1).max(CHOICES_MAX),
});

export const pressChoiceInputSchema = z.object({
  id: choiceIdSchema,
  index: z
    .number()
    .int()
    .min(0)
    .max(CHOICES_MAX - 1),
});
export const undoChoiceInputSchema = z.object({ id: choiceIdSchema });

/** The card before a press, for the way back. */
export const choiceUndoSchema = z.array(
  z.object({
    id: cardIdSchema,
    mark: z.string(),
    was: z.object({
      status: cardStatusSchema,
      botId: botIdSchema.nullable(),
      until: z.number().nullable(),
    }),
  }),
);
