import { z } from "zod";

// What the frame that draws a Word document tells its host, so words of it can be commented on
// (`wordPage` in packages/core/src/files/reader-page.ts). The host bounds it like anything a frame
// posts: figures place a pin, and text is only ever shown and quoted as text.

const px = z.number().finite();
const at = z.number().int().nonnegative();

export const wordFrameMessageSchema = z.discriminatedUnion("type", [
  /** The document's whole text, once it is drawn. */
  z.object({
    type: z.literal("novogent:words"),
    token: z.string(),
    text: z.string().max(5_000_000),
  }),
  /** The words selected in it, where they stand in that text and on the frame; null for none. */
  z.object({
    type: z.literal("novogent:picked"),
    token: z.string(),
    picked: z
      .object({
        text: z.string().max(200_000),
        start: at,
        end: at,
        x: px,
        y: px,
        w: px,
        h: px,
      })
      .nullable(),
  }),
  /** Where the marked words end on the frame, by their comment. */
  z.object({
    type: z.literal("novogent:pins"),
    token: z.string(),
    pins: z.array(z.object({ id: z.string().max(64), x: px, y: px })).max(64),
  }),
]);
export type WordFrameMessage = z.infer<typeof wordFrameMessageSchema>;
