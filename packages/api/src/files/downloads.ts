import { BOT_FILE_MAX_BYTES } from "../schemas/bots";
import { isPortrait } from "../schemas/picture";
import { isAbsolute, join, sep } from "node:path";
import { isFolderPath } from "../schemas/folder-path";
import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";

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
import { deliverableSchema, type ChatEvent, type HistoryItem, type Upload } from "../schemas/chat";
import type { FileNow } from "../schemas/files";
import { topicIdSchema } from "../schemas/topics";
import { CHUNK_BYTES, chunkText, digest } from "./attachments";

const published = deliverableSchema
  .omit({ folderPath: true })
  .extend({ path: z.uuid(), at: z.int().nullable() });
const handed = z.array(published);
export const fileDoor = z.enum(["image", "attachment", "deliverable", "audio", "preview"]);
export type FileDoor = z.infer<typeof fileDoor>;
export const fileQuery = z.discriminatedUnion("door", [
  z.strictObject({ door: z.literal("handed"), topic: topicIdSchema.nullable() }),
  z.strictObject({ door: z.literal("portrait") }),
  z.strictObject({ door: z.literal("archive") }),
  z.strictObject({
    door: fileDoor,
    path: z.string().min(1).max(4096),
    before: z.int().nonnegative().optional(),
    folder: z.literal(false).optional(),
  }),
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

/** The files the Bot handed over in one conversation: a topic, or the Bot Chat for null. */
export async function offers(hub: HermesHub, bot: BotConnection, topic: string | null) {
  // Listing the Files page must not start a conversation.
  const chat = topic === null ? (await readRosterProfile(bot))?.canonical_session : null;
  const session = topic ?? chat?.resolved_id ?? chat?.id;
  if (!session) return [];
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

/** A file is written before the message that names it is stored, on the same computer's clock. */
const WRITTEN_SLACK_MS = 10_000;

export interface OfferLimits {
  /** Refuses a file written after this (ms): its name may hold another conversation's work now. */
  before?: number;
  /** `false` refuses the working folder, except what people sent there. */
  folder?: false;
}

async function withinLimits(bot: BotConnection, path: string, { before, folder }: OfferLimits) {
  if (before === undefined && folder === undefined) return;
  const named = isAbsolute(path) || !bot.workspace ? path : join(bot.workspace, path);
  if (before !== undefined && (await stat(named)).mtimeMs > before + WRITTEN_SLACK_MS)
    throw new deliverables.DeliverableRefused("written since it was named");
  if (folder === undefined || !bot.workspace) return;
  const [real, root] = await Promise.all([realpath(named), realpath(bot.workspace)]);
  if (isInside(real, root) && !isInside(real, join(root, ".hermes", "attachments")))
    throw new deliverables.DeliverableRefused("the working folder is off in conversations");
}

const isInside = (path: string, folder: string) => path.startsWith(folder + sep);

export async function readOffered(
  hub: HermesHub,
  bot: BotConnection,
  door: FileDoor,
  path: string,
  limits: OfferLimits = {},
) {
  await withinLimits(bot, path, limits);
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
      return {
        kind: door,
        ...(await read(hub.install, bot, path)),
        mime: "application/octet-stream",
      } as const;
    }
  }
}

/** What became of a file a chat named, under the limits its bytes are read with. */
export async function offeredNow(
  hub: HermesHub,
  bot: BotConnection,
  door: "image" | "deliverable" | "attachment",
  path: string,
  { before, folder }: OfferLimits,
): Promise<FileNow> {
  const found = await deliverables.servedVersion(hub.install, bot, door, path);
  if (!found) return { state: "gone" };
  await withinLimits(bot, path, { folder });
  if (before !== undefined && found.at > before + WRITTEN_SLACK_MS) return { state: "closed" };
  return { state: "here", ...found };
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
  door: "deliverable" | "attachment" | "image" | "audio";
}

// vision_analyze also shows the local image path in the step's arguments.
function publicStep<
  T extends Extract<HistoryItem, { kind: "step" }> | Extract<ChatEvent, { type: "step.start" }>,
>(step: T): T {
  if (typeof step.args?.image_url !== "string" || !isAbsolute(step.args.image_url)) return step;
  const { image_url: _, ...args } = step.args;
  return { ...step, args };
}

function body(
  type: z.infer<typeof fileSummary>["type"],
  name = "",
  bytes: Uint8Array = new Uint8Array(),
  mime = "",
) {
  return { summary: { type, name, size: bytes.length, hash: digest(bytes), mime }, bytes };
}

/**
 * The id a company knows a file on this computer by: the same for one path, so what it keeps of the
 * file stays with it, and nothing without a grant for it.
 */
function lastingId(profile: string, path: string, door: Grant["door"]): string {
  const hex = digest(Buffer.from(JSON.stringify([profile, path, door])));
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `8${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

/** A profile portrait has a fixed Hermes asset name. Other files require a recipient grant. */
export class OfferedFiles {
  private readonly grants = new Map<string, Grant>();

  private async issue(
    source: string,
    bot: BotConnection,
    path: string,
    door: Grant["door"],
    key: string = lastingId(bot.profile, path, door),
  ) {
    const version = await revision(path).catch(() => null);
    if (!version) return null;
    // Set anew, so one just named again is the last to be let go.
    this.grants.delete(key);
    this.grants.set(key, { source, path, version, door });
    if (this.grants.size > 4096) {
      const oldest = this.grants.keys().next().value;
      if (oldest) this.grants.delete(oldest);
    }
    return key;
  }

  async staged(source: string, upload: Upload, bot: BotConnection) {
    const path =
      upload.kind === "image" ? upload.path : readUserText(upload.ref).attachments[0]?.path;
    const named = path && stagedPath(bot, path);
    if (!named) return;
    await this.issue(
      source,
      bot,
      named,
      upload.kind === "image" ? "image" : "attachment",
      JSON.stringify([source, path]),
    );
  }

  private async reference(source: string, bot: BotConnection, path: string, door: Grant["door"]) {
    const named =
      door === "image" && bot.workspace && isFolderPath(path)
        ? join(bot.workspace, path)
        : stagedPath(bot, path);
    // Keep an expired card in the transcript without disclosing whether a named path exists.
    return (named && (await this.issue(source, bot, named, door))) ?? randomUUID();
  }

  /** A page a reply draws is named from the working folder, unlike a file it hands over. */
  private page(source: string, bot: BotConnection, path: string) {
    const named = bot.workspace && isFolderPath(path) ? join(bot.workspace, path) : path;
    return this.reference(source, bot, named, "deliverable");
  }

  async history(source: string, bot: BotConnection, items: HistoryItem[]): Promise<HistoryItem[]> {
    return Promise.all(
      items.map(async (item): Promise<HistoryItem> => {
        if (item.kind === "step") {
          const step = publicStep(item);
          return step.image
            ? { ...step, image: await this.reference(source, bot, step.image, "image") }
            : step;
        }
        if (item.kind !== "message" || !(item.attachments || item.files || item.previews))
          return item;
        const message = { ...item };
        if (item.previews) {
          message.previews = await Promise.all(
            item.previews.map(async ({ file, path }) => ({
              file,
              path: await this.page(source, bot, path),
            })),
          );
        }
        if (item.attachments) {
          message.attachments = await Promise.all(
            item.attachments.map(async ({ name, kind, path }) => ({
              name,
              kind,
              path: await this.reference(source, bot, path, kind === "file" ? "attachment" : kind),
            })),
          );
        }
        if (item.files) {
          message.files = await Promise.all(
            item.files.map(async ({ name, kind, size, path }) => ({
              name,
              kind,
              size,
              path: await this.reference(source, bot, path, "deliverable"),
            })),
          );
        }
        return message;
      }),
    );
  }

  async event(source: string, bot: BotConnection, event: ChatEvent): Promise<ChatEvent> {
    if (event.type === "step.start") return publicStep(event);
    if (event.type === "preview")
      return { ...event, path: await this.page(source, bot, event.path) };
    if (event.type !== "step.end" || !event.image) return event;
    return { ...event, image: await this.reference(source, bot, event.image, "image") };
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
      for (const { path, name, kind, size, at } of await offers(hub, bot, query.topic)) {
        const id = await this.issue(source, bot, path, "deliverable");
        if (id) listed.push({ name, kind, size, at, path: id });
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
      const file = await readOffered(hub, bot, query.door, grant.path, query);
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
  complete(receipt: { size: number; hash: string }): Buffer {
    const bytes = Buffer.concat(this.parts);
    if (this.size !== receipt.size || digest(bytes) !== receipt.hash)
      throw new BindingError("mismatch");
    return bytes;
  }
  finish(query: FileQuery, receipt: z.infer<typeof fileSummary>) {
    const bytes = this.complete(receipt);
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
