import { z } from "zod";

import { botIdSchema } from "./bots.ts";

/** A Bot's way of sending: a tool's name, or `terminal:` and the kind of sending command. */
const sendWaySchema = z.string().min(1).max(256);

/** Below this many decided drafts a share says nothing, so none is shown. */
export const TRUST_RATE_MIN = 10;

/** What people did with a Bot's drafts of one way of sending. */
export const sendCountSchema = z.object({
  botId: botIdSchema,
  way: sendWaySchema,
  /** Sent as the Bot wrote it. */
  unchanged: z.number().int().nonnegative(),
  /** Cancelled with a word on what to change. */
  changed: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
  /** Nobody decided these yet, so they count for nothing else. */
  waiting: z.number().int().nonnegative(),
});
export type SendCount = z.infer<typeof sendCountSchema>;

/** A change the counts speak for: let the Bot send this way alone, or hold it again. */
export const sendSuggestionSchema = z.object({
  kind: z.enum(["allow", "hold"]),
  botId: botIdSchema,
  way: sendWaySchema,
  unchanged: z.number().int().nonnegative(),
  of: z.number().int().positive(),
});
export type SendSuggestion = z.infer<typeof sendSuggestionSchema>;

export const sendTrustSchema = z.object({
  counts: z.array(sendCountSchema),
  suggestions: z.array(sendSuggestionSchema),
});
export type SendTrust = z.infer<typeof sendTrustSchema>;

/** How long a "no" keeps the same suggestion away. */
export const TRUST_LEFT_DAYS = 60;

export const answerSendTrustSchema = sendSuggestionSchema
  .pick({ kind: true, botId: true, way: true })
  .extend({ yes: z.boolean().describe(`False keeps it away for ${TRUST_LEFT_DAYS} days.`) });
