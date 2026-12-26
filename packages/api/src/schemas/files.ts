import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { deliverableSchema } from "./chat.ts";
import { FILE_CATEGORIES } from "./file-kinds.ts";
import { fileRefSchema } from "./file-ref.ts";
import { heldVersionsSchema } from "./file-versions.ts";
import { FOLDER_PATH_MAX, isFolderPath } from "./folder-path.ts";

/**
 * The folder of the working folder each Bot keeps its files under, as `bots/<botId>/`. Novogent's
 * Hermes plugin tells every Bot the same (hermes-plugin/files.py), and the Files page lists each
 * Bot's work from it.
 */
export const BOTS_FOLDER = "bots";

/** The folder a Bot saves the files it makes in. */
export const botFolder = (botId: string) => `${BOTS_FOLDER}/${botId}`;

/** The folder of the working folder a person's files given with a task land in. */
export const ATTACHMENTS_FOLDER = "attachments";

/** A file a conversation named, read through the door for its kind (`files.image` and the like). */
export const chatFileSchema = z.object({
  botId: botIdSchema,
  /** The signed address a chat event, a history item or a routine's run gave. */
  path: fileRefSchema,
});

/** The same for a reader that has the file open: `door` is the one it is read through. */
export const openChatFileSchema = chatFileSchema.extend({
  door: z.enum(["image", "deliverable", "attachment"]),
});

/** What became of a file a person has open. */
export const fileNowSchema = z.discriminatedUnion("state", [
  /** Its last change (ms) and size, which tell one version from another. */
  z.object({ state: z.literal("here"), at: z.number(), size: z.number() }),
  z.object({ state: z.literal("gone") }),
  /** Written since the chat named it, where that may be another person's work: a later naming opens it. */
  z.object({ state: z.literal("closed") }),
  /** It lies on another computer, whose files are not looked at again. */
  z.object({ state: z.literal("unknown") }),
]);
export type FileNow = z.infer<typeof fileNowSchema>;

/** A web page to draw: its text, and its Tailwind classes and icons compiled to `css`. */
export const pageFileSchema = z.object({ text: z.string(), css: z.string() });
export type PageFile = z.infer<typeof pageFileSchema>;

/**
 * What a reply's `::preview{file="…"}` line shows: a page drawn live in the reply, or any other
 * file as a card that downloads it. `version` changes with the page's text.
 */
export const previewSchema = z.discriminatedUnion("kind", [
  pageFileSchema.extend({ kind: z.literal("page"), name: z.string(), version: z.string() }),
  z.object({ kind: z.literal("file"), file: deliverableSchema }),
]);
export type Preview = z.infer<typeof previewSchema>;

/** The largest file a person uploads to the working folder (plan section 7). */
export const UPLOAD_MAX_BYTES = 300 * 1024 * 1024;
/** What one upload call carries; a dropped connection costs at most this much again. */
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

/** A path inside the company's working folder, "/"-separated; "" is the folder itself. */
export const folderPathSchema = z
  .string()
  .max(FOLDER_PATH_MAX)
  .refine(isFolderPath, "A path inside the working folder");

/** A name for a new folder or a renamed entry: one path segment. */
export const entryNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(
    (name) => !name.includes("/") && !name.includes("\\") && name !== "." && name !== "..",
    "One name, without a slash",
  );

export const folderEntrySchema = z.object({
  path: folderPathSchema,
  name: z.string(),
  folder: z.boolean(),
  /** Bytes; null for a folder. */
  size: z.number().nullable(),
  /** Last change (ms). */
  at: z.number().nullable(),
  /** How many entries a folder holds directly; null for a file and where no listing counted them. */
  items: z.number().int().min(0).nullable(),
});
export type FolderEntry = z.infer<typeof folderEntrySchema>;

export const folderListingSchema = z.object({
  path: folderPathSchema,
  entries: z.array(folderEntrySchema),
});
export type FolderListing = z.infer<typeof folderListingSchema>;

/** The most entries one download as a zip starts from. */
export const ARCHIVE_PICKED_MAX = 2_000;
/** The entries a person downloads as one zip; "" is the working folder itself. */
export const archiveInputSchema = z.object({
  paths: z.array(folderPathSchema).min(1).max(ARCHIVE_PICKED_MAX),
});

export const archiveMeasureSchema = z.object({
  files: z.number().int().min(0),
  bytes: z.number().min(0),
  /** Entries that stay out: hidden ones, what tools installed and links that lead elsewhere. */
  leftOut: z.number().int().min(0),
  /** More files or bytes than one download holds. */
  tooLarge: z.boolean(),
});
export type ArchiveMeasure = z.infer<typeof archiveMeasureSchema>;

/** How unpacking a zip stands: the files done, then the new folder or why there is none. */
export const unpackEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("progress"), done: z.number().int(), total: z.number().int() }),
  z.object({
    type: z.literal("done"),
    entry: folderEntrySchema,
    leftOut: z.number().int().min(0),
  }),
  z.object({
    type: z.literal("refused"),
    /**
     * Too many files or bytes, a name that leads outside the new folder, a password, a damaged or
     * unknown archive, or a disk that refused the write.
     */
    reason: z.enum(["too-large", "outside", "locked", "broken", "failed"]),
  }),
]);
export type UnpackEvent = z.infer<typeof unpackEventSchema>;

export const folderSearchSchema = z.object({
  /** A content search gives each file's first line that holds every word. */
  entries: z.array(
    folderEntrySchema.extend({
      match: z.object({ line: z.number().int().min(1), text: z.string() }).optional(),
    }),
  ),
  /** More entries match than were returned, or the folder was too large to search whole. */
  truncated: z.boolean(),
});

/** The most files one `files.find` returns. */
export const FIND_LIMIT = 500;

export const findInputSchema = z.object({
  /** The folder whose files, at any depth, are listed; "" is the working folder. */
  under: folderPathSchema.default(""),
  /** One group of files; none takes every file. */
  category: z.enum([...FILE_CATEGORIES, "other"]).optional(),
  /** Changed at or after this time (ms). */
  since: z.number().int().min(0).optional(),
  /** Every word in the name. */
  query: z.string().trim().max(200).optional(),
  sort: z.enum(["recent", "name", "size"]).default("recent"),
  limit: z.number().int().min(1).max(FIND_LIMIT).default(200),
});
export type FindInput = z.input<typeof findInputSchema>;

export const foundFilesSchema = z.object({
  entries: z.array(folderEntrySchema),
  /** Every file that matched, of which `entries` are the first in order. */
  total: z.number().int().min(0),
  /** The folder was too large to walk whole, so `total` counts only what was walked. */
  truncated: z.boolean(),
});
export type FoundFiles = z.infer<typeof foundFilesSchema>;

/** Names one content of a text file, so a save can tell the file changed since it was opened. */
export const textVersionSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** The most text one save carries. */
export const TEXT_SAVE_MAX = 2_000_000;

export const textFileSchema = z.object({
  text: z.string(),
  version: textVersionSchema,
  /** False for a binary file or one too large to edit in place. */
  editable: z.boolean(),
});
export type TextFile = z.infer<typeof textFileSchema>;

export const folderHistorySchema = z.object({
  /** False when the working folder is not in a git repository. */
  repository: z.boolean(),
  commits: z.array(
    z.object({ hash: z.string(), at: z.number(), author: z.string(), subject: z.string() }),
  ),
});
export type FolderHistory = z.infer<typeof folderHistorySchema>;

export const uploadIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

export const uploadProgressSchema = z.object({
  id: uploadIdSchema,
  path: folderPathSchema,
  size: z.number().int().min(0),
  /** Bytes the server holds; the next chunk starts here. */
  offset: z.number().int().min(0),
});
export type UploadProgress = z.infer<typeof uploadProgressSchema>;

/** A file a Bot handed over in its Bot Chat, newest first. */
export const handedOverSchema = z.object({
  files: z.array(
    z.object({
      botId: botIdSchema,
      /** Its signed address, read again through `files.deliverable`. */
      path: z.string(),
      name: z.string(),
      kind: z.enum(["image", "file"]),
      size: z.number(),
      /** Its path inside the company's working folder, when it is there. */
      folderPath: z.string().optional(),
      /** When the reply that handed it over was written (ms); null when Hermes did not say. */
      at: z.number().nullable(),
      /** What the server keeps of the file as it was handed over before (`fileVersions`). */
      versions: heldVersionsSchema.optional(),
    }),
  ),
  /** Some Bots' chats could not be read. */
  partial: z.boolean(),
});
export type HandedOver = z.infer<typeof handedOverSchema>;
