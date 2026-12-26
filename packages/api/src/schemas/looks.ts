import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { cardRatingSchema, cardReasonSchema, cardSourceSchema } from "./cards.ts";
import { routineIdSchema, routineNameSchema } from "./routines.ts";
import { timezoneSchema } from "./time-zone.ts";

/** What a look or the morning brief keeps of what it did not raise. */
export const LEFT_OUT_MAX = 10;

export const leftOutIdSchema = z.string().regex(/^[\w-]{1,64}$/);

const lineSchema = z.object({
  /** What it saw, in a few words. */
  title: z.string().trim().min(1).max(160),
  /** Why it was left out, in a few words. */
  reason: z.string().trim().min(1).max(200),
  /** Where it lies, for whoever wants to open it. */
  source: cardSourceSchema.optional(),
});

export const leaveOutSchema = z.object({
  /** The ones closest to being raised first. */
  lines: z.array(lineSchema).min(1).max(LEFT_OUT_MAX),
});

/** One thing a look or the brief saw and did not raise; times are epoch ms. */
export const leftOutSchema = z.object({
  id: leftOutIdSchema,
  botId: botIdSchema,
  title: z.string(),
  reason: z.string(),
  source: cardSourceSchema.nullable(),
  /** From the reader's own look; false for the morning brief's. */
  own: z.boolean(),
  /** A person wanted it raised after all. */
  raised: z.boolean(),
  at: z.number(),
});
export type LeftOut = z.infer<typeof leftOutSchema>;

/** A person's yes to a Bot looking through its accounts for them, and the routine that does it. */
export const lookSchema = z.object({
  botId: botIdSchema,
  routineId: routineIdSchema,
  startedAt: z.number(),
});
export type Look = z.infer<typeof lookSchema>;

export const lookListSchema = z.object({
  look: lookSchema.nullable(),
  leftOut: z.array(leftOutSchema),
  /** How the person took this look's own cards, the newest first; for the look to learn from. */
  rated: z.array(
    z.object({
      title: z.string(),
      rating: cardRatingSchema,
      reason: cardReasonSchema.nullable(),
      note: z.string().nullable(),
    }),
  ),
});
export type LookList = z.infer<typeof lookListSchema>;

export const startLookSchema = z.object({
  botId: botIdSchema,
  /** What the routine is called, in the person's language. */
  name: routineNameSchema,
  /** The hours of the day it looks at. */
  hours: z.array(z.int().min(0).max(23)).min(2).max(6),
  timezone: timezoneSchema,
});
export type StartLookInput = z.input<typeof startLookSchema>;
