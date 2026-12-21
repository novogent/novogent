import { z } from "zod";

import { botIdSchema } from "./bots";
import { botRightsSchema } from "./company";

/** What a person may do with a Bot; a pair that is not listed has no right. */
export const accessGrantSchema = z.object({
  userId: z.string(),
  botId: botIdSchema,
  rights: botRightsSchema,
});
export type AccessGrant = z.infer<typeof accessGrantSchema>;

/** One Bot may write to another; the way back is a link of its own. */
export const botLinkSchema = z.object({ from: botIdSchema, to: botIdSchema });
export type BotLink = z.infer<typeof botLinkSchema>;

/** Every grant and link of the company, for the owner who sets them. */
export const accessStateSchema = z.object({
  grants: z.array(accessGrantSchema),
  links: z.array(botLinkSchema),
});
export type AccessState = z.infer<typeof accessStateSchema>;

/** `expected` is what the owner saw, so an edit never replaces a newer one unseen. */
export const setAccessInputSchema = accessGrantSchema.extend({
  userId: z.string().min(1).max(64),
  expected: botRightsSchema,
});

export const setLinkInputSchema = botLinkSchema
  .extend({ allowed: z.boolean(), expected: z.boolean() })
  .refine(({ from, to }) => from !== to, { message: "A Bot needs no link to itself" });
