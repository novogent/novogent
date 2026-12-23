import type { HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { streamFrom } from "../live/stream";
import { MAX_RECORDING_BYTES } from "../schemas/voice";
import { LIVE_CLOSE as CLOSE } from "../schemas/computer";
import {
  blocks,
  MediaBuffer,
  type MediaView,
  type MediaPort,
  type MediaInput,
  type MediaOutput,
  type MediaSink,
} from "./media";
import { voicePort } from "./voice-port";
import { screenPort } from "./screen-port";

export async function mediaPort(
  hub: HermesHub,
  profile: string,
  view: MediaView,
  sink: MediaSink,
  signal: AbortSignal,
): Promise<MediaPort> {
  signal.throwIfAborted();
  const bot = hub.bot(profile);
  let closed = false;
  const active = () => !closed && !signal.aborted && hub.isCurrent(bot);
  const guarded: MediaSink = {
    send: (frame) => {
      if (active()) sink.send(frame);
      else if (!closed) sink.end(CLOSE.dropped);
    },
    end: (code) => {
      if (!closed) sink.end(code);
    },
  };
  const port =
    view.kind === "voice"
      ? voicePort(hub, profile, guarded, view.words)
      : await screenPort(hub, profile, view, guarded, signal);
  const close = (clean: boolean) => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", stop);
    port.close(clean);
  };
  const stop = () => close(false);
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, { once: true });
  return {
    write: (message) => {
      if (!active()) return sink.end(CLOSE.dropped);
      port.write(message);
    },
    close,
  };
}

interface Incoming {
  source: string;
  next: number;
  accept: (frame: MediaInput) => void;
}

/** One stream per authenticated operation. Input never opens a new stream or chooses a viewer. */
export class MediaHost {
  private readonly active = new Map<string, Incoming>();
  write(source: string, channel: string, index: number, frame: MediaInput) {
    const found = this.active.get(channel);
    if (!found || found.source !== source || found.next !== index) throw new ORPCError("CONFLICT");
    found.next++;
    found.accept(frame);
  }
  async *open(
    hub: HermesHub,
    profile: string,
    source: string,
    channel: string,
    view: MediaView,
    signal: AbortSignal,
  ): AsyncGenerator<MediaOutput> {
    const buffer = new MediaBuffer(1 << 20);
    let queued = 0;
    let port: MediaPort | undefined;
    let ended = false;
    if (this.active.has(channel)) throw new ORPCError("CONFLICT");
    try {
      const frames = streamFrom<MediaOutput>((emit) => {
        const end = (code: number) => {
          if (ended) return;
          ended = true;
          emit({ kind: "closed", code });
        };
        const send: MediaSink["send"] = (frame) => {
          if (ended || signal.aborted) return;
          if (frame instanceof Uint8Array) {
            if (queued + frame.byteLength > MAX_RECORDING_BYTES) return end(CLOSE.dropped);
            for (const part of blocks(frame)) {
              queued += part.data.length;
              emit(part);
            }
          } else emit({ kind: "voice", message: frame });
        };
        const accept = (frame: MediaInput) => {
          if (!port || ended || signal.aborted) throw new ORPCError("CONFLICT");
          if (frame.kind === "bytes") {
            const bytes = buffer.accept(frame);
            if (bytes) port.write(bytes);
            return;
          }
          if (frame.kind === "close") {
            port.close(frame.clean);
            return end(1000);
          }
          buffer.boundary();
          if (view.kind !== "voice") throw new ORPCError("BAD_REQUEST");
          port.write(frame.message);
        };
        this.active.set(channel, { source, next: 0, accept });
        void mediaPort(hub, profile, view, { send, end }, signal).then(
          (opened) => {
            if (signal.aborted || ended) return opened.close(false);
            port = opened;
            emit({ kind: "ready" });
          },
          () => end(CLOSE.dropped),
        );
        return () => {
          ended = true;
          port?.close(false);
        };
      }, signal);
      for await (const frame of frames) {
        if (frame.kind === "bytes") queued -= frame.data.length;
        yield frame;
        if (frame.kind === "closed") return;
      }
    } finally {
      this.active.delete(channel);
    }
  }
}
