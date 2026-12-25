import { z } from "zod";

/** A part a Bot worked without: one of its connections, or its memory, and why it did not answer. */
export const missingPartSchema = z.object({
  kind: z.enum(["connection", "memory"]),
  /** The connection's name in the Bot's settings; the memory has none. */
  name: z.string().nullable(),
  /** `failed`: no answer; `slow`: still connecting when the reply ended; `signIn`: signed out. */
  why: z.enum(["failed", "slow", "signIn"]),
});
export type MissingPart = z.infer<typeof missingPartSchema>;

/**
 * How the company's memory stands for one Bot's chats: `since` when it stopped answering, null while
 * it answers, and `lost` when something said to the Bot during such a silence was given up unsaved.
 */
export const memoryStandingSchema = z.object({
  since: z.number().nullable(),
  lost: z.number().nullable(),
});
export type MemoryStanding = z.infer<typeof memoryStandingSchema>;
