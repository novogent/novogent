import { z } from "zod";

import { CHUNK_BYTES, chunkText } from "../files/attachments";
import { viewerKeySchema } from "../schemas/computer";
import {
  speechWordsSchema,
  voiceSocketInSchema,
  voiceSocketOutSchema,
  type VoiceSocketIn,
  type VoiceSocketOut,
} from "../schemas/voice";
import { BindingError } from "./bindings";

const owner = z.string().regex(/^[a-f0-9]{64}$/);
export const mediaView = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("screen"), owner, viewer: viewerKeySchema }),
  z.strictObject({ kind: z.literal("voice"), owner, words: speechWordsSchema }),
]);
export type MediaView = z.infer<typeof mediaView>;

export interface MediaPort {
  write(message: VoiceSocketIn | Uint8Array): void;
  close(clean: boolean): void;
}
export interface MediaSink {
  send(frame: VoiceSocketOut | Uint8Array): void;
  end(code: number): void;
}

export const MEDIA_BACKLOG = 4 << 20;
const block = z.strictObject({ kind: z.literal("bytes"), data: chunkText, last: z.boolean() });
export const mediaInput = z.discriminatedUnion("kind", [
  block,
  z.strictObject({ kind: z.literal("voice"), message: voiceSocketInSchema }),
  z.strictObject({ kind: z.literal("close"), clean: z.boolean() }),
]);
export const mediaOutput = z.discriminatedUnion("kind", [
  block,
  z.strictObject({ kind: z.literal("voice"), message: voiceSocketOutSchema }),
  z.strictObject({ kind: z.literal("ready") }),
  z.strictObject({ kind: z.literal("closed"), code: z.int().min(1000).max(4999) }),
]);
export type MediaInput = z.infer<typeof mediaInput>;
export type MediaOutput = z.infer<typeof mediaOutput>;

export function* blocks(bytes: Uint8Array): Generator<z.infer<typeof block>> {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset < buffer.length; offset += CHUNK_BYTES) {
    const end = offset + CHUNK_BYTES;
    yield {
      kind: "bytes",
      data: buffer.subarray(offset, end).toString("base64"),
      last: end >= buffer.length,
    };
  }
}

// Preserve WebSocket message boundaries. In particular a voice clip is decoded as one recording.
export class MediaBuffer {
  private parts: Buffer[] = [];
  private size = 0;
  constructor(private readonly limit: number) {}
  accept(part: z.infer<typeof block>) {
    const bytes = Buffer.from(part.data, "base64");
    this.size += bytes.length;
    if (
      bytes.toString("base64") !== part.data ||
      (!part.last && bytes.length !== CHUNK_BYTES) ||
      this.size > this.limit
    )
      throw new BindingError("mismatch");
    this.parts.push(bytes);
    if (!part.last) return null;
    const value = this.parts.length === 1 ? bytes : Buffer.concat(this.parts);
    this.size = 0;
    this.parts = [];
    return value;
  }
  boundary() {
    if (this.size) throw new BindingError("mismatch");
  }
}
