import { z } from "zod";

import { cardIdSchema } from "./hub.ts";

/**
 * How a question between two Bots stands: answered, still waited for, answered only in the
 * teammate's own chat, without an answer, or a message that asked for none.
 */
export const talkStateSchema = z.enum(["answered", "waiting", "elsewhere", "failed", "told"]);
export type TalkState = z.infer<typeof talkStateSchema>;

/** One question a Bot put to a teammate, read from the asking Bot's session in Hermes. */
export const botTalkSchema = z.object({
  id: z.string(),
  botId: z.string(),
  /** Who was asked; a name alone when no Bot of the company answers to it any more. */
  to: z.array(z.object({ botId: z.string().nullable(), name: z.string() })),
  message: z.string(),
  state: talkStateSchema,
  /** The answer, or why none came. */
  reply: z.string().nullable(),
  /** Epoch milliseconds. */
  at: z.number(),
  /** The card it was asked for. */
  card: z.object({ id: z.string(), title: z.string() }).nullable(),
});
export type BotTalk = z.infer<typeof botTalkSchema>;

export const betweenBotsInputSchema = z.object({
  /** The questions of one card; those of the last days in the whole company when left out. */
  cardId: cardIdSchema.optional(),
  /** The `next` of the page already shown, for the questions before it. */
  cursor: z.string().max(100).optional(),
});

/** Questions between Bots, newest first. */
export const betweenBotsSchema = z.object({
  talks: z.array(botTalkSchema),
  /** The Bots whose sessions could not be read now. */
  unread: z.array(z.string()),
  next: z.string().nullable(),
});
export type BetweenBots = z.infer<typeof betweenBotsSchema>;
