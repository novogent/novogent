import { z } from "zod";

/** A longer unsent message stays on the device it is written on. */
export const DRAFT_MAX_CHARS = 20_000;

/** The message box a draft stands in, by the client's key: a Bot, a Bot's topic or a group. */
export const draftChatSchema = z
  .string()
  .max(400)
  .regex(/^[\w~:.-]+(?:\/[\w~:.-]+)?$/);

export const draftSchema = z.object({
  text: z.string().max(DRAFT_MAX_CHARS),
  /** The version of the text, as the server numbered it. */
  version: z.number().int(),
});
export type Draft = z.infer<typeof draftSchema>;

export const saveDraftSchema = z.object({
  chat: draftChatSchema,
  /** Empty once the message was sent or the box was cleared. */
  text: draftSchema.shape.text,
});
