import { z } from "zod";

import { botIdSchema } from "./bots.ts";

/** The morning brief, something a person should come back to, or a date coming up. */
export const cardKindSchema = z.enum(["brief", "follow_up", "deadline"]);
export type CardKind = z.infer<typeof cardKindSchema>;

export const cardRatingSchema = z.enum(["helpful", "not_helpful"]);
export type CardRating = z.infer<typeof cardRatingSchema>;

export const cardIdSchema = z.string().regex(/^[\w-]{1,64}$/);

/** A card a Bot raised for the company's people; times are epoch ms. */
export const botCardSchema = z.object({
  id: cardIdSchema,
  botId: botIdSchema,
  kind: cardKindSchema,
  title: z.string(),
  /** Markdown, as the Bot wrote it. */
  body: z.string(),
  dueAt: z.number().nullable(),
  /** When it shows: when it was raised, or the time it was postponed to. */
  showAt: z.number(),
  rating: cardRatingSchema.nullable(),
  /** How many times a person postponed it. */
  postponed: z.number().int().nonnegative(),
  /** The Kanban task the card is about, when the Bot named one. */
  taskId: z.string().nullable(),
  createdAt: z.number(),
});
export type BotCard = z.infer<typeof botCardSchema>;

/** The cards showing now, the brief first and then the newest; how many wait for a later time. */
export const cardListSchema = z.object({
  cards: z.array(botCardSchema),
  later: z.number().int().nonnegative(),
});
export type CardList = z.infer<typeof cardListSchema>;

export const rateCardInputSchema = z.object({
  id: cardIdSchema,
  /** Null takes the rating back. */
  rating: cardRatingSchema.nullable(),
});

/** At most a month on, so a postponed card comes back while it still matters. */
export const CARD_POSTPONE_MAX_MS = 31 * 86_400_000;

export const postponeCardInputSchema = z.object({
  id: cardIdSchema,
  /** When the card shows again, epoch ms; the client picks it in the person's own time zone. */
  until: z.number().int().positive(),
});

export const cardRefInputSchema = z.object({ id: cardIdSchema });
