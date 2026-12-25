import { z } from "zod";

import { attachmentSchema, deliverableSchema } from "./chat.ts";

/** The longest beginning of a message a list shows. */
export const ASKED_TEXT_MAX = 300;

/** One of a person's own messages in a chat, with the headings of the reply it got. */
export const askedMessageSchema = z.object({
  rowId: z.number().int().positive(),
  text: z.string().max(ASKED_TEXT_MAX),
  at: z.number().nullable(),
  /** Its writer's name, in a chat several people write in. */
  author: z.string().optional(),
  /** The first file sent with it, which names a message without words. */
  file: z.string().optional(),
  headings: z.array(z.object({ rowId: z.number().int().positive(), text: z.string().max(200) })),
});
export type AskedMessage = z.infer<typeof askedMessageSchema>;

const cursor = z.string().max(4096).nullable();

/** Newest first; `cursor` reads the messages before these, null at the chat's start. */
export const askedPageSchema = z.object({ messages: z.array(askedMessageSchema), cursor });
export type AskedPage = z.infer<typeof askedPageSchema>;

const place = { rowId: z.number().int().positive(), at: z.number().nullable() };

/** What a chat holds besides words, each with the message it stands in, newest first. */
export const chatFindsSchema = z.object({
  /** Files the Bot handed over. `file` is null for one that is no longer there. */
  made: z.array(z.object({ ...place, name: z.string(), file: deliverableSchema.nullable() })),
  /** Files people sent. */
  sent: z.array(z.object({ ...place, file: attachmentSchema })),
  /** Links either side wrote. */
  links: z.array(
    z.object({
      ...place,
      url: z.string(),
      title: z.string().optional(),
      by: z.enum(["person", "bot"]),
    }),
  ),
  /** Pages the Bot opened; one that failed to open is left out. */
  pages: z.array(z.object({ ...place, url: z.string(), title: z.string().optional() })),
  cursor,
});
export type ChatFinds = z.infer<typeof chatFindsSchema>;
