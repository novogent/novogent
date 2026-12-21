import { createHash, randomUUID } from "node:crypto";

import type { BotConnection } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { uploadSchema, type Upload } from "../schemas/chat";
import { topicIdSchema } from "../schemas/topics";
import { BindingError } from "../company/bindings";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
// The encoded chunk and its envelope must fit in one peer frame.
export const CHUNK_BYTES = 384 * 1024;
export const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

const metadata = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[^\\/\0]+$/),
  mime: z
    .string()
    .max(255)
    .regex(/^[\x20-\x7e]*$/),
  topic: topicIdSchema.nullable(),
});
type Metadata = z.infer<typeof metadata>;

export async function stageAttachment(
  bot: BotConnection,
  bytes: Uint8Array,
  { name, mime, topic }: Metadata,
  kept: string | null,
): Promise<Upload> {
  const placed = kept ? await bot.attachInPlace(kept, topic) : null;
  if (IMAGE_MIMES.has(mime)) {
    const image = await bot.attachImage(bytes, name, topic);
    return { kind: "image", ...image, ref: placed?.refText ?? null };
  }
  const file = placed ?? (await bot.attachFile(bytes, name, mime, topic));
  return { kind: "file", ref: file.refText, name: file.name };
}

const start = metadata.extend({
  op: z.literal("open"),
  size: z.int().positive().max(MAX_UPLOAD_BYTES),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
export const transfer = z.strictObject({ id: z.uuid() });
export const chunkText = z
  .string()
  .min(1)
  .max((CHUNK_BYTES / 3) * 4);
const parts = [
  transfer.extend({ op: z.literal("append"), offset: z.int().nonnegative(), data: chunkText }),
  transfer.extend({ op: z.literal("commit") }),
  transfer.extend({ op: z.literal("discard") }),
] as const;
export const transferCommand = <T extends z.ZodObject>(header: T) =>
  z.discriminatedUnion("op", [header, ...parts]);
export const attachmentCommand = transferCommand(start);
export const attachmentReceipt = transfer.extend({
  offset: z.int().nonnegative(),
  upload: uploadSchema.nullable(),
});
type Command = z.infer<typeof attachmentCommand>;
type Receipt = z.infer<typeof attachmentReceipt>;

type Part = z.infer<(typeof parts)[number]>;
interface Header {
  op: "open";
  size: number;
  hash: string;
}
interface Pending<T> {
  source: string;
  header: T;
  chunks: Buffer[];
  offset: number;
  timer: NodeJS.Timeout;
}

/** Nothing reaches Hermes until all chunks from the original connection have been verified. */
export class Transfers<T extends Header> {
  private readonly pending = new Map<string, Pending<T>>();

  async receive<R>(
    source: string,
    command: T | Part,
    commit: (bytes: Buffer, header: T) => Promise<R>,
  ): Promise<{ id: string; offset: number; upload: R | null }> {
    if (command.op === "open") {
      if (this.pending.size >= 4) throw new ORPCError("TOO_MANY_REQUESTS");
      const id = randomUUID();
      const timer = setTimeout(() => this.pending.delete(id), 120_000).unref();
      this.pending.set(id, { source, header: command, offset: 0, chunks: [], timer });
      return { id, offset: 0, upload: null };
    }
    const { id } = command;
    const pending = this.pending.get(id);
    if (!pending || pending.source !== source) throw new ORPCError("CONFLICT");
    const { offset, header, chunks, timer } = pending;
    if (command.op === "append") {
      const chunk = Buffer.from(command.data, "base64");
      if (
        chunk.toString("base64") !== command.data ||
        command.offset !== offset ||
        chunk.length !== Math.min(header.size - offset, CHUNK_BYTES) ||
        !chunk.length
      )
        throw new ORPCError("CONFLICT");
      chunks.push(chunk);
      pending.offset += chunk.length;
      return { id, offset: pending.offset, upload: null };
    }
    this.pending.delete(id);
    clearTimeout(timer);
    if (command.op === "discard") return { id, offset, upload: null };
    if (offset !== header.size) throw new ORPCError("CONFLICT");
    const bytes = Buffer.concat(chunks);
    if (digest(bytes) !== header.hash) throw new ORPCError("CONFLICT");
    return { id, offset, upload: await commit(bytes, header) };
  }
}

export class Attachments {
  private readonly transfers = new Transfers<z.infer<typeof start>>();
  receive(source: string, command: Command, resolve: () => BotConnection): Promise<Receipt> {
    return this.transfers.receive(source, command, (bytes, header) =>
      stageAttachment(resolve(), bytes, header, null),
    );
  }
}

export async function transferAttachment(
  bytes: Uint8Array,
  fields: Metadata,
  send: (command: Command) => Promise<Receipt>,
): Promise<Upload> {
  const result = await transferBytes(bytes, fields, send);
  if ((result.kind === "image") !== IMAGE_MIMES.has(fields.mime))
    throw new BindingError("mismatch");
  return result;
}

export async function transferBytes<T extends object, R>(
  bytes: Uint8Array,
  fields: T,
  send: (command: (T & Header) | Part) => Promise<{ id: string; offset: number; upload: R | null }>,
): Promise<R> {
  const opened = await send({ ...fields, op: "open", size: bytes.length, hash: digest(bytes) });
  const { id } = opened;
  try {
    if (opened.offset !== 0 || opened.upload) throw new BindingError("mismatch");
    for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
      const chunk = bytes.subarray(offset, offset + CHUNK_BYTES);
      const data = Buffer.from(chunk).toString("base64");
      const reply = await send({ op: "append", id, offset, data });
      if (reply.id !== id || reply.offset !== offset + chunk.length || reply.upload)
        throw new BindingError("mismatch");
    }
    const done = await send({ op: "commit", id });
    if (done.id !== id || done.offset !== bytes.length || !done.upload)
      throw new BindingError("mismatch");
    return done.upload;
  } catch (error) {
    await send({ op: "discard", id }).catch(() => undefined);
    throw error;
  }
}
