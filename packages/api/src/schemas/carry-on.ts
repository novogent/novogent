import { z } from "zod";

/**
 * A reply that stopped halfway, as its chat shows it. `waiting`: the Bot goes on by itself at
 * `until`. `offered`: a person may have it go on, from `until` when the limit still holds.
 * `gaveUp`: it stopped too many times. `running`: the Bot is going on with it now.
 */
export const carryOnSchema = z.object({
  id: z.string(),
  reason: z.enum(["limit"]),
  state: z.enum(["waiting", "offered", "gaveUp", "running"]),
  /** Epoch milliseconds. */
  until: z.number().optional(),
  /** `person:<user id>` of whoever's message it answers. */
  by: z.string(),
});
export type CarryOn = z.infer<typeof carryOnSchema>;

export const carryOnIdSchema = z.string().regex(/^[\w-]{1,64}$/);
