import { z } from "zod";

/** How many messages one person may keep to use again, and how long each may be. */
export const SAVED_MAX = 200;
export const SAVED_TEXT_MAX = 10_000;
export const SAVED_NAME_MAX = 80;

const idSchema = z.string().min(1).max(64);
const nameSchema = z.string().trim().min(1).max(SAVED_NAME_MAX);
const textSchema = z
  .string()
  .max(SAVED_TEXT_MAX)
  .refine((text) => text.trim().length > 0, "Write the message.");
const botIdSchema = z.string().min(1).max(64);

/** A message to use again: a person's own, or one an owner offers to everyone. */
export const savedMessageSchema = z.object({
  id: idSchema,
  name: nameSchema,
  text: textSchema,
  /** The Bot whose chats offer it; null offers it in every chat. */
  botId: botIdSchema.nullable(),
  /** Everyone at the company is offered it. */
  shared: z.boolean(),
  /** Its place in its person's list, the lowest first. */
  position: z.number().int(),
  /** Who offers it, when it is somebody else's; null for the reader's own. */
  by: z.string().nullable(),
});
export type SavedMessage = z.infer<typeof savedMessageSchema>;

/** A new one stands first; `position` puts back one that was deleted. */
export const saveMessageSchema = z.object({
  name: nameSchema,
  text: textSchema,
  botId: botIdSchema.nullable(),
  shared: z.boolean().default(false),
  position: z.number().int().optional(),
});
export type NewSavedMessage = z.input<typeof saveMessageSchema>;

export const changeSavedSchema = z.object({
  id: idSchema,
  name: nameSchema.optional(),
  text: textSchema.optional(),
  botId: botIdSchema.nullable().optional(),
  shared: z.boolean().optional(),
});
export type SavedChange = z.infer<typeof changeSavedSchema>;

/** The person's own, in the order they want; one that is not named keeps its place after these. */
export const orderSavedSchema = z.object({ ids: z.array(idSchema).max(SAVED_MAX) });

export const removeSavedSchema = z.object({ id: idSchema });
