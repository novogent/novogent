import { fnv1a } from "@novogent/tokens";

import { foldText } from "../chat/find.ts";

/** What a routine's name can say it is about. The first that fits wins, so `review` is last. */
export const ROUTINE_SUBJECTS = [
  "news",
  "money",
  "figures",
  "weather",
  "mail",
  "meetings",
  "tests",
  "stock",
  "safety",
  "food",
  "health",
  "learning",
  "marketing",
  "customers",
  "reminder",
  "review",
] as const;
export type RoutineSubject = (typeof ROUTINE_SUBJECTS)[number];

/** What a routine's tile shows: its subject, or the part of the day it ran in. */
export type RoutineMark = RoutineSubject | "morning" | "day" | "evening" | "night" | "clock";

/** The data palette's hues a routine can take; the eighth is red, which says a run failed. */
const HUES = 7;

/** A routine's own colour, 1 to 7 in the data palette, the same for its name on every device. */
export const routineHue = (name: string): number => (fnv1a(name.trim()) % HUES) + 1;

/**
 * The mark on a routine's tile: the subject its name says (`words` holds how each subject's words
 * begin, folded), else the part of the day at `at` on this device's clock.
 */
export function routineMark(
  name: string,
  at: number | null,
  words: Record<RoutineSubject, readonly string[]>,
): RoutineMark {
  const spoken = foldText(name).folded.match(/[\p{L}\p{N}]+/gu) ?? [];
  const subject = ROUTINE_SUBJECTS.find((each) =>
    words[each].some((stem) => spoken.some((word) => word.startsWith(stem))),
  );
  if (subject) return subject;
  if (at === null) return "clock";
  const hour = new Date(at).getHours();
  if (hour < 5 || hour >= 21) return "night";
  return hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
}
