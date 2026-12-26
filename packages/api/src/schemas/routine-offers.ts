import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { routineIdSchema, routineNameSchema, scheduleSchema, whenSchema } from "./routines.ts";
import { timezoneSchema } from "./time-zone.ts";

export const routineOfferIdSchema = z.string().regex(/^[\w-]{1,64}$/);

export const offerRoutineSchema = z.object({
  /** The Bot whose routine it would be; the calling Bot without one. */
  botId: botIdSchema.optional(),
  name: routineNameSchema,
  /** Why, from what the person did: "You asked for this on three Mondays." */
  why: z.string().trim().min(1).max(300),
  /** What the Bot would do on each run, complete, because it knows nothing of this chat. */
  instruction: z.string().trim().min(1).max(8000),
  when: whenSchema,
  timezone: timezoneSchema.optional(),
  /** The accounts it reads or writes with, by the names people know: "Gmail". */
  accounts: z.array(z.string().trim().min(1).max(60)).max(5).default([]),
  /** It writes to somebody, so setting it up starts with a trial that sends nothing. */
  sends: z.boolean(),
});
export type OfferRoutineInput = z.input<typeof offerRoutineSchema>;

/** A routine a Bot suggested and nobody answered yet; times are epoch ms. */
export const routineOfferSchema = z.object({
  id: routineOfferIdSchema,
  botId: botIdSchema,
  name: z.string(),
  why: z.string(),
  /** What the Bot would do on each run, for whoever wants to read it before the press. */
  instruction: z.string(),
  schedule: scheduleSchema,
  timezone: z.string().nullable(),
  accounts: z.array(z.string()),
  sends: z.boolean(),
  /** It came up in the reader's own chat and shows to nobody else. */
  own: z.boolean(),
  at: z.number(),
});
export type RoutineOffer = z.infer<typeof routineOfferSchema>;

export const routineOfferListSchema = z.object({
  offers: z.array(routineOfferSchema),
  /** The names people refused, for the Bots, which suggest none of them again. */
  declined: z.array(z.string()),
});

export const setUpOfferedSchema = z.object({
  botId: botIdSchema,
  routineId: routineIdSchema,
  /** It is off and waits for its trial, because it sends. */
  trial: z.boolean(),
});
