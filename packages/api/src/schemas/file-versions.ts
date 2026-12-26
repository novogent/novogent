import { z } from "zod";

import { botIdSchema } from "./bots.ts";

/** The most versions kept of one file, and for how many days each. */
export const VERSIONS_MAX = 10;
export const VERSION_DAYS = 90;

const MB = 1024 * 1024;
/** What an owner lets all kept versions of the company take together (bytes). */
export const VERSION_SPACES = [250 * MB, 1024 * MB, 2048 * MB, 5120 * MB, 10_240 * MB] as const;
export const DEFAULT_VERSION_SPACE = 1024 * MB;

export const handedFileIdSchema = z.uuid();

/** What the server holds of a file a chat names, for a list to lead to its page. */
export const heldVersionsSchema = z.object({
  /** The file's page, `/files/handed/<id>`. */
  id: handedFileIdSchema,
  count: z.number().int().nonnegative(),
  /** How many files of nearly the same name the same conversation holds at other paths. */
  others: z.number().int().nonnegative(),
});
export type HeldVersions = z.infer<typeof heldVersionsSchema>;

export const fileVersionSchema = z.object({
  id: z.uuid(),
  /** When it was handed over, or went back into use (ms). */
  at: z.number(),
  /** The message that handed it over; null for one no message did. */
  rowId: z.number().int().nullable(),
  size: z.number(),
  /** False for a file too large to copy: it is listed and cannot be opened. */
  kept: z.boolean(),
  /** For one a person went back to: the time of the version it repeats, and their name if known. */
  back: z.object({ to: z.number(), by: z.string().nullable() }).nullable(),
});
export type FileVersionItem = z.infer<typeof fileVersionSchema>;

export const handedFileSchema = z.object({
  id: handedFileIdSchema,
  botId: botIdSchema,
  /** The conversation it was handed over in; null for the Bot Chat. */
  topic: z.string().nullable(),
  name: z.string(),
  kind: z.enum(["image", "file"]),
  /** Newest first. */
  versions: z.array(fileVersionSchema),
  /** Files of nearly the same name at other paths, which Novogent does not merge. */
  others: z.array(
    z.object({ id: handedFileIdSchema, name: z.string(), at: z.number(), count: z.number().int() }),
  ),
  /** False for a Bot on another computer, where Novogent writes no file. */
  canUse: z.boolean(),
  canForget: z.boolean(),
});
export type HandedFile = z.infer<typeof handedFileSchema>;

export const versionSpaceSchema = z.object({ limit: z.number(), used: z.number() });
export type VersionSpace = z.infer<typeof versionSpaceSchema>;
