import { z } from "zod";

import { conversationSchema } from "./conversation.ts";
import { audienceRevisionSchema } from "./shared.ts";

/** How many messages one person may have waiting for their time. */
export const LATER_MAX = 50;
/** What the files of one person's waiting messages may take together. */
export const LATER_FILES_BYTES = 100 * 1024 * 1024;
export const LATER_FILE_BYTES = 25 * 1024 * 1024;
export const LATER_FILES = 10;

const idSchema = z.string().min(1).max(64);
/** Epoch ms; the client picks it on the reader's clock, at most a month on. */
const sendAtSchema = z.number().int().positive();

export const laterFileSchema = z.object({
  id: idSchema,
  name: z.string(),
  type: z.string(),
  size: z.number(),
});
export type LaterFile = z.infer<typeof laterFileSchema>;

export const laterProblemSchema = z.enum([
  "gone",
  "readers",
  "paused",
  "budget",
  "unreachable",
  "missed",
  "refused",
  "unknown",
  "old",
]);
export type LaterProblem = z.infer<typeof laterProblemSchema>;

/** A message its writer set for later; nobody else is given it. */
export const laterMessageSchema = z.object({
  id: idSchema,
  chat: conversationSchema,
  text: z.string(),
  files: z.array(laterFileSchema),
  sendAt: sendAtSchema,
  /**
   * `late`: it went after its time, shown until its writer closes it. `unsent`: see `problem`.
   * `held`: it goes by itself once its stopped Bot may work.
   */
  state: z.enum(["waiting", "sending", "late", "unsent", "held"]),
  problem: laterProblemSchema.nullable(),
});
export type LaterMessage = z.infer<typeof laterMessageSchema>;

export const attachLaterSchema = z.object({ file: z.file().max(LATER_FILE_BYTES) });

const text = z.string().trim().max(100_000);

export const setLaterSchema = z.object({
  chat: conversationSchema,
  /** As the chat's own send takes it: in a group the mentions are handles. */
  text,
  /** What `attach` answered, in the message's order. */
  files: z.array(idSchema).max(LATER_FILES).default([]),
  /** The `revision` of the readers its writer saw, in a chat several people read. */
  audience: audienceRevisionSchema.optional(),
  /** Left out for a message to a stopped Bot, which goes once the Bot may work again. */
  sendAt: sendAtSchema.optional(),
});

/** `audience`, when given, is the readers its writer sees now. */
export const changeLaterSchema = z.object({
  id: idSchema,
  text: text.optional(),
  sendAt: sendAtSchema.optional(),
  audience: audienceRevisionSchema.optional(),
});

export const sendLaterNowSchema = z.object({
  id: idSchema,
  audience: audienceRevisionSchema.optional(),
});

export const laterIdSchema = z.object({ id: idSchema });
