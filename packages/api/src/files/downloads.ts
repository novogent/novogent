import { BOT_FILE_MAX_BYTES } from "../schemas/bots";
import { isPortrait } from "../schemas/picture";
import { isAbsolute, join } from "node:path";
import { isFolderPath } from "../schemas/folder-path";
import { randomUUID } from "node:crypto";
import { stat } from "node:fs/promises";

import {
  deliverables,
  ImageRefused,
  MAX_IMAGE_BYTES,
  profiles,
  readImage,
  readRosterProfile,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { BindingError } from "../company/bindings";
import { readUserText, toHistoryItems } from "../live/mapping";
import { deliverableSchema, type Upload } from "../schemas/chat";
import { CHUNK_BYTES, chunkText, digest } from "./attachments";

const published = deliverableSchema
  .omit({ folderPath: true })
  .extend({ path: z.uuid(), at: z.int().nullable() });
const handed = z.array(published);
export const fileDoor = z.enum(["image", "attachment", "deliverable", "audio", "preview"]);
export type FileDoor = z.infer<typeof fileDoor>;
export const fileQuery = z.discriminatedUnion("door", [
  z.strictObject({ door: z.literal("handed") }),
  z.strictObject({ door: z.literal("portrait") }),
  z.strictObject({ door: z.literal("archive") }),
  z.strictObject({ door: fileDoor, path: z.string().min(1).max(4096) }),
]);
export type FileQuery = z.infer<typeof fileQuery>;
export const dataChunk = z.strictObject({ offset: z.int().nonnegative(), data: chunkText });
export const fileSummary = z.strictObject({
  size: z.int().nonnegative().max(Math.max(BOT_FILE_MAX_BYTES, deliverables.MAX_DELIVERABLE_BYTES)),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  name: z.string().max(512),
  type: z.enum([
    "handed",
    "portrait",
    "archive",
    "image",
    "audio",
    "attachment",
    "deliverable",
    "page",
    "file",
    "missing",
  ]),
  mime: z.string().max(128),
});

export async function offers(hub: HermesHub, bot: BotConnection) {
  // Listing the Files page must not start a conversation.
  const chat = (await readRosterProfile(bot))?.canonical_session;
  if (!chat) return [];
  const session = chat.resolved_id ?? chat.id;
  const page = await bot.transcript(session, { limit: 300 });
  const found = new Map<string, deliverables.Deliverable & { at: number | null }>();
  for (const item of page.rows.flatMap(toHistoryItems)) {
    if (item.kind !== "message" || item.role !== "assistant") continue;
    const { files } = await deliverables.findDeliverables(hub.install, bot, item.text);
    for (const file of files) {
      const at = item.at === null ? null : Math.round(item.at * 1000);
      if ((found.get(file.path)?.at ?? -1) <= (at ?? 0)) found.set(file.path, { ...file, at });
    }
  }
  return [...found.values()];
}

function stagedPath(bot: BotConnection, path: string) {
  if (isAbsolute(path)) return path;
  return bot.workspace && path.startsWith(".hermes/attachments/") && isFolderPath(path)
    ? join(bot.workspace, path)
    : null;
}

export async function readOffered(
  hub: HermesHub,
  bot: BotConnection,
  door: FileDoor,
  path: string,
) {
  switch (door) {
    case "preview":
      return deliverables.readPreview(hub.install, bot, path);
    case "image":
      return { kind: door, ...(await readImage(hub.install, bot, path)) } as const;
    case "audio": {
      const file = await deliverables.readRecording(hub.install, bot, path);
      return { kind: door, bytes: file.bytes, name: file.name, mime: file.type } as const;
    }
    case "deliverable":
    case "attachment": {
      const read =
        door === "deliverable" ? deliverables.readDeliverable : deliverables.readAttachment;
      const named = door === "attachment" ? stagedPath(bot, path) : path;
      if (!named) throw new deliverables.DeliverableRefused("no staged file");
      return {
        kind: door,
        ...(await read(hub.install, bot, named)),
        mime: "application/octet-stream",
      } as const;
    }
  }
}

export const refused = (error: unknown) =>
  error instanceof ImageRefused ||
  error instanceof deliverables.DeliverableRefused ||
  (error instanceof Error && "code" in error && error.code === "ENOENT");

async function revision(path: string) {
  const file = await stat(path, { bigint: true });
  return [file.dev, file.ino, file.size, file.ctimeNs].join(":");
}

interface Grant {
  source: string;
  path: string;
  version: string;
  door: "deliverable" | "attachment" | "image";
}

function body(
  type: z.infer<typeof fileSummary>["type"],
  name = "",
  bytes: Uint8Array = new Uint8Array(),
  mime = "",
) {
  return { summary: { type, name, size: bytes.length, hash: digest(bytes), mime }, bytes };
}

/** A profile portrait has a fixed Hermes asset name. Other files require a recipient grant. */
export class OfferedFiles {
  private readonly grants = new Map<string, Grant>();

  private remember(key: string, grant: Grant) {
    this.grants.set(key, grant);
    if (this.grants.size > 4096) {
      const oldest = this.grants.keys().next().value;
      if (oldest) this.grants.delete(oldest);
    }
  }

  async staged(source: string, upload: Upload, bot: BotConnection) {
    const path =
      upload.kind === "image" ? upload.path : readUserText(upload.ref).attachments[0]?.path;
    const named = path && stagedPath(bot, path);
    if (!named) return;
    const version = await revision(named).catch(() => null);
    if (version)
      this.remember(JSON.stringify([source, path]), {
        source,
        path: named,
        version,
        door: upload.kind === "image" ? "image" : "attachment",
      });
  }

  async read(hub: HermesHub, bot: BotConnection, source: string, query: FileQuery) {
    if (query.door === "archive") {
      const bytes = await profiles.exportProfile(hub, bot.profile);
      if (bytes.length > BOT_FILE_MAX_BYTES) throw new BindingError("unsupported");
      return body("archive", "", bytes, "application/gzip");
    }
    if (query.door === "portrait") {
      const image = await profiles.readProfileImage(hub, bot.profile);
      return image && isPortrait(image.data)
        ? body("portrait", "", image.bytes, image.type)
        : body("missing");
    }
    if (query.door === "handed") {
      const listed: z.infer<typeof handed> = [];
      for (const { path, name, kind, size, at } of await offers(hub, bot)) {
        const version = await revision(path).catch(() => null);
        if (!version) continue;
        const id = randomUUID();
        this.remember(id, { source, path, version, door: "deliverable" });
        listed.push({ name, kind, size, at, path: id });
      }
      return body("handed", "", Buffer.from(JSON.stringify(listed)));
    }
    const grant =
      this.grants.get(query.path) ?? this.grants.get(JSON.stringify([source, query.path]));
    if (
      !grant ||
      grant.source !== source ||
      (grant.door !== query.door &&
        !(
          (grant.door === "deliverable" && ["image", "audio", "preview"].includes(query.door)) ||
          (grant.door === "attachment" && ["audio", "image"].includes(query.door))
        ))
    )
      return body("missing");
    try {
      if ((await revision(grant.path)) !== grant.version) return body("missing");
      const file = await readOffered(hub, bot, query.door, grant.path);
      if ((await revision(grant.path)) !== grant.version) return body("missing");
      if (file.kind === "page") return body("page", file.name, Buffer.from(file.text));
      if (file.kind === "file")
        return body(
          "file",
          file.file.name,
          Buffer.from(
            JSON.stringify({
              kind: file.file.kind,
              path: query.path,
              size: file.file.size,
              name: file.file.name,
            }),
          ),
        );
      return body(file.kind, file.name, file.bytes, file.mime);
    } catch (error) {
      if (refused(error)) return body("missing");
      throw error;
    }
  }
}

export function* chunks(bytes: Uint8Array) {
  for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
    yield {
      offset,
      data: Buffer.from(bytes.subarray(offset, offset + CHUNK_BYTES)).toString("base64"),
    };
  }
}

export class Download {
  constructor(private readonly archive = false) {}
  private readonly parts: Buffer[] = [];
  private size = 0;
  append(part: z.infer<typeof dataChunk>) {
    const bytes = Buffer.from(part.data, "base64");
    if (
      part.offset !== this.size ||
      bytes.toString("base64") !== part.data ||
      bytes.length === 0 ||
      this.size + bytes.length >
        (this.archive ? BOT_FILE_MAX_BYTES : deliverables.MAX_DELIVERABLE_BYTES) ||
      this.size % CHUNK_BYTES !== 0
    )
      throw new BindingError("mismatch");
    this.parts.push(bytes);
    this.size += bytes.length;
  }
  finish(query: FileQuery, receipt: z.infer<typeof fileSummary>) {
    const bytes = Buffer.concat(this.parts);
    if (this.size !== receipt.size || digest(bytes) !== receipt.hash)
      throw new BindingError("mismatch");
    const { type, name, mime } = receipt;
    if (type === "missing") throw new deliverables.DeliverableRefused("no matching grant");
    if (type === "archive" || query.door === "archive") {
      if (
        !this.archive ||
        query.door !== "archive" ||
        type !== "archive" ||
        mime !== "application/gzip" ||
        bytes[0] !== 0x1f ||
        bytes[1] !== 0x8b
      )
        throw new BindingError("mismatch");
      return { kind: type, bytes: new Uint8Array(bytes), mime } as const;
    }
    if (type === "portrait") {
      if (
        query.door !== "portrait" ||
        !isPortrait(`data:${mime};base64,${bytes.toString("base64")}`)
      )
        throw new BindingError("mismatch");
      return { kind: type, bytes: new Uint8Array(bytes), mime } as const;
    }
    if (query.door === "handed" && type === "handed")
      return { kind: type, files: handed.parse(JSON.parse(bytes.toString())) } as const;
    if (query.door === "preview" && type === "page")
      return { kind: type, text: bytes.toString(), name } as const;
    if (query.door === "preview" && type === "file") {
      const file = deliverableSchema.omit({ folderPath: true }).parse(JSON.parse(bytes.toString()));
      if (file.path !== query.path) throw new BindingError("mismatch");
      return { kind: type, file } as const;
    }
    if (
      type !== query.door ||
      type === "handed" ||
      (type === "image" &&
        (bytes.length > MAX_IMAGE_BYTES ||
          !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(mime))) ||
      (type === "audio" && deliverables.audioType(name) !== mime) ||
      ((type === "attachment" || type === "deliverable") && mime !== "application/octet-stream")
    )
      throw new BindingError("mismatch");
    return { kind: type, bytes: new Uint8Array(bytes), name, mime } as const;
  }
}
