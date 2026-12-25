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

/** How soon a card is started beside the others up next, first to last. */
export const CARD_PRIORITIES = ["high", "normal", "low"] as const;
export const cardPrioritySchema = z.enum(CARD_PRIORITIES);
export type CardPriority = z.infer<typeof cardPrioritySchema>;

/** What Hermes keeps as one file of a card. */
export const CARD_MAX_FILE_BYTES = 25 * 1024 * 1024;
/** The cards one card may be made to wait for at once. */
export const CARD_MAX_WAITS = 20;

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
  priority: cardPrioritySchema,
  /** When a card put off comes back by itself (ms); null for one that waits for a person to move it. */
  until: z.number().nullable(),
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
  /** For `scheduled`, when it comes back by itself (ms). */
  until: z.number().optional(),
});
export type CardEvent = z.infer<typeof cardEventSchema>;

/** A file kept with a card, put there by a person or a Bot; read with `board.file`. */
export const cardFileSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  size: z.number().int(),
  mime: z.string(),
  /** The company Bot that attached it; null for a person. */
  botId: botIdSchema.nullable(),
  /** Who attached it, as Hermes recorded them. */
  by: z.string().nullable(),
  /** When (ms). */
  at: z.number().nullable(),
});
export type CardFile = z.infer<typeof cardFileSchema>;

/** A card with what to do, what came of it, its files, its comments, its history and its links. */
export const cardViewSchema = boardCardSchema.extend({
  historyIncomplete: z.literal(true).optional(),
  /** What the card needs from a person before it goes on; null while it needs nothing. */
  waiting: z
    .object({
      stuck: stuckSchema,
      reason: z.string().nullable(),
      /** When it stopped (ms), which tells one question of the card from the next. */
      since: z.number().nullable(),
    })
    .nullable(),
  body: z.string(),
  /** What its Bot reported when it finished. */
  result: z.string().nullable(),
  files: z.array(cardFileSchema),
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

const untilSchema = z.number().int().positive().max(8_640_000_000_000_000);

export const createCardInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(10_000).default(""),
  /** The Bot to do it; null leaves it on nobody until someone gives it to a Bot. */
  botId: botIdSchema.nullable(),
  goalMode: z.boolean().default(false),
  priority: cardPrioritySchema.optional(),
  /** Put off: no Bot starts it before this moment (ms). */
  until: untilSchema.optional(),
  /** The cards that must be done before a Bot starts it; all on the board of the Bot it is given to. */
  waitsOn: z.array(cardIdSchema).max(CARD_MAX_WAITS).optional(),
  /** Its files are attached next: the card waits in `scheduled` until it is moved to `ready`. */
  filesFollow: z.boolean().optional(),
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
  /** With `scheduled`, when the card comes back by itself (ms); without it a person moves it on. */
  until: untilSchema.optional(),
});

/** One card waiting for another, both on the same computer's board. */
export const cardLinkInputSchema = z.object({ id: cardIdSchema, waitsOn: cardIdSchema });

export const cardFileInputSchema = z.object({
  id: cardIdSchema,
  fileId: cardFileSchema.shape.id,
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
    priority: cardPrioritySchema.optional(),
  })
  .refine(({ title, body, priority }) => (title ?? body ?? priority) !== undefined);
