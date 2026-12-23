import { z } from "zod";
import { botIdSchema, busyInputSchema } from "../schemas/bots";
import { fileRefSchema } from "../schemas/file-ref";
import { topicIdSchema } from "../schemas/topics";
import { sentFromSchema } from "../schemas/devices";
import { lookoutNoteIdSchema } from "../schemas/lookout";
import { audienceRevisionSchema } from "../schemas/shared";

export const botInput = z.object({ botId: botIdSchema });
/** A chat of the Bot: its Bot Chat, or the topic `topic` names. */
export const chatInput = botInput.extend({ topic: topicIdSchema.nullish() });
/** What `bots.upload` answered, to go with a message: the addresses it signed for this chat. */
export const stagedRefs = {
  images: z
    .array(z.object({ path: fileRefSchema, mime: z.string().max(255) }))
    .max(10)
    .optional(),
  files: z.array(fileRefSchema).max(10).optional(),
};

/**
 * The same as Hermes names it: `images` by their place in its image cache, and `files` as their
 * `@file:` references, which it reads from the text.
 */
export const stagedFiles = {
  images: z
    .array(z.object({ path: z.string().min(1).max(4096), mime: z.string().max(255) }))
    .max(10)
    .optional(),
  files: z
    .array(
      z
        .string()
        .regex(/^@file:\S/)
        .max(4096),
    )
    .max(10)
    .optional(),
};

export const chatAuthor = z.strictObject({
  id: z.string().regex(/^person:[^/\s]{1,200}$/),
  name: z.string().max(200),
});

/**
 * Where a message goes. `audience` is the `revision` of the readers its writer saw in a topic
 * several people read; with other readers now nothing is sent (`AUDIENCE_CHANGED`).
 */
export const outgoingInput = chatInput.extend({ audience: audienceRevisionSchema.optional() });

export const sendInput = outgoingInput.extend({
  text: z.string().trim().max(100_000),
  ...stagedRefs,
  /** Said on a call: a spoken turn, never folded into a running reply (see `SubmitOptions`). */
  voice: z
    .object({
      context: z.string().max(6000).optional(),
      interrupted: z.boolean().optional(),
    })
    .optional(),
  /** What the message does while a reply is written; without it, the Bot's own choice. */
  how: busyInputSchema.optional(),
  /** The app's own id for the message, which the chat's `said` event carries back. */
  clientId: z.string().min(1).max(100).optional(),
  /**
   * Sent by a live preview in a reply (Hermes's widget prompt): a real turn with no message
   * of the person shown, at most 500 characters as Hermes caps it.
   */
  hidden: z.boolean().optional(),
  /** A lookout note of the sender's in this chat, which the Bot reads as background. */
  note: lookoutNoteIdSchema.optional(),
  /** The desktop app it was sent from, whose computer this message's turn may then use (ADR-031). */
  from: sentFromSchema.optional(),
});
export const sentSchema = z.object({
  mode: z.enum(["sent", "redirected", "steered", "instead", "queued"]),
  id: z.string().optional(),
});
export type Sent = z.infer<typeof sentSchema>;

/** A queued message of the person's (`id`, Hermes's admission id) and the sending app's own id. */
export const queuedInput = outgoingInput.extend({
  id: z.string().min(1).max(200),
  clientId: z.string().min(1).max(100).optional(),
  /** As with a message: what is sent again is a message of its own, with a computer of its own. */
  from: sentFromSchema.optional(),
});
/** `taken` is false when the message already began its turn, and stands as it was sent. */
export const requeuedSchema = z.object({ taken: z.boolean(), sent: sentSchema.optional() });
