import { LIVE_CLOSE } from "@novogent/api/schemas/computer";
import {
  LIVE_START,
  liveAfterClose,
  retryAfter,
  RfbClient,
  type Inflater,
  type LiveState,
  type RfbDraw,
} from "@novogent/core";

import { SERVER_URL } from "@/lib/server-url";

/**
 * The live view's plumbing on the web: the relay socket to the server, the RFB session over it,
 * and drawing onto a canvas. Reconnects by itself while the computer is on, after the pause the
 * shared live model gives.
 */

/** This page's key for its live views; the server ties a take over to it. */
export const PAGE_VIEWER = (() => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
})();

function relayUrl(botId: string): string {
  const base = new URL(SERVER_URL);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = `${base.pathname.replace(/\/$/, "")}/screen/${encodeURIComponent(botId)}`;
  base.search = new URLSearchParams({ viewer: PAGE_VIEWER }).toString();
  return base.toString();
}

/** One Tight zlib stream on the browser's own inflater. */
function browserInflater(): Inflater {
  let writer: WritableStreamDefaultWriter<BufferSource> | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let spare = new Uint8Array();
  const open = () => {
    const stream = new DecompressionStream("deflate");
    writer = stream.writable.getWriter();
    reader = stream.readable.getReader();
    spare = new Uint8Array();
  };
  return {
    async inflate(data, size) {
      if (!writer || !reader) open();
      const read = reader;
      void writer?.write(new Uint8Array(data));
      let out = spare;
      while (out.length < size && read) {
        const { value, done } = await read.read();
        if (done || !value) break;
        const joined = new Uint8Array(out.length + value.length);
        joined.set(out);
        joined.set(value, out.length);
        out = joined;
      }
      spare = out.subarray(size);
      return out.subarray(0, size);
    },
    reset() {
      void writer?.abort().catch(() => undefined);
      writer = null;
      reader = null;
      spare = new Uint8Array();
    },
  };
}

/** Draws the session's operations onto a canvas, in order. */
function canvasPainter(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { alpha: false });
  return async (op: RfbDraw) => {
    if (!context || op.width === 0 || op.height === 0) return;
    switch (op.kind) {
      case "pixels":
        context.putImageData(
          new ImageData(new Uint8ClampedArray(op.rgba), op.width, op.height),
          op.x,
          op.y,
        );
        return;
      case "fill": {
        const image = new ImageData(op.width, op.height);
        const word =
          0xff000000 | ((op.rgb & 0xff) << 16) | (op.rgb & 0xff00) | ((op.rgb >> 16) & 0xff);
        new Uint32Array(image.data.buffer).fill(word);
        context.putImageData(image, op.x, op.y);
        return;
      }
      case "copy":
        context.drawImage(
          canvas,
          op.fromX,
          op.fromY,
          op.width,
          op.height,
          op.x,
          op.y,
          op.width,
          op.height,
        );
        return;
      case "jpeg": {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(op.data)], { type: "image/jpeg" }),
        );
        context.drawImage(bitmap, op.x, op.y, op.width, op.height);
        bitmap.close();
        return;
      }
    }
  };
}

export interface ScreenStream {
  /** The current session, for pointer, keys and pasting; null while not connected. */
  readonly session: RfbClient | null;
  stop(): void;
}

/**
 * Keeps a live view of `botId` on `canvas` until stopped: connects, draws, and after a drop
 * connects again. `onState` hears every change, `onSize` the screen's size in pixels.
 */
export function openScreenStream(options: {
  botId: string;
  canvas: HTMLCanvasElement;
  onState: (state: LiveState) => void;
  onSize: (size: { width: number; height: number }) => void;
}): ScreenStream {
  const { botId, canvas, onState, onSize } = options;
  let state: LiveState = LIVE_START;
  let socket: WebSocket | null = null;
  let session: RfbClient | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const paint = canvasPainter(canvas);

  const set = (next: LiveState) => {
    state = next;
    onState(next);
  };
  const resize = (size: { width: number; height: number }) => {
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    onSize(size);
  };

  const connect = () => {
    if (stopped) return;
    const open = new WebSocket(relayUrl(botId));
    open.binaryType = "arraybuffer";
    socket = open;
    const client = new RfbClient(
      {
        send: (bytes) => {
          if (open.readyState === WebSocket.OPEN) open.send(bytes);
        },
        ready: (screen) => {
          resize(screen);
          set({ phase: "live" });
        },
        resize,
        draw: paint,
        // Not a clean close: that would hand the computer back while this page may still hold it.
        failed: () => {
          if (open.readyState === WebSocket.OPEN) open.close(LIVE_CLOSE.dropped);
        },
      },
      { inflater: () => browserInflater(), quality: 6, compression: 2 },
    );
    session = client;
    open.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) client.receive(new Uint8Array(event.data));
    };
    open.onclose = (event) => {
      client.close();
      // A socket this view already replaced says nothing about the current one.
      if (socket !== open || stopped) return;
      socket = null;
      session = null;
      const next = liveAfterClose(state, event.code);
      set(next);
      const wait = retryAfter(next);
      if (wait !== null) timer = setTimeout(connect, wait);
    };
  };

  set(LIVE_START);
  connect();

  return {
    get session() {
      return state.phase === "live" ? session : null;
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      session?.close();
      // A clean close: Hermes hands the computer back if this view still held it.
      socket?.close(1000);
      socket = null;
      session = null;
    },
  };
}
