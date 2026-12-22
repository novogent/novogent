import { z } from "zod";

import { botIdSchema } from "./bots";
import { cardIdSchema, stuckSchema } from "./hub";

/** The board's columns, in Hermes's workflow order. */
export const BOARD_COLUMNS = [
  "triage",
  "todo",
  "scheduled",
  "ready",
  "running",
  "blocked",
  "review",
  "done",
] as const;
export const boardColumnSchema = z.enum(BOARD_COLUMNS);
export type BoardColumn = z.infer<typeof boardColumnSchema>;

/** Where a card stands: one of the columns, or archived, which no column shows. */
export const cardStatusSchema = z.enum([...BOARD_COLUMNS, "archived"]);
export type CardStatus = z.infer<typeof cardStatusSchema>;

/** A card as the board lists it. */
export const boardCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  status: cardStatusSchema,
  /** The company Bot assigned to this card, or null when unassigned. */
  botId: botIdSchema.nullable(),
  transferTo: botIdSchema.optional(),
  /**
   * The Bot it was taken off, while no Bot holds it; null when that Bot is gone. Absent for a card
   * no Bot ever held, which everyone sees.
   */
  leftBy: botIdSchema.nullable().optional(),
  /** The Bot keeps working on it, turn after turn, until a judge finds it done. */
  goalMode: z.boolean(),
  commentCount: z.number().int(),
  /** Cards it was split into, done out of all; null when it has none. */
  progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable(),
  /** The newest summary its Bot handed off; a preview on the board, whole on the card. */
  summary: z.string().nullable(),
  /** When it was made, when its current attempt started and when it was finished (ms). */
  createdAt: z.number().nullable(),
  startedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
});
export type BoardCard = z.infer<typeof boardCardSchema>;

export const boardSchema = z.object({
  offline: z.array(z.uuid()),
  columns: z.array(z.object({ status: boardColumnSchema, cards: z.array(boardCardSchema) })),
});
export type Board = z.infer<typeof boardSchema>;

/** What happened to a card, in the words the card page uses; Hermes's bookkeeping kinds are left out. */
export const CARD_EVENT_KINDS = [
  "created",
  "assigned",
  "ready",
  "started",
  "moved",
  "blocked",
  "unblocked",
  "scheduled",
  "review",
  "completed",
  "commented",
  "edited",
  "archived",
  "reclaimed",
  "failed",
  "gaveUp",
  "held",
  "waits",
] as const;

/** Why no Bot starts a card that is up next, for a `held` event's detail. */
export const CARD_HOLDS = [
  "account",
  "limit",
  "machine",
  "justDone",
  "openChange",
  "noBot",
] as const;
export type CardHold = (typeof CARD_HOLDS)[number];
export const cardEventSchema = z.object({
  id: z.number().int(),
  kind: z.enum(CARD_EVENT_KINDS),
  /** When it happened (ms). */
  at: z.number(),
  /** The Bot a card went to, the status a move went to, a block's reason, a failure or a `CardHold`. */
  detail: z.string().nullable(),
});
export type CardEvent = z.infer<typeof cardEventSchema>;

/** A card with what to do, what came of it, its comments, its history and its links. */
export const cardViewSchema = boardCardSchema.extend({
  historyIncomplete: z.literal(true).optional(),
  /** What the card needs from a person before it goes on; null while it needs nothing. */
  waiting: z.object({ stuck: stuckSchema, reason: z.string().nullable() }).nullable(),
  body: z.string(),
  /** What its Bot reported when it finished. */
  result: z.string().nullable(),
  comments: z.array(
    z.object({ id: z.number().int(), author: z.string(), text: z.string(), at: z.number() }),
  ),
  history: z.array(cardEventSchema),
  links: z.array(
    z.object({
      id: cardIdSchema,
      title: z.string(),
      status: z.string(),
      /** `waitsOn`: this card waits for it; `splitInto`: it is one of this card's parts. */
      relation: z.enum(["waitsOn", "splitInto"]),
    }),
  ),
});
export type CardView = z.infer<typeof cardViewSchema>;

export const createCardInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(10_000).default(""),
  /** The Bot to do it; null leaves it on nobody until someone gives it to a Bot. */
  botId: botIdSchema.nullable(),
  goalMode: z.boolean().default(false),
});

/** The moves a person makes; `running` is only Hermes's dispatcher's to set. */
export const CARD_MOVES = [
  "triage",
  "todo",
  "ready",
  "scheduled",
  "blocked",
  "done",
  "archived",
] as const;
export const moveCardInputSchema = z.object({
  id: cardIdSchema,
  to: z.enum(CARD_MOVES),
  /** What the card waits for, when it is blocked or parked for later. */
  reason: z.string().trim().max(2000).optional(),
});

export const assignCardInputSchema = z.object({
  id: cardIdSchema,
  botId: botIdSchema.nullable(),
});

export const commentCardInputSchema = z.object({
  id: cardIdSchema,
  text: z.string().trim().min(1).max(4000),
});

export const editCardInputSchema = z
  .object({
    id: cardIdSchema,
    title: z.string().trim().min(1).max(200).optional(),
    body: z.string().trim().max(10_000).optional(),
  })
  .refine((input) => input.title !== undefined || input.body !== undefined);
