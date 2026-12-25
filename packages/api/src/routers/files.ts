import { drawSlides } from "../documents/slides";
import { companyBot } from "../company/identity";
import { BindingError } from "../company/bindings";
import { directoryParts, type CompanySource } from "../company/installations";
import type { Access } from "../access/access";
import { offeredNow, offers, readOffered, refused, type FileDoor } from "../files/downloads";
import { chatPlace, FileSeal, noSuchFile, openFileRef } from "../files/refs";
import { heldVersions } from "../files/versions";
import { uploadName } from "../files/upload-names";
import { BOT_CHAT, readConversations } from "@novogent/auth/conversations";
import { folder } from "@novogent/hermes";
import { eventIterator, ORPCError } from "@orpc/server";
import { z } from "zod";

import { pageStyles, pageVersion } from "../company/page-styles";
import { personProcedure, protectedProcedure } from "../index";
import { DRAWN_MAX_BYTES, SENT_MAX_BYTES, slidesViewSchema } from "../schemas/documents";
import { categoryExtensions } from "../schemas/file-kinds";
import type { HeldVersions } from "../schemas/file-versions";
import {
  archiveInputSchema,
  archiveMeasureSchema,
  ATTACHMENTS_FOLDER,
  chatFileSchema,
  entryNameSchema,
  fileNowSchema,
  findInputSchema,
  foundFilesSchema,
  folderEntrySchema,
  folderHistorySchema,
  folderListingSchema,
  folderPathSchema,
  folderSearchSchema,
  handedOverSchema,
  openChatFileSchema,
  pageFileSchema,
  previewSchema,
  TEXT_SAVE_MAX,
  unpackEventSchema,
  textFileSchema,
  textVersionSchema,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_MAX_BYTES,
  uploadIdSchema,
  uploadProgressSchema,
  type HandedOver,
} from "../schemas/files";

/** Hermes's folder refusals as the errors a client words; anything else is a failure. */
export async function inFolder<T>(run: () => Promise<T>): Promise<T> {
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

/** Whoever browses the folder uploads anywhere; whoever gives a Bot work, the files of that work. */
export function requireUploader(access: Access): void {
  if (!access.allows("files") && access.bots("assign").size === 0)
    throw new ORPCError("FORBIDDEN", { message: "You give no Bot work." });
}

const join = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

/** The files the Bots handed the caller in their main conversations, never in anybody else's. */
async function handedOver(
  context: CompanySource & { access: Access },
  signal?: AbortSignal,
): Promise<HandedOver> {
  const { access } = context;
  const { person } = access;
  const held = person ? await readConversations(context.db, person.id) : new Map();
  const parts = await directoryParts(context);
  const files: HandedOver["files"] = [];
  let partial = false;
  await Promise.all(
    parts.map(async ({ source, primary }) => {
      if (!source) {
        partial = true;
        return;
      }
      const { home, bots } = source;
      for (let i = 0; i < bots.length; i += 4) {
        signal?.throwIfAborted();
        await Promise.all(
          bots.slice(i, i + 4).map(async (bot) => {
            const botId = bot.botId;
            const main: string | null = held.get(botId)?.main ?? null;
            if (main === null || !access.may(botId, "message")) return;
            const topic = main === BOT_CHAT ? null : main;
            try {
              const seal = await FileSeal.of(context, botId, chatPlace(topic));
              const held = await heldVersions(context.db, { botId, topic });
              const signed = <F extends { path: string; name: string; at: number | null }>(
                file: F,
              ): F & { versions?: HeldVersions } => ({
                ...file,
                versions: held.get(file.path),
                path: seal.path(file.path, file.at ?? 0, file.name),
              });
              if ("signal" in home) {
                const result = await home.download(bot, { door: "handed", topic }, signal);
                if (result.kind !== "handed") throw new BindingError("mismatch");
                for (const file of result.files) files.push({ ...signed(file), botId });
              } else {
                const found = await offers(home, companyBot(home, botId), topic);
                for (const { folderPath, ...file } of found)
                  files.push({
                    ...signed(file),
                    botId,
                    ...(primary && access.allows("files") && folderPath ? { folderPath } : {}),
                  });
              }
            } catch {
              partial = true;
            }
          }),
        );
      }
    }),
  );
  signal?.throwIfAborted();
  files.sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.botId.localeCompare(b.botId));
  return { files, partial };
}

async function download(
  context: CompanySource & { access: Access },
  { botId, path: address }: z.infer<typeof chatFileSchema>,
  door: FileDoor,
  signal?: AbortSignal,
) {
  const { path, name: _, ...limits } = await openFileRef(context, botId, address);
  try {
    const remote = await context.installations?.remoteBinding(botId);
    if (remote) {
      const file = await remote.home.download(remote.bot, { door, path, ...limits }, signal);
      await remote.verify();
      return file.kind === "file" ? { ...file, file: { ...file.file, path: address } } : file;
    }
    const hub = await context.hermes(botId);
    const file = await readOffered(hub, companyBot(hub, botId), door, path, limits);
    if (file.kind !== "file") return file;
    const { folderPath, ...local } = file.file;
    const browses =
      context.access.allows("files") && folderPath && hub === (await context.hermes());
    return {
      kind: "file",
      file: { ...local, path: address, ...(browses ? { folderPath } : {}) },
    } as const;
  } catch (error) {
    if (refused(error)) throw noSuchFile();
    throw error;
  }
}

function fileProcedure(door: Exclude<FileDoor, "preview">) {
  return protectedProcedure
    .input(chatFileSchema)
    .output(z.instanceof(File))
    .handler(async ({ context, input, signal }) => {
      const file = await download(context, input, door, signal);
      if (file.kind !== door) throw new BindingError("mismatch");
      return new File([file.bytes], file.name, { type: file.mime });
    });
}

/**
 * The folder's own procedures ask for the `files` permission in their policy, which a routine or a
 * card carries for whoever set it; an upload and a path on the server's disk belong to a device.
 */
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
  locate: personProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(z.object({ absolute: z.string() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return { absolute: await inFolder(() => folder.locate(hub.api, input.path)) };
    }),

  /** Counts what a download of the picked entries as one zip would hold, before it starts. */
  measure: protectedProcedure
    .input(archiveInputSchema)
    .output(archiveMeasureSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(() => folder.measureArchive(hub.api, input.paths));
    }),

  /**
   * Unpacks a `.zip` into a new folder of its name beside it, saying how many files are done.
   * Nothing is overwritten, and an archive that is refused or left halfway leaves nothing.
   */
  unpack: personProcedure
    .input(z.object({ path: folderPathSchema.min(1), language: z.string().max(20).default("") }))
    .output(eventIterator(unpackEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const hub = await context.hermes();
      const events = folder.unpackArchive(hub.api, input.path, input.language, signal);
      try {
        for (;;) {
          const next = await inFolder(() => events.next());
          if (next.done) return;
          yield next.value;
        }
      } finally {
        await events.return(undefined);
      }
    }),

  /** What became of a file a person has open: its last change and size, or that it is gone. */
  version: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(fileNowSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      return inFolder(async () => {
        try {
          return { state: "here", ...(await folder.versionOnDisk(hub.api, input.path)) } as const;
        } catch (error) {
          if (error instanceof folder.FolderRefused && error.reason === "missing")
            return { state: "gone" } as const;
          throw error;
        }
      });
    }),

  /** The same for a file a chat named, asked with the address it was opened by. */
  chatVersion: protectedProcedure
    .input(openChatFileSchema)
    .output(fileNowSchema)
    .handler(async ({ context, input: { botId, path: address, door } }) => {
      const { path, name: _, ...limits } = await openFileRef(context, botId, address);
      if (await context.installations?.remoteBinding(botId)) return { state: "unknown" };
      const hub = await context.hermes(botId);
      try {
        return await offeredNow(hub, companyBot(hub, botId), door, path, limits);
      } catch (error) {
        if (refused(error)) throw noSuchFile();
        throw error;
      }
    }),

  /**
   * The slides of a file of the working folder, drawn as a PDF of one page each. A deck that is
   * still being drawn answers `preparing`, and is asked for again.
   */
  slides: protectedProcedure
    .input(z.object({ path: folderPathSchema.min(1) }))
    .output(slidesViewSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const bytes = await inFolder(() => folder.readSmall(hub.api, input.path, DRAWN_MAX_BYTES));
      return drawSlides(context.installation, input.path, bytes);
    }),

  /** The same for a file a chat named, asked with the address it was opened by. */
  chatSlides: protectedProcedure
    .input(openChatFileSchema)
    .output(slidesViewSchema)
    .handler(async ({ context, input: { door, ...input }, signal }) => {
      const file = await download(context, input, door, signal);
      if (file.kind !== door) throw new BindingError("mismatch");
      return drawSlides(context.installation, file.name, file.bytes);
    }),

  /** The same for a file kept with a message or a task, which its reader sends as they hold it. */
  sentSlides: personProcedure
    .input(z.object({ file: z.file().max(SENT_MAX_BYTES) }))
    .output(slidesViewSchema)
    .handler(async ({ context, input: { file } }) =>
      drawSlides(context.installation, file.name, new Uint8Array(await file.arrayBuffer())),
    ),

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

  /**
   * The files Bots handed over in the chats the caller may open, newest first; the place in
   * the working folder only for whoever browses it.
   */
  handedOver: protectedProcedure.output(handedOverSchema).handler(async ({ context, signal }) => {
    const { access } = context;
    const { files, partial } = await handedOver(context, signal);
    return {
      files: files
        .filter(({ botId }) => access.may(botId, "message"))
        .map(({ folderPath, ...file }) =>
          folderPath && access.allows("files") ? { ...file, folderPath } : file,
        ),
      partial,
    };
  }),

  /**
   * A resumable upload: `start` names where the file lands and its size, `chunk` sends the bytes in
   * order (a refusal's `offset` says where the server stands after a dropped connection),
   * `progress` asks the same, `finish` puts the file in its folder and `cancel` drops it. A
   * file given with a task lands in `ATTACHMENTS_FOLDER`, the only place open to a person who does
   * not browse the folder. Only whoever started an upload knows its id.
   */
  upload: {
    start: personProcedure
      .input(
        z.object({
          parent: folderPathSchema,
          name: entryNameSchema,
          size: z.number().int().min(0).max(UPLOAD_MAX_BYTES),
        }),
      )
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const given = input.parent === ATTACHMENTS_FOLDER;
        if (!given && !context.access.allows("files"))
          throw new ORPCError("FORBIDDEN", {
            message: "Only whoever may use the working folder uploads there.",
          });
        const hub = await context.hermes();
        return inFolder(async () => {
          if (given) await folder.makeFolder(hub.api, ATTACHMENTS_FOLDER);
          const name = given ? uploadName(input.name) : input.name;
          return folder.startUpload(hub.api, join(input.parent, name), input.size);
        });
      }),

    progress: personProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const hub = await context.hermes();
        return inFolder(() => folder.uploadProgress(hub.api, input.id));
      }),

    chunk: personProcedure
      .input(
        z.object({
          id: uploadIdSchema,
          offset: z.number().int().min(0).max(UPLOAD_MAX_BYTES),
          bytes: z.file().max(UPLOAD_CHUNK_BYTES),
        }),
      )
      .output(uploadProgressSchema)
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const hub = await context.hermes();
        const bytes = new Uint8Array(await input.bytes.arrayBuffer());
        return inFolder(() => folder.uploadChunk(hub.api, input.id, input.offset, bytes));
      }),

    finish: personProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(folderEntrySchema)
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const hub = await context.hermes();
        return inFolder(() => folder.finishUpload(hub.api, input.id));
      }),

    cancel: personProcedure
      .input(z.object({ id: uploadIdSchema }))
      .output(z.object({ ok: z.boolean() }))
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const hub = await context.hermes();
        await inFolder(() => folder.cancelUpload(hub.api, input.id));
        return { ok: true };
      }),
  },

  image: fileProcedure("image"),
  attachment: fileProcedure("attachment"),
  deliverable: fileProcedure("deliverable"),
  audio: fileProcedure("audio"),
  preview: protectedProcedure
    .input(chatFileSchema)
    .output(previewSchema)
    .handler(async ({ context, input, signal }) => {
      const preview = await download(context, input, "preview", signal);
      if (preview.kind === "file") return preview;
      if (preview.kind !== "page") throw new BindingError("mismatch");
      return {
        ...preview,
        version: pageVersion(preview.text),
        css: await pageStyles(preview.text),
      };
    }),
};
