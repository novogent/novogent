import { z } from "zod";

import { memoryKeySchema } from "./memory.ts";
import { cardAnswerInputSchema } from "./secret-requests.ts";

// A Bot asks a person whether others may know one sentence they said, with its `memory_share` tool
// (ADR-026). The chat shows a card where the call was made, and only the person's own yes puts the
// sentence in a shared memory. The question itself is the tool call Hermes keeps in the chat.

/** The longest sentence a card asks about: one a person reads at a glance. */
export const SHARED_SENTENCE_MAX = 300;

/**
 * Line ends, and characters a card shows nothing of or that turn its text around: a person would say
 * yes to words they cannot see. The joiners and selectors of emoji and some scripts stay.
 */
const UNSEEN =
  /(?!\u200c|\u200d|\ufe0e|\ufe0f)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?:\u200c|\u200d){2}/u;

/** What `memory_share` takes: the sentence, the memory, and the shared fact it contradicts. */
export const memoryShareArgs = z.object({
  fact: z
    .string()
    .trim()
    .min(1)
    .max(SHARED_SENTENCE_MAX)
    .refine((text) => !UNSEEN.test(text), {
      message: "one sentence, without a line break or a character nobody sees",
    }),
  memory: z.string().min(1).max(200),
  /** That fact's id; "" is what a model sends for none. */
  contradicts: z.string().max(100).optional(),
  until: z.union([z.iso.date(), z.literal("")]).optional(),
  guessed: z.boolean().default(false),
});
export type ShareArgs = z.infer<typeof memoryShareArgs>;

/** What a person's answer led to, as the card says it. */
export const shareOutcomeSchema = z.enum([
  /** Everybody the memory is for knows it. */
  "shared",
  /** It contradicts a shared fact, and somebody in charge chooses. */
  "waiting",
  /** The person said no. */
  "private",
  /** The person in charge kept the earlier fact. */
  "refused",
  /** It was shared and taken back since. */
  "removed",
]);
export type ShareOutcome = z.infer<typeof shareOutcomeSchema>;

/**
 * The question as its card shows it. `missing`: the chat does not hold the call (yet), or nothing of
 * it can be shared any more.
 */
export const shareAskSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing") }),
  z.object({
    state: z.literal("waiting"),
    revision: cardAnswerInputSchema.shape.revision,
    /** The exact sentence a yes shares. */
    text: z.string(),
    /** `company`, or `team:<lead's member key>`. */
    memory: memoryKeySchema,
    /** The last day it holds. */
    until: z.iso.date().nullable(),
    /** The shared fact it contradicts, in its present words. */
    replaces: z.string().nullable(),
    /** Whether this person's yes replaces that fact, rather than leaving it to who is in charge. */
    decides: z.boolean(),
  }),
  z.object({ state: z.literal("answered"), outcome: shareOutcomeSchema }),
]);
export type ShareAsk = z.infer<typeof shareAskSchema>;

export const answerShareInputSchema = cardAnswerInputSchema.extend({ share: z.boolean() });

/** One sentence somebody shared, for the memory's page and for whoever is in charge. */
export const sharedFactSchema = z.object({
  id: z.string(),
  memory: memoryKeySchema,
  /** The sentence as it stands in the memory now. */
  text: z.string(),
  until: z.iso.date().nullable(),
  /** Who said it. */
  author: z.string(),
  at: z.number(),
  /** The fact's id now, to change it by; null while the sentence waits for a choice. */
  fact: z.string().nullable(),
  /** The recorded write an undo takes back; null once the fact changed since, or while it waits. */
  change: z.string().nullable(),
  /** Somebody changed its words since the author shared it. */
  changed: z.boolean(),
  /**
   * While it waits: the shared fact it contradicts, which holds until somebody chooses; null also
   * once that fact was removed.
   */
  replaces: z.string().nullable(),
});
export type SharedFact = z.infer<typeof sharedFactSchema>;

/** Which of two contradicting facts holds from now on. */
export const shareChoiceSchema = z.enum(["new", "old", "both"]);
export type ShareChoice = z.infer<typeof shareChoiceSchema>;
