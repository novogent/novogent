import { z } from "zod";

/** How a wait ended, on the turn that goes on with the chat. `gone`: it can no longer happen. */
export const waitEndSchema = z.object({
  id: z.string().min(1).max(64),
  outcome: z.enum(["met", "deadline", "gone"]),
  label: z.string(),
});
export type WaitEnd = z.infer<typeof waitEndSchema>;
