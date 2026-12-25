import { z } from "zod";

import { fileRefSchema } from "./file-ref.ts";
import { FOLDER_PATH_MAX, isFolderPath } from "./folder-path.ts";

// A comment on one place of an open file, carried by the message being written beside the passages
// it quotes from replies (`draftQuoteSchema` in drafts.ts). It is the client's own account of what
// the person marked: it opens nothing, and every file is read again through its own door.

/** How much of the file's text on each side of the marked words goes along. */
export const MARK_CONTEXT = 32;

/** A place across a picture, as a part of its width or height. */
const part = z.number().min(0).max(1);
const count = z.number().int().positive();
/** A cell's address as a spreadsheet names it. */
const cellSchema = z.string().regex(/^[A-Z]{1,4}[1-9]\d{0,7}$/);

const aroundSchema = z.object({
  before: z.string().max(MARK_CONTEXT),
  after: z.string().max(MARK_CONTEXT),
});
export type WordsAround = z.infer<typeof aroundSchema>;

export const markPlaceSchema = z.discriminatedUnion("kind", [
  /** Words of a text; `lines` where the reader shows the file's own lines. */
  z.object({
    kind: z.literal("words"),
    around: aroundSchema,
    lines: z.object({ from: count, to: count }).nullable(),
  }),
  /** A page, with `around` when words on it were marked. */
  z.object({
    kind: z.literal("page"),
    page: count,
    pages: count,
    around: aroundSchema.nullable(),
  }),
  z.object({
    kind: z.literal("cells"),
    sheet: z.string().max(255).nullable(),
    from: cellSchema,
    to: cellSchema,
  }),
  z.object({ kind: z.literal("point"), x: part, y: part }),
  z.object({ kind: z.literal("box"), x: part, y: part, w: part, h: part }),
  /** A second of a recording or a video. */
  z.object({ kind: z.literal("time"), at: z.number().nonnegative() }),
  /** The file as a whole. */
  z.object({ kind: z.literal("file") }),
]);
export type MarkPlace = z.infer<typeof markPlaceSchema>;

/** The file a mark stands in: one of the working folder, or one a chat named, by its address. */
export const markedFileSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("folder"),
    path: z.string().min(1).max(FOLDER_PATH_MAX).refine(isFolderPath),
  }),
  z.object({
    kind: z.literal("chat"),
    door: z.enum(["image", "deliverable", "attachment"]),
    path: fileRefSchema,
  }),
]);
export type MarkedFile = z.infer<typeof markedFileSchema>;

export const fileMarkSchema = z.object({
  file: markedFileSchema,
  name: z.string().min(1).max(255),
  /** The version the person looked at: its last change (ms) and size, null when not known. */
  version: z.object({ at: z.number().nullable(), size: z.number().nullable() }),
  place: markPlaceSchema,
});
export type FileMark = z.infer<typeof fileMarkSchema>;
