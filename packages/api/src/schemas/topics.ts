import { z } from "zod";

import { drawnIconSchema } from "./icons.ts";
import { audienceSchema } from "./shared.ts";
import { TOPIC_ID_PATTERN, TOPIC_TITLE_MAX } from "./topic-id.ts";

/** A topic: one of a Bot's conversations besides its Bot Chat, named by the id Hermes stores it under. */
export const topicIdSchema = z.string().regex(TOPIC_ID_PATTERN);

export const topicTitleSchema = z.string().trim().min(1).max(TOPIC_TITLE_MAX);

export const topicSchema = z.object({
  id: topicIdSchema,
  /** Null until the person or Hermes names it; Hermes names one after its first exchange. */
  title: z.string().nullable(),
  /** The first message, shortened. */
  preview: z.string().nullable(),
  lastReply: z.string().nullable(),
  /** The newest reply failed; `lastReply` is then null. */
  failed: z.boolean(),
  /** When it last moved (ms). */
  at: z.number().nullable(),
  /** When it was opened (ms). */
  startedAt: z.number().nullable(),
  messages: z.number().int().nonnegative(),
  running: z.boolean(),
  pinned: z.boolean(),
  archived: z.boolean(),
  /** Set on an archived one that nobody archived: it had no message for 30 days. */
  quiet: z.literal(true).optional(),
  /** The icon whoever keeps it chose; absent while it has none. */
  icon: drawnIconSchema.optional(),
  /** Who reads it, when it was started with other people; absent for a person's own topic. */
  audience: audienceSchema.optional(),
});
export type Topic = z.infer<typeof topicSchema>;
