import { z } from "zod";

import { fileMarkSchema } from "./file-marks.ts";

/** A longer unsent message stays on the device it is written on. */
export const DRAFT_MAX_CHARS = 20_000;

/** The message box a draft stands in, by the client's key: a Bot, a Bot's topic or a group. */
export const draftChatSchema = z
  .string()
  .max(400)
  .regex(/^[\w~:.-]+(?:\/[\w~:.-]+)?$/);

/** Words quoted from a reply, which a message carries above its own. */
export const QUOTE_CHARS = 500;
export const QUOTE_NOTE_CHARS = 4000;
export const MAX_QUOTES = 20;

/** A topic, a task or a file a message names: `id` is the session, the card or the folder path. */
export const namedThingSchema = z.object({
  kind: z.enum(["topic", "card", "file"]),
  id: z.string().min(1).max(1024),
  botId: z.string().min(1).max(64),
});
export type NamedThing = z.infer<typeof namedThingSchema>;

export const draftQuoteSchema = z.object({
  id: z.string().min(1).max(64),
  /** The words, cut to their start when long. */
  text: z
    .string()
    .min(1)
    .max(QUOTE_CHARS + 1),
  /** The person's comment on them, empty for none. */
  note: z.string().max(QUOTE_NOTE_CHARS),
  /** The part of the thread the words were picked in, and which of its same words they are. */
  from: z.object({ id: z.string().max(400), nth: z.number().int().nonnegative() }).nullable(),
  /** Set for a comment on a file: `text` is then the marked words, or the file's name without any. */
  mark: fileMarkSchema.optional(),
  /** Set for something named with "@": `text` is then its name. */
  thing: namedThingSchema.optional(),
});
export type DraftQuote = z.infer<typeof draftQuoteSchema>;

export const draftSchema = z.object({
  text: z.string().max(DRAFT_MAX_CHARS),
  quotes: z.array(draftQuoteSchema).max(MAX_QUOTES),
  /** The version of the text, as the server numbered it. */
  version: z.number().int(),
});
export type Draft = z.infer<typeof draftSchema>;

/** A draft as a device keeps it, which may be longer than the account takes. */
export const keptDraftSchema = z.object({ text: z.string(), quotes: draftSchema.shape.quotes });

/** A file given with an answer: its name, and its path in the working folder. */
const answerFileSchema = z.object({ name: z.string(), path: z.string() });
export type AnswerFile = z.infer<typeof answerFileSchema>;

/** An answer begun to a Bot's question or a blocked task, as a device keeps it until it is sent. */
const keptAnswerSchema = z.object({
  /** The very question it answers. */
  key: z.string().min(1),
  title: z.string(),
  botId: z.string().nullable(),
  /** The topic it was asked in; null for the Bot Chat, and for a task. */
  topic: z.string().nullable(),
  /** What stands in the form, by field. */
  words: z.record(z.string(), z.string()),
  files: z.record(z.string(), z.array(answerFileSchema)),
  /** The answer in the words it would be sent in. */
  text: z.string(),
  at: z.number(),
});
export type KeptAnswer = z.infer<typeof keptAnswerSchema>;
export const keptAnswersSchema = z.array(keptAnswerSchema);

export const saveDraftSchema = z.object({
  chat: draftChatSchema,
  /** Both empty once the message was sent or the box was cleared. */
  text: draftSchema.shape.text,
  quotes: draftSchema.shape.quotes,
});
