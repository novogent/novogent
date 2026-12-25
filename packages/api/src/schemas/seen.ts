import { z } from "zod";

import { conversationSchema } from "./conversation.ts";

/** The mark of a conversation its person set back to unread by hand. */
export const MARKED_UNREAD = -1;

/**
 * How far a person read each conversation they opened, by its name: the time of its last message in
 * ms, a group's `seq`, or `MARKED_UNREAD`.
 */
export const seenMarksSchema = z.record(z.string(), z.number().int());
export type SeenMarks = z.infer<typeof seenMarksSchema>;

export const readMarksSchema = z.object({
  marks: z
    .array(z.object({ chat: conversationSchema, at: z.number().int().nonnegative() }))
    .min(1)
    .max(500),
  /** Conversations a device meets for the first time: one another device already read keeps its mark. */
  met: z.boolean().default(false),
});
export type ReadMark = z.infer<typeof readMarksSchema>["marks"][number];

export const markUnreadSchema = z.object({ chat: conversationSchema });
