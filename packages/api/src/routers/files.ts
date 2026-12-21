import { companyBot, discoverBots } from "../company/identity";
import {
  ImageRefused,
  deliverables,
  folder,
  readImage,
  readRosterProfile,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { pageStyles, pageVersion } from "../company/page-styles";
import { protectedProcedure } from "../index";
import { toHistoryItems } from "../live/mapping";
import { categoryExtensions } from "../schemas/file-kinds";
import {
  entryNameSchema,
  findInputSchema,
  foundFilesSchema,
  folderEntrySchema,
  folderHistorySchema,
  folderListingSchema,
  folderPathSchema,
  folderSearchSchema,
  handedOverSchema,
  imageInputSchema,
  pageFileSchema,
  previewSchema,
  TEXT_SAVE_MAX,
  textFileSchema,
  textVersionSchema,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_MAX_BYTES,
  uploadIdSchema,
  uploadProgressSchema,
  type HandedOver,
} from "../schemas/files";

/** Hermes's folder refusals as the errors a client words; anything else is a failure. */
async function inFolder<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof folder.FolderUnavailable)
      throw new ORPCError("SERVICE_UNAVAILABLE", { message: "There is no working folder." });
    if (error instanceof folder.FolderRefused) {
      if (error.reason === "missing") throw new ORPCError("NOT_FOUND", { message: "Not found." });
      if (error.reason === "taken")
        throw new ORPCError("CONFLICT", { message: "Something already has that name." });
      if (error.reason === "too-large")
        throw new ORPCError("PAYLOAD_TOO_LARGE", { message: "Too large." });
      if (error.reason === "incomplete")
        throw new ORPCError("PRECONDITION_FAILED", {
          message: "The upload stands elsewhere.",
          data: { offset: error.offset ?? null },
        });
      throw new ORPCError("FORBIDDEN", { message: "Not allowed in the working folder." });
    }
    throw error;
  }
}

const join = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

/** How many replies of each Bot Chat are searched for the files they handed over. */
const HANDED_OVER_ROWS = 300;

/** The files Bots handed over in their Bot Chats' recent replies, newest first. */
async function handedOver(hub: HermesHub): Promise<HandedOver> {
  const bots = await discoverBots(hub);
  const read = await Promise.allSettled(
    bots.map(async ({ botId }) => {
      const bot = companyBot(hub, botId);
      // The roster's own row names the Bot Chat without opening one for a Bot that has none.
      const chat = (await readRosterProfile(bot))?.canonical_session;
      if (!chat) return [];
      const page = await bot.transcript(chat.resolved_id ?? chat.id, { limit: HANDED_OVER_ROWS });
      const found: HandedOver["files"] = [];
      for (const item of page.rows.flatMap(toHistoryItems)) {
        if (item.kind !== "message" || item.role !== "assistant") continue;
        const { files } = await deliverables.findDeliverables(
          hub.install,
          bot.workspace,
          item.text,
        );
        for (const file of files) {
          found.push({ botId, ...file, at: item.at === null ? null : Math.round(item.at * 1000) });
        }
      }
      return found;
    }),
  );
  const seen = new Set<string>();
  const files = read
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .filter((file) => !seen.has(file.path) && Boolean(seen.add(file.path)));
  return { files, partial: read.some((result) => result.status === "rejected") };
}

export const filesRouter = {
  /** What a folder of the working folder holds, folders first, each folder with its item count. */
  list: protectedProcedure
    .input(z.object({ path: folderPathSchema.default("") }))
    .output(folderListingSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const entries = await inFolder(() => folder.list(hub.api, input.path));
      return { path: input.path, entries };
    }),

  /** Makes a folder named `name` inside `parent`. */
  makeFolder: protectedProcedure
    .input(z.object({ parent: folderPathSchema, name: entryNameSchema }))
    .output(folderEntrySchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const path = join(input.parent, input.name);
      const existing = await inFolder(() => folder.list(hub.api, input.parent));
      if (existing.some((entry) => entry.name === input.name))
        throw new ORPCError("CONFLICT", { message: "Something already has that name." });
      return inFolder(() => folder.makeFolder(hub.api, path));
    }),

  /** Moves or renames an entry: `to` is its whole new path. */
  move: protectedProcedure
    .input(z.object({ from: folderPathSchema.min(1), to: folderPathSchema.min(1) }))
    .output(folderEntrySchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.move(hub.api, input.from, input.to));
    }),

  /** Deletes an entry without asking; `undo` brings it back for 30 days. */
  remove: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(z.object({ undo: uploadIdSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return { undo: await inFolder(() => folder.trash(hub.api, input.path)) };
    }),

  /** Brings a deleted entry back where it was, under a free name when that place is taken. */
  restore: protectedProcedure
    .input(z.object({ undo: uploadIdSchema }))
    .output(folderEntrySchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.restore(hub.api, input.undo));
    }),

  /**
   * Entries anywhere under the folder `under` (the whole working folder by default) whose name
   * holds every word, or with `inside`, text files with a line that holds every word.
   */
  search: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(200),
        inside: z.boolean().default(false),
        under: folderPathSchema.default(""),
      }),
    )
    .output(folderSearchSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.search(hub.api, input.query, input.inside, input.under));
    }),

  /**
   * Every file at any depth under a folder, folders left out, of one group, changed since a time
   * or holding every word in its name, newest, by name or largest first.
   */
  find: protectedProcedure
    .input(findInputSchema)
    .output(foundFilesSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const group = input.category ? categoryExtensions(input.category) : null;
      return inFolder(() =>
        folder.find(hub.api, {
          under: input.under,
          extensions: group?.only,
          skipExtensions: group?.except,
          since: input.since,
          query: input.query,
          sort: input.sort,
          limit: input.limit,
        }),
      );
    }),

  /**
   * Where a file is on the server's own disk. The desktop app opens the file there when it runs
   * on the same computer, and reads a copy through `/files/raw` otherwise.
   */
  locate: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(z.object({ absolute: z.string() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return { absolute: await inFolder(() => folder.locate(hub.api, input.path)) };
    }),

  /** A text file whole, to edit in place. */
  readText: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(textFileSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.readText(hub.api, input.path));
    }),

  /**
   * A web page of the working folder as the Files page draws it, with the pictures it names from
   * the folder put in: the frame it is drawn in has no address on the server to load them from.
   */
  page: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(pageFileSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const text = await inFolder(() => folder.readPage(hub.api, input.path));
      return { text, css: await pageStyles(text) };
    }),

  /**
   * Saves a text file's new content without asking; the client keeps the old text for its undo.
   * `version` is what `readText` gave, and a file changed since then is refused with CONFLICT.
   */
  writeText: protectedProcedure
    .input(
      z.object({
        path: folderPathSchema.min(1),
        text: z.string().max(TEXT_SAVE_MAX),
        version: textVersionSchema,
      }),
    )
    .output(z.object({ version: textVersionSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      try {
        const version = await inFolder(() =>
          folder.writeText(hub.api, input.path, input.text, input.version),
        );
        return { version };
      } catch (error) {
        if (error instanceof folder.TextChanged)
          throw new ORPCError("CONFLICT", { message: "The file changed since it was opened." });
        throw error;
      }
    }),

  /** The commits that changed an entry, when the working folder is in a git repository. */
  history: protectedProcedure
    .input(z.object({ path: folderPathSchema }))
    .output(folderHistorySchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.history(hub.api, input.path));
    }),

  /** The files Bots handed over in their Bot Chats, newest first. */
  handedOver: protectedProcedure.output(handedOverSchema).handler(async ({ context }) => {
    return handedOver(await context.hermes());
  }),

  /**
   * A resumable upload: `start` names where the file lands and its size, `chunk` sends the bytes in
   * order (a refusal's `offset` says where the server stands after a dropped connection),
   * `progress` asks the same, `finish` puts the file in its folder and `cancel` drops it.
   */
  upload: {
    start: protectedProcedure
      .input(
        z.object({
          parent: folderPathSchema,
          name: entryNameSchema,
          size: z.number().int().min(0).max(UPLOAD_MAX_BYTES),
        }),
      )
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        return inFolder(() =>
          folder.startUpload(hub.api, join(input.parent, input.name), input.size),
        );
      }),

    progress: protectedProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        return inFolder(() => folder.uploadProgress(hub.api, input.id));
      }),

    chunk: protectedProcedure
      .input(
        z.object({
          id: uploadIdSchema,
          offset: z.number().int().min(0).max(UPLOAD_MAX_BYTES),
          bytes: z.file().max(UPLOAD_CHUNK_BYTES),
        }),
      )
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        const bytes = new Uint8Array(await input.bytes.arrayBuffer());
        return inFolder(() => folder.uploadChunk(hub.api, input.id, input.offset, bytes));
      }),

    finish: protectedProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(folderEntrySchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        return inFolder(() => folder.finishUpload(hub.api, input.id));
      }),

    cancel: protectedProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(z.object({ ok: z.boolean() }))
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        await inFolder(() => folder.cancelUpload(hub.api, input.id));
        return { ok: true };
      }),
  },

  /**
   * A picture a Bot's step produced or a person attached, read from where Hermes keeps such files
   * (`readImage` refuses every other path).
   */
  image: protectedProcedure
    .input(imageInputSchema)
    .output(z.instanceof(File))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      try {
        const image = await readImage(
          hub.install,
          companyBot(hub, input.botId).workspace,
          input.path,
        );
        return new File([image.bytes], image.name, { type: image.mime });
      } catch (error) {
        if (error instanceof ImageRefused)
          throw new ORPCError("NOT_FOUND", { message: "No such picture." });
        throw error;
      }
    }),

  /**
   * The file a reply's preview line names: a page's text to draw in a closed frame, or any other
   * file to hand over. A relative name is read from the Bot's working folder.
   */
  preview: protectedProcedure
    .input(imageInputSchema)
    .output(previewSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const preview = await found("No such file.", () =>
        deliverables.readPreview(hub.install, companyBot(hub, input.botId).workspace, input.path),
      );
      if (preview.kind === "file") return preview;
      return {
        ...preview,
        version: pageVersion(preview.text),
        css: await pageStyles(preview.text),
      };
    }),

  /**
   * A file a Bot's reply handed over, as a download: always `application/octet-stream`, so a page
   * or picture a Bot wrote never opens as this app's own content (`readDeliverable` refuses every
   * path it would not have listed).
   */
  deliverable: protectedProcedure
    .input(imageInputSchema)
    .output(z.instanceof(File))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const file = await found("No such file.", () =>
        deliverables.readDeliverable(
          hub.install,
          companyBot(hub, input.botId).workspace,
          input.path,
        ),
      );
      return new File([file.bytes], file.name, { type: "application/octet-stream" });
    }),

  /**
   * A file a person sent with a message, read from where Hermes staged it (`readAttachment` refuses
   * every other path), as a download typed `application/octet-stream` like `deliverable`.
   */
  attachment: protectedProcedure
    .input(imageInputSchema)
    .output(z.instanceof(File))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const file = await found("No such file.", () =>
        deliverables.readAttachment(
          hub.install,
          companyBot(hub, input.botId).workspace,
          input.path,
        ),
      );
      return new File([file.bytes], file.name, { type: "application/octet-stream" });
    }),

  /**
   * A voice note to play in the chat, the person's or one a Bot's reply handed over, typed as the
   * recording it is (`readRecording` refuses anything else), so nothing plays or opens as this
   * app's own content.
   */
  audio: protectedProcedure
    .input(imageInputSchema)
    .output(z.instanceof(File))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const file = await found("No such recording.", () =>
        deliverables.readRecording(hub.install, companyBot(hub, input.botId).workspace, input.path),
      );
      return new File([file.bytes], file.name, { type: file.type });
    }),
};

const isMissing = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/** Runs a read of a Bot's file; a path the reader refused, or one that is gone, is NOT_FOUND. */
async function found<T>(message: string, read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof deliverables.DeliverableRefused || isMissing(error))
      throw new ORPCError("NOT_FOUND", { message });
    throw error;
  }
}
