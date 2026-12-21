import { createHash } from "node:crypto";
import type { BigIntStats } from "node:fs";
import { lstat, open, unlink } from "node:fs/promises";

import type { CaptureRequest } from "@novogent/installer/backup";
import { z } from "zod";

import { chunks, dataChunk, fileSummary } from "../files/downloads";
import { BindingError } from "./bindings";
import type { PeerSession } from "./peer";

export const captureAck = z.strictObject({
  kind: z.literal("captureAck"),
  capture: z.uuid(),
  offset: z.int().positive(),
});
export const captureChunk = z.strictObject({ kind: z.literal("captureChunk"), part: dataChunk });
export const captureEnd = z.strictObject({
  kind: z.literal("capture"),
  size: z.int().positive(),
  hash: fileSummary.shape.hash,
});
type End = z.infer<typeof captureEnd>;
export type CaptureSink = (part: z.infer<typeof dataChunk>) => Promise<number>;

export function matchesCapture(session: PeerSession, request: CaptureRequest) {
  return (
    request.company === session.company &&
    !request.home.primary &&
    request.home.identity === session.installation &&
    request.home.version === session.hermes
  );
}

/** The WebSocket adapter can queue an entire archive. Wait for the company to write each frame. */
export class CaptureStream {
  private active = false;
  private pending?: { connection: string; operation: string; offset: number; ready: () => void };

  acknowledge(connection: string, receipt: z.infer<typeof captureAck>) {
    const pending = this.pending;
    if (
      !pending ||
      pending.connection !== connection ||
      pending.operation !== receipt.capture ||
      pending.offset !== receipt.offset
    )
      throw new BindingError("mismatch");
    this.pending = undefined;
    pending.ready();
  }

  async *send(
    connection: string,
    operation: string,
    sealed: AsyncIterable<Buffer>,
    signal: AbortSignal,
  ): AsyncGenerator<z.infer<typeof captureChunk> | End> {
    if (this.active) throw new BindingError("duplicate");
    signal.throwIfAborted();
    this.active = true;
    const stop = () => this.pending?.ready();
    signal.addEventListener("abort", stop, { once: true });
    const hash = createHash("sha256");
    let offset = 0;
    try {
      for await (const bytes of sealed) {
        hash.update(bytes);
        for (const part of chunks(bytes)) {
          signal.throwIfAborted();
          const next = offset + Buffer.byteLength(part.data, "base64");
          const written = Promise.withResolvers<void>();
          this.pending = { connection, operation, offset: next, ready: written.resolve };
          yield { kind: "captureChunk", part: { data: part.data, offset } };
          await written.promise;
          signal.throwIfAborted();
          offset = next;
        }
      }
      signal.throwIfAborted();
      if (!offset) throw new BindingError("mismatch");
      yield { kind: "capture", size: offset, hash: hash.digest("hex") };
    } finally {
      signal.removeEventListener("abort", stop);
      this.pending = undefined;
      this.active = false;
    }
  }
}

async function sameFile(file: string, created: BigIntStats) {
  const current = await lstat(file, { bigint: true }).catch(() => null);
  return current?.dev === created.dev && current.ino === created.ino;
}

/** The local filename stays on the company server. Commit only after a clean stream end. */
export async function receiveCapture(
  file: string,
  signal: AbortSignal,
  run: (write: CaptureSink) => Promise<End>,
): Promise<void> {
  signal.throwIfAborted();
  const output = await open(file, "wx", 0o600);
  let created: BigIntStats | undefined;
  try {
    created = await output.stat({ bigint: true });
    const hash = createHash("sha256");
    let size = 0;
    const end = await run(async ({ data, offset }) => {
      signal.throwIfAborted();
      const bytes = Buffer.from(data, "base64");
      if (offset !== size || !bytes.length || bytes.toString("base64") !== data)
        throw new BindingError("mismatch");
      await output.writeFile(bytes, { signal });
      hash.update(bytes);
      size += bytes.length;
      return size;
    });
    signal.throwIfAborted();
    if (!size || size !== end.size || hash.digest("hex") !== end.hash)
      throw new BindingError("mismatch");
    await output.sync();
    if ((await output.stat()).size !== size || !(await sameFile(file, created)))
      throw new BindingError("mismatch");
    await output.close();
    signal.throwIfAborted();
  } catch (error) {
    await output.close().catch(() => undefined);
    if (created && (await sameFile(file, created))) await unlink(file);
    throw error;
  }
}
