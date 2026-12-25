import { z } from "zod";

import { APP_NAME_MAX, APP_NAME_PATTERN, APP_PATH, APP_PATH_MAX } from "./app-path.ts";
import { fileRefSchema } from "./file-ref.ts";
import { FOLDER_PATH_MAX, isFolderPath } from "./folder-path.ts";

// A comment on one place of an open file, page or app, carried by the message being written beside the passages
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

/** What a part of a page is, in Novogent's own words, so a page never names it freely. */
export const PART_ROLES = [
  "heading",
  "text",
  "button",
  "link",
  "picture",
  "drawing",
  "field",
  "list",
  "list item",
  "table",
  "table row",
  "table cell",
  "form",
  "player",
  "menu",
  "header",
  "footer",
  "box",
] as const;
export type PartRole = (typeof PART_ROLES)[number];

/** How much of a part's visible text goes along. */
export const PART_WORDS_MAX = 200;
export const PART_SELECTOR_MAX = 4096;
const selectorSchema = z
  .string()
  .min(1)
  .max(PART_SELECTOR_MAX)
  // On one line, so it cannot open a paragraph of its own in the message.
  .regex(/^[^\p{Cc}\u2028\u2029]+$/u);

/** A part of a page or an app a person pointed at, as the page's frame reports it: a claim of the page. */
export const pagePartSchema = z.object({
  selector: selectorSchema,
  role: z.enum(PART_ROLES),
  words: z.string().max(PART_WORDS_MAX),
});
export type PagePart = z.infer<typeof pagePartSchema>;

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
  /** A part of a drawn page or app; `said` when the comment's words are its own text. */
  z.object({
    kind: z.literal("part"),
    selector: selectorSchema,
    role: z.enum(PART_ROLES),
    said: z.boolean(),
  }),
  /** The whole page of an app or of a reply. */
  z.object({ kind: z.literal("screen") }),
  /** The file as a whole. */
  z.object({ kind: z.literal("file") }),
]);
export type MarkPlace = z.infer<typeof markPlaceSchema>;

/**
 * What a mark stands in: a file of the working folder, one a chat named, by its address, a page a
 * reply shows, by the path its Bot wrote, or a page of a company app in the version that was open.
 */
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
  z.object({ kind: z.literal("preview"), path: z.string().min(1).max(FOLDER_PATH_MAX) }),
  z.object({
    kind: z.literal("app"),
    app: z.string().max(APP_NAME_MAX).regex(APP_NAME_PATTERN),
    page: z.string().max(APP_PATH_MAX).regex(APP_PATH),
    version: z.string().min(1).max(64),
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
