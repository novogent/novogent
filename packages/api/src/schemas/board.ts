import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { cardIdSchema, stuckSchema } from "./hub.ts";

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

/**
 * What a Bot is told to do with a card: write a plan and ask first, prepare everything and leave the
 * last step to the person, or finish it and report. It is an instruction, not a limit.
 */
export const CARD_HANDLINGS = ["plan", "prepare", "handle"] as const;
export const cardHandlingSchema = z.enum(CARD_HANDLINGS);
export type CardHandling = z.infer<typeof cardHandlingSchema>;

/** What Hermes keeps as one file of a card. */
export const CARD_MAX_FILE_BYTES = 25 * 1024 * 1024;
/** The cards one card may be made to wait for at once. */
export const CARD_MAX_WAITS = 20;

/** The most lines that say what done means for a card, and how long one may be. */
export const DONE_LINES_MAX = 5;
export const DONE_LINE_MAX = 300;
/** What done means for a card, one plain statement a line. */
export const doneWhenSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(DONE_LINE_MAX)
      .regex(/^[^\r\n]+$/, "Each point is one line."),
  )
  .max(DONE_LINES_MAX);
/** How many checks in a row may send a card back before a person has to look. */
export const CHECK_ROUNDS = 3;

/** A card as the board lists it. */
export const boardCardSchema = z.object({
  id: cardIdSchema,
  title: z.string(),
  status: cardStatusSchema,
  /** The company Bot assigned to this card, or null when unassigned. */
  botId: botIdSchema.nullable(),
  /** The Bot that did the work, while the card lies with the Bot that checks it. */
  maker: botIdSchema.optional(),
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
  /** The cards that wait for it, done out of all; null when none does. */
  progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable(),
  /** The newest summary its Bot handed off; a preview on the board, whole on the card. */
  summary: z.string().nullable(),
  /** When it was made, when its current attempt started and when it was finished (ms). */
  createdAt: z.number().nullable(),
  startedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
  /** When anybody last did something with a card up next that three weeks have passed by (ms). */
  untouchedSince: z.number().optional(),
  /** The work handed over in parts that this card is one of, and how many of them are over. */
  plan: z
    .object({
      id: z.string(),
      title: z.string(),
      number: z.number().int(),
      done: z.number().int(),
      total: z.number().int(),
    })
    .optional(),
  /** The attempt that runs got no further since then (ms), and the Bot that looks at it, if one does. */
  quiet: z.object({ since: z.number(), botId: botIdSchema.nullable() }).optional(),
});
export type BoardCard = z.infer<typeof boardCardSchema>;

/** Cards of the archive, newest first, and how many there are in all. */
export const archivedCardsSchema = z.object({
  cards: z.array(boardCardSchema),
  total: z.number().int().nonnegative(),
});
export type ArchivedCards = z.infer<typeof archivedCardsSchema>;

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
  /** The Bot that checked it sent it back; a block's reason names what is open. */
  "sentBack",
  /** A task it waits for was sent back, so it is done again. */
  "restarted",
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

/** One check of a card's work: each line of what done means, met or not, with what shows it. */
export const cardVerdictSchema = z.object({
  id: z.string(),
  botId: botIdSchema.nullable(),
  /** Which check in a row it was, from 1. */
  round: z.number().int(),
  passed: z.boolean(),
  lines: z.array(z.object({ text: z.string(), met: z.boolean(), proof: z.string() })),
  /** What is left to do or to know, in the checker's words. */
  left: z.string().nullable(),
  at: z.number(),
});
export type CardVerdict = z.infer<typeof cardVerdictSchema>;

/** What a card asks for: its words, what done means and what its Bot does before it asks. */
const cardWordsSchema = z.object({
  title: z.string(),
  body: z.string(),
  doneWhen: z.array(z.string()),
  handling: cardHandlingSchema,
});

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
  handling: cardHandlingSchema,
  /** What done means, one line each; empty when nobody said. */
  doneWhen: z.array(z.string()),
  /** The Bot that checks the work before the card is done, and what it found, oldest check first. */
  check: z
    .object({
      botId: botIdSchema,
      /** It can check this card now; false when it is gone, does the work itself or may not. */
      able: z.boolean(),
      /** The newest judgment that stands accepted the work; a later return by hand takes that away. */
      accepted: z.boolean(),
      verdicts: z.array(cardVerdictSchema),
    })
    .nullable(),
  /**
   * How many messages its attempts have sent so far, or started to send, as far as Novogent saw
   * them: a script's or the browser's are not among them.
   */
  sends: z.number().int().nonnegative(),
  /** What its Bot reported when it finished. */
  result: z.string().nullable(),
  files: z.array(cardFileSchema),
  comments: z.array(
    z.object({
      id: z.number().int(),
      author: z.string(),
      text: z.string(),
      at: z.number(),
      /** It reached a Bot that worked on the card, in its run or as it started; absent until then. */
      read: z.literal(true).optional(),
    }),
  ),
  /** Each time the task was changed after a Bot had it, oldest first, with both versions. */
  changes: z
    .array(
      z.object({
        id: z.string(),
        by: z.string(),
        /** The Bot that changed it; null for a person. */
        botId: botIdSchema.nullable(),
        before: cardWordsSchema,
        after: cardWordsSchema,
        at: z.number(),
      }),
    )
    .optional(),
  history: z.array(cardEventSchema),
  links: z.array(
    z.object({
      id: cardIdSchema,
      title: z.string(),
      status: z.string(),
      /**
       * `waitsOn`: this card waits for it; `splitInto`: it is one of this card's parts;
       * `waitedBy`: it waits for this card.
       */
      relation: z.enum(["waitsOn", "splitInto", "waitedBy"]),
    }),
  ),
});
export type CardView = z.infer<typeof cardViewSchema>;

const untilSchema = z.number().int().positive().max(8_640_000_000_000_000);

export const createCardInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(10_000).default(""),
  /** What its Bot does before it asks: `plan`, `prepare` or, left out, `handle` it to the end. */
  handling: cardHandlingSchema.optional(),
  /** What done means, in up to five plain lines. */
  doneWhen: doneWhenSchema.optional(),
  /**
   * The Bot that checks the work against `doneWhen` before the card is done: another one than does
   * it, on the same computer. Leave it out for ordinary work.
   */
  checkedBy: botIdSchema.nullable().optional(),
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
    handling: cardHandlingSchema.optional(),
    /** Replaces what done means; an empty list takes it off. */
    doneWhen: doneWhenSchema.optional(),
    /** The Bot that checks the work before the card is done; null for nobody. */
    checkedBy: botIdSchema.nullable().optional(),
  })
  .refine(
    ({ title, body, priority, handling, doneWhen, checkedBy }) =>
      (title ?? body ?? priority ?? handling ?? doneWhen) !== undefined || checkedBy !== undefined,
  );

/** What the task asks for from now on; what is left out stays as it is. */
export const changeTaskInputSchema = z
  .object({
    id: cardIdSchema,
    title: z.string().trim().min(1).max(200).optional(),
    body: z.string().trim().max(10_000).optional(),
    handling: cardHandlingSchema.optional(),
    doneWhen: doneWhenSchema.optional(),
    checkedBy: botIdSchema.nullable().optional(),
  })
  .refine(
    ({ title, body, handling, doneWhen, checkedBy }) =>
      (title ?? body ?? handling ?? doneWhen) !== undefined || checkedBy !== undefined,
  );

/** The later cards that start over when a finished one is sent back. */
export const restartsSchema = z.object({
  cards: z.array(z.object({ id: cardIdSchema, title: z.string(), status: cardStatusSchema })),
  /** How many more there are that the caller may not see. */
  hidden: z.number().int().nonnegative(),
  /** How many messages the card's attempts sent, or may have, as `cardViewSchema.sends`. */
  sends: z.number().int().nonnegative(),
});
export type Restarts = z.infer<typeof restartsSchema>;

/** How often a Bot's work was accepted the first time this month. */
export const firstTimeSchema = z.object({
  /** Judged work that never came back. */
  accepted: z.number().int().nonnegative(),
  /** All work a Bot checked or a person sent back. */
  measured: z.number().int().nonnegative(),
  /** Work finished this month that nobody judged. */
  unchecked: z.number().int().nonnegative(),
  /** What came back, newest first, as far as the caller may see it. */
  returned: z.array(z.object({ id: cardIdSchema, title: z.string(), status: cardStatusSchema })),
});
export type FirstTime = z.infer<typeof firstTimeSchema>;

export const sendBackInputSchema = z.object({
  id: cardIdSchema,
  /** What is wrong or missing. The Bot reads it as a comment before it goes on. */
  reason: z.string().trim().min(1).max(4000),
});

/** What the Bot that checks a card found, line by line in the card's order. */
export const reportCheckInputSchema = z.object({
  id: cardIdSchema,
  /** One entry for each line of what done means, in the same order. */
  lines: z
    .array(
      z.object({
        /** The line is met in full. A line that is partly met, or that nothing shows, is not met. */
        met: z.boolean(),
        /** The file, link or sentence that shows it, or what is missing. */
        proof: z.string().trim().min(1).max(1000),
      }),
    )
    .min(1)
    .max(DONE_LINES_MAX),
  /** What is still open or worth knowing once the card is done, in the language of the card. */
  left: z.string().trim().max(1000).optional(),
});
