import { z } from "zod";

/** A mail that came to the Bot as its person's message, as the chat shows it. */
export const mailCameSchema = z.object({
  id: z.string().min(1).max(64),
  subject: z.string(),
  /** Who wrote it, by the name of their account. */
  by: z.string(),
  /** What they wrote above what they forwarded; may be empty. */
  words: z.string(),
  files: z.array(z.string()),
});
export type MailCame = z.infer<typeof mailCameSchema>;
