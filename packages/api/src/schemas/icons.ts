import { z } from "zod";

// Icons a person chooses by their Lucide name. The server holds the drawings and sends the ones a
// screen needs, so the whole set never becomes part of a client.

export const iconNameSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** An icon with its drawing: an SVG `data:` address a screen masks with its ink. */
export const drawnIconSchema = z.object({ name: iconNameSchema, mask: z.string() });
export type DrawnIcon = z.infer<typeof drawnIconSchema>;

/** The icons to choose from, by category, in one language. */
export const iconListSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    icons: z.array(
      z.object({
        name: iconNameSchema,
        /** What it is called, then the other words that find it, between commas. */
        words: z.string(),
        /** What stands inside its `<svg>`; `maskOf` makes the address a screen draws. */
        body: z.string(),
      }),
    ),
  }),
);
export type IconList = z.infer<typeof iconListSchema>;

export function maskOf(body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}`;
}
