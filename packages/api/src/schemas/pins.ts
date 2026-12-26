import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { topicIdSchema } from "./topics.ts";

/** A Bot's chat: one of its topics, or the Bot Chat when `topic` is absent or null. */
export const pinChatSchema = z.object({ botId: botIdSchema, topic: topicIdSchema.nullish() });

/** The longest copy of a message a pin keeps. */
export const PIN_TEXT_MAX = 4000;

/** A message pinned in a Bot's chat. */
export const chatPinSchema = z.object({
  rowId: z.number().int().nonnegative(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  /** When the message was written (ms). */
  at: z.number().nullable(),
  /** Who pinned it; null once that account is gone. */
  pinnedBy: z.string().nullable(),
  pinnedAt: z.number(),
});
export type ChatPin = z.infer<typeof chatPinSchema>;

export const pinInputSchema = pinChatSchema.extend({
  rowId: z.number().int().nonnegative(),
  role: z.enum(["user", "assistant"]),
  text: z
    .string()
    .trim()
    .min(1)
    .max(PIN_TEXT_MAX * 4),
  at: z.number().nullable(),
});
