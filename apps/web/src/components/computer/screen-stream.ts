import {
  openScreenStream as openStream,
  screenPath,
  type Inflater,
  type LiveState,
  type RfbDraw,
  type ScreenStream,
} from "@novogent/core";

import { SERVER_URL } from "@/lib/server-url";

/**
 * The live view's part of the browser: the relay socket to the server, inflating, and drawing onto a
 * canvas.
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
  return `${base.origin}${base.pathname.replace(/\/$/, "")}${screenPath(botId, PAGE_VIEWER)}`;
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

/** Keeps a live view of `botId` on `canvas` until stopped. */
export function openScreenStream(options: {
  botId: string;
  canvas: HTMLCanvasElement;
  onState: (state: LiveState) => void;
  onSize: (size: { width: number; height: number }) => void;
}): ScreenStream {
  const { botId, canvas, onState, onSize } = options;
  return openStream({
    socket: () => new WebSocket(relayUrl(botId)),
    onState,
    onSize: (size) => {
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      onSize(size);
    },
    draw: canvasPainter(canvas),
    rfb: () => ({ inflater: () => browserInflater(), quality: 6, compression: 2 }),
  });
}
