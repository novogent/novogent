import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { topicIdSchema } from "./topics.ts";

/** How long a deleted Bot or topic can be restored before it is deleted for good. */
export const TRASH_DAYS = 30;

/** Why the last try to delete something for good failed; the server tries again by itself. */
export const trashFailureSchema = z.enum(["unreachable", "busy", "refused"]);

/** A deleted Bot, with everything of its own, or a deleted topic. */
export const trashItemSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["bot", "topic"]),
  botId: botIdSchema,
  /** The topic's session; null for a Bot. */
  topic: topicIdSchema.nullable(),
  /** The Bot's name or the topic's title; null for a topic that had none. */
  name: z.string().nullable(),
  /** For a topic, the Bot it was with; null when that Bot has no name to show. */
  botName: z.string().nullable(),
  /** The topic's Bot is deleted too, so the Bot is restored first. */
  needsBot: z.boolean(),
  /** Who deleted it; null when that account is gone. */
  deletedBy: z.string().nullable(),
  deletedAt: z.number(),
  /** From when on the server deletes it for good (ms). */
  goesAt: z.number(),
  /** Whether the caller may restore it and delete it for good. */
  mine: z.boolean(),
  failure: trashFailureSchema.nullable(),
});
export type TrashItem = z.infer<typeof trashItemSchema>;
