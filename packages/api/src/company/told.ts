import { answerStyles } from "@novogent/hermes";
import { z } from "zod";

import { storedAnswerStyle } from "../answer-style";
import { answerStyleSchema } from "../schemas/bots";
import { sameStarters, startersSchema } from "../schemas/starters";

/**
 * What a Bot is given in words: its instructions (its SOUL.md), how it answers, and the ways to start
 * a chat with it, null while they are its template's. A change carries the parts it touches.
 */
export const toldSchema = z
  .object({ soul: z.string(), answerStyle: answerStyleSchema, starters: startersSchema.nullable() })
  .partial();
export type Told = z.infer<typeof toldSchema>;

const PARTS = ["soul", "answerStyle", "starters"] as const;
export type ToldPart = (typeof PARTS)[number];

const SAME: Record<ToldPart, (a: Told, b: Told) => boolean> = {
  soul: (a, b) => a.soul === b.soul,
  answerStyle: (a, b) =>
    a.answerStyle !== undefined &&
    b.answerStyle !== undefined &&
    answerStyles.sameStoredStyle(
      storedAnswerStyle(a.answerStyle),
      storedAnswerStyle(b.answerStyle),
    ),
  starters: (a, b) =>
    a.starters && b.starters ? sameStarters(a.starters, b.starters) : a.starters === b.starters,
};

/** The parts of `wanted` that differ from `held`, as they were and as they will be; null for none. */
export function toldDifference(held: Told, wanted: Told): { before: Told; after: Told } | null {
  const changed = PARTS.filter((part) => wanted[part] !== undefined && !SAME[part](held, wanted));
  if (changed.length === 0) return null;
  const only = (told: Told): Told => ({
    ...(changed.includes("soul") ? { soul: told.soul } : {}),
    ...(changed.includes("answerStyle") ? { answerStyle: told.answerStyle } : {}),
    ...(changed.includes("starters") ? { starters: told.starters } : {}),
  });
  return { before: only(held), after: only(wanted) };
}

/** The parts a recorded change touched. */
export function toldParts(recorded: unknown): ToldPart[] {
  const told = toldSchema.safeParse(recorded);
  return told.success ? PARTS.filter((part) => told.data[part] !== undefined) : [];
}
