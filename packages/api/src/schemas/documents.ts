import { z } from "zod";

import { extensionOf } from "./file-kinds.ts";
import { folderPathSchema } from "./files.ts";

/** The largest file Novogent draws. */
export const DRAWN_MAX_BYTES = 50 * 1024 * 1024;
/** The largest file kept with a message or a task. */
export const SENT_MAX_BYTES = 25 * 1024 * 1024;

const SLIDES = new Set(["pptx", "ppt", "odp"]);
/** Whether a file is slides Novogent draws, by its name. */
export const isSlides = (name: string): boolean => SLIDES.has(extensionOf(name));

/** What a person sees of a file of slides. */
export const slidesViewSchema = z.discriminatedUnion("state", [
  /** Being drawn; ask again. */
  z.object({ state: z.literal("preparing") }),
  /** One page for each slide. */
  z.object({ state: z.literal("ready"), pdf: z.file() }),
  /** The slides cannot be drawn: the words of each, or null where they cannot be read either. */
  z.object({
    state: z.literal("words"),
    /** No program that draws slides is on the server, or it could not draw this file. */
    reason: z.enum(["noProgram", "failed"]),
    slides: z.array(z.array(z.string())).nullable(),
  }),
]);
export type SlidesView = z.infer<typeof slidesViewSchema>;

export const SAVE_FORMATS = ["docx", "pdf"] as const;
export const saveFormatSchema = z.enum(SAVE_FORMATS);
export type SaveFormat = z.infer<typeof saveFormatSchema>;

const setupStepSchema = z.enum(["download", "unpack", "documents", "try"]);
const setupProblemSchema = z.enum(["space", "download", "unpack", "documents", "try"]);

/** What this installation can write and draw, and how its set-up goes. */
export const documentsStateSchema = z.object({
  word: z.boolean(),
  /** Slides can be drawn, and with `word` a report saved as PDF. */
  drawing: z.boolean(),
  setup: z.discriminatedUnion("state", [
    z.object({ state: z.literal("idle") }),
    z.object({
      state: z.literal("running"),
      step: setupStepSchema,
      /** How much of the step is done, 0 to 1; null where nothing tells. */
      done: z.number().min(0).max(1).nullable(),
    }),
    z.object({ state: z.literal("failed"), problem: setupProblemSchema }),
  ]),
  /** Bytes a set-up downloads for drawing; null where Novogent cannot bring the program itself. */
  download: z.number().nullable(),
});
export type DocumentsState = z.infer<typeof documentsStateSchema>;
export type SetupStep = z.infer<typeof setupStepSchema>;
export type SetupProblem = z.infer<typeof setupProblemSchema>;

export const saveDocumentSchema = z.object({
  /** The file's name without an ending, which is also its title where the text has none. */
  name: z.string().trim().min(1).max(200),
  /** Markdown. */
  text: z.string().min(1).max(2_000_000),
  format: saveFormatSchema,
  /** The working-folder file the text is from, whose pictures lie beside it. */
  path: folderPathSchema.min(1).optional(),
});

export const savedDocumentSchema = z.object({
  file: z.file(),
  /** What the text shows in the app and a document cannot hold. */
  leftOut: z.object({ pictures: z.number().int(), drawings: z.number().int() }),
});

/** What the check by code found on a page of a Bot's document; `page` is null for the whole file. */
export const lookFindingSchema = z.object({
  page: z.number().int().nullable(),
  what: z.enum(["empty-page", "placeholder", "missing-picture"]),
  text: z.string(),
});
export type LookFinding = z.infer<typeof lookFindingSchema>;

/** The most times a Bot looks at one document before it hands it over with what is left. */
export const LOOK_ROUNDS = 3;

export const lookSchema = z.discriminatedUnion("looked", [
  z.object({
    looked: z.literal(true),
    pages: z.number().int(),
    round: z.number().int(),
    roundsLeft: z.number().int(),
    found: z.array(lookFindingSchema),
    /** Pictures of the pages, several to one, to open with `vision_analyze`. */
    pictures: z.array(z.object({ path: z.string(), pages: z.string() })),
    next: z.string(),
  }),
  z.object({
    looked: z.literal(false),
    reason: z.enum(["off", "rounds", "cannot-draw", "failed", "elsewhere"]),
    next: z.string(),
  }),
]);
export type Look = z.infer<typeof lookSchema>;
