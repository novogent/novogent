import { z } from "zod";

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

export const saveDraftSchema = z.object({
  chat: draftChatSchema,
  /** Both empty once the message was sent or the box was cleared. */
  text: draftSchema.shape.text,
  quotes: draftSchema.shape.quotes,
});
