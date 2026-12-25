import { z } from "zod";

/** A page of a few lines: how a person greets, how long they write and how they sign. */
export const STYLE_MAX = 2000;
export const STYLE_LINE_MAX = 200;

export const writingStyleSchema = z.object({
  /** Empty while a Bot was allowed to learn it and has not yet. */
  lines: z.string(),
  allowedAt: z.number(),
  updatedAt: z.number().nullable(),
});
export type WritingStyle = z.infer<typeof writingStyleSchema>;

export const saveStyleSchema = z.object({ lines: z.string().trim().max(STYLE_MAX) });
export const addStyleLineSchema = z.object({
  line: z
    .string()
    .trim()
    .min(1)
    .max(STYLE_LINE_MAX)
    .regex(/^[^\n\r]+$/),
});
