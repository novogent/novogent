import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { adviceSchema } from "./company.ts";

/** The most either text holds; both stand in the note a Bot reads with each turn. */
export const INITIATIVE_MAX = 2000;

const textSchema = z.string().trim().max(INITIATIVE_MAX);

/** What a Bot brings up by itself; where a field is null, the company's setting holds. */
export const initiativeSchema = z.object({
  advice: adviceSchema.nullable(),
  /** The company's value, which holds without one of the Bot's own. */
  company: adviceSchema,
  /** What to raise, what to leave out, how often and in what tone. */
  wishes: z.string().nullable(),
  /** What the Bot made of the ratings of its cards. */
  learned: z.string().nullable(),
  learnedAt: z.number().nullable(),
});
export type Initiative = z.infer<typeof initiativeSchema>;

/** Only the fields given change; null or an empty text takes one back. */
export const setInitiativeInputSchema = z.object({
  botId: botIdSchema,
  advice: adviceSchema.nullable().optional(),
  wishes: textSchema.nullable().optional(),
  learned: textSchema.nullable().optional(),
});
export type InitiativeChange = Omit<z.infer<typeof setInitiativeInputSchema>, "botId">;
