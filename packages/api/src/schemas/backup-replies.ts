import { z } from "zod";

/**
 * A backup model that wrote a reply because the Bot's own (`usual`) did not answer. `reason` is set
 * for a cause Novogent has words for: a usage limit, or a sign-in that no longer works.
 */
export const backupReplySchema = z.object({
  model: z.string().min(1).max(300),
  usual: z.string().min(1).max(300),
  reason: z.enum(["limit", "signIn"]).optional(),
});
export type BackupReply = z.infer<typeof backupReplySchema>;
