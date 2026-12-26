import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { botRightsSchema, chatReachSchema } from "./company.ts";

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

/** What one Bot may use in conversations. */
export const botReachSchema = z.object({ botId: botIdSchema, reach: chatReachSchema });

/** A person who may read what others write to a Bot in messaging apps; an owner always may. */
export const channelReaderSchema = z.object({ userId: z.string(), botId: botIdSchema });

/** Every grant, link, limit and reader of the company, for the owner who sets them. */
export const accessStateSchema = z.object({
  grants: z.array(accessGrantSchema),
  links: z.array(botLinkSchema),
  /** The Bots that may not use everything in conversations. */
  limits: z.array(botReachSchema),
  readers: z.array(channelReaderSchema),
});
export type AccessState = z.infer<typeof accessStateSchema>;

/** `expected` is what the owner saw, so an edit never replaces a newer one unseen. */
export const setAccessInputSchema = accessGrantSchema.extend({
  userId: z.string().min(1).max(64),
  expected: botRightsSchema,
});

export const setReachInputSchema = botReachSchema.extend({ expected: chatReachSchema });

export const setReaderInputSchema = channelReaderSchema.extend({
  userId: z.string().min(1).max(64),
  allowed: z.boolean(),
  expected: z.boolean(),
});

export const setLinkInputSchema = botLinkSchema
  .extend({ allowed: z.boolean(), expected: z.boolean() })
  .refine(({ from, to }) => from !== to, { message: "A Bot needs no link to itself" });
