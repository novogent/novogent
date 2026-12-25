import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { COMPANY_BOT_ID } from "./bot-id.ts";

/** The morning brief, something a person should come back to, or a date coming up. */
export const cardKindSchema = z.enum(["brief", "follow_up", "deadline"]);
export type CardKind = z.infer<typeof cardKindSchema>;

export const cardRatingSchema = z.enum(["helpful", "not_helpful"]);
export type CardRating = z.infer<typeof cardRatingSchema>;

/** Why a card was no use: the reader knew it, it is another's job, or it is too small. */
export const CARD_REASONS = ["known", "not_mine", "small"] as const;
export const cardReasonSchema = z.enum(CARD_REASONS);
export type CardReason = z.infer<typeof cardReasonSchema>;
export const CARD_NOTE_MAX = 200;

export const cardIdSchema = z.string().regex(/^[\w-]{1,64}$/);

const COMPANY_SOURCE = /^\/company\/(?:reports|decisions)\/[\w-]{1,64}$/;

/** A web address, or the page of a Bot, a report or a decision, by the path the guide lists. */
function opensAsSource(link: string): boolean {
  if (link.startsWith("/"))
    return COMPANY_SOURCE.test(link) || COMPANY_BOT_ID.test(link.replace(/^\/bots\//, ""));
  const url = URL.canParse(link) ? new URL(link) : null;
  return url?.protocol === "https:" && !url.username && !url.password;
}

/** Where a card comes from: a mail, a page, a report. */
export const cardSourceSchema = z.object({
  title: z.string().trim().min(1).max(120),
  link: z
    .string()
    .trim()
    .max(1000)
    .regex(/^[^\s<>]+$/)
    .refine(opensAsSource, {
      message: "an https address, or /bots/<id>, /company/reports/<id> or /company/decisions/<id>",
    }),
});
export type CardSource = z.infer<typeof cardSourceSchema>;

export const CARD_WHY_MAX = 400;
export const CARD_SOURCES_MAX = 5;
export const CARD_REPLIES_MAX = 3;
/** A reply is a few words on a button. */
export const cardReplySchema = z.string().trim().min(1).max(60);

/** A card a Bot raised for the company's people; times are epoch ms. */
export const botCardSchema = z.object({
  id: cardIdSchema,
  botId: botIdSchema,
  kind: cardKindSchema,
  title: z.string(),
  /** Markdown, as the Bot wrote it. */
  body: z.string(),
  /** Why the Bot raised it, in its words. */
  why: z.string().nullable(),
  /** Where it comes from; without those the reader may not open. */
  sources: z.array(cardSourceSchema),
  /** Answers the Bot offers; none for a reader who may not message it. */
  replies: z.array(cardReplySchema),
  dueAt: z.number().nullable(),
  /** When it shows: when it was raised, or for whoever postponed it the time it is back. */
  showAt: z.number(),
  rating: cardRatingSchema.nullable(),
  /** Why it was no use, and a person's own sentence on it, once somebody said. */
  reason: cardReasonSchema.nullable().optional(),
  note: z.string().nullable().optional(),
  /** From this card on its Bot raises fewer, because nobody answered its cards for two weeks. */
  quieter: z.literal(true).optional(),
  /** How many times people postponed it, each for themselves. */
  postponed: z.number().int().nonnegative(),
  /** The Kanban task the card is about, when the Bot named one. */
  taskId: z.string().nullable(),
  createdAt: z.number(),
  /** The reader postponed it and it is back. */
  returned: z.literal(true).optional(),
});
export type BotCard = z.infer<typeof botCardSchema>;

/** The cards showing now, the brief first and then the newest; how many wait for a later time. */
export const cardListSchema = z.object({
  cards: z.array(botCardSchema),
  later: z.number().int().nonnegative(),
  /** Those of `later` the reader postponed, the next one back first. */
  putOff: z.array(botCardSchema).optional(),
});
export type CardList = z.infer<typeof cardListSchema>;

export const rateCardInputSchema = z.object({
  id: cardIdSchema,
  /** Null takes the rating back. */
  rating: cardRatingSchema.nullable(),
  /** Only with `not_helpful`; a rating without them forgets the ones said before. */
  reason: cardReasonSchema.nullable().optional(),
  note: z.string().trim().max(CARD_NOTE_MAX).nullable().optional(),
});
export type RateCardInput = z.infer<typeof rateCardInputSchema>;

export const postponeCardInputSchema = z.object({
  id: cardIdSchema,
  /** When the card shows again, epoch ms; the client picks it in the person's own time zone. */
  until: z.number().int().positive(),
});

export const cardRefInputSchema = z.object({ id: cardIdSchema });
