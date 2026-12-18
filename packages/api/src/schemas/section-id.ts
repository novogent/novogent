import { z } from "zod";

// Kept apart from the roster's schemas, which import the Bot and chat schemas, so the appearance
// schema (read by the web build's config under Node) stays a short chain of imports.

export const sectionIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "A section id is letters, digits, '-' and '_'");

/** Where the Bots on no section sit in a person's order of the sections; no section id has a colon. */
export const LOOSE_PLACE = ":loose";
/** A place in a person's order of the roster: a section, or the Bots on no section. */
export const placeIdSchema = z.union([sectionIdSchema, z.literal(LOOSE_PLACE)]);
