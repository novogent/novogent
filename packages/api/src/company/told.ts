import { answerStyles } from "@novogent/hermes";
import { z } from "zod";

import { storedAnswerStyle } from "../answer-style";
import { answerStyleSchema } from "../schemas/bots";

/**
 * What a Bot is told about itself: its instructions (its SOUL.md) and how it answers. A change
 * carries the parts it touches.
 */
export const toldSchema = z.object({ soul: z.string(), answerStyle: answerStyleSchema }).partial();
export type Told = z.infer<typeof toldSchema>;

const PARTS = ["soul", "answerStyle"] as const;
export type ToldPart = (typeof PARTS)[number];

const same = (a: Told, b: Told, part: ToldPart) =>
  part === "soul"
    ? a.soul === b.soul
    : a.answerStyle !== undefined &&
      b.answerStyle !== undefined &&
      answerStyles.sameStoredStyle(
        storedAnswerStyle(a.answerStyle),
        storedAnswerStyle(b.answerStyle),
      );

/** The parts of `wanted` that differ from `held`, as they were and as they will be; null for none. */
export function toldDifference(held: Told, wanted: Told): { before: Told; after: Told } | null {
  const changed = PARTS.filter((part) => wanted[part] !== undefined && !same(held, wanted, part));
  if (changed.length === 0) return null;
  const only = (told: Told): Told => ({
    ...(changed.includes("soul") ? { soul: told.soul } : {}),
    ...(changed.includes("answerStyle") ? { answerStyle: told.answerStyle } : {}),
  });
  return { before: only(held), after: only(wanted) };
}

/** The parts a recorded change touched. */
export function toldParts(recorded: unknown): ToldPart[] {
  const told = toldSchema.safeParse(recorded);
  return told.success ? PARTS.filter((part) => told.data[part] !== undefined) : [];
}
