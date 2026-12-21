import { fnv1a } from "@novogent/tokens";

/** The data palette's hues a routine can take; the eighth is red, which says a run failed. */
const HUES = 7;

/** A routine's own colour, 1 to 7 in the data palette, the same for its name on every device. */
export const routineHue = (name: string): number => (fnv1a(name.trim()) % HUES) + 1;
