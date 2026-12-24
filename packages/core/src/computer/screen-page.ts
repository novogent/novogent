import { base64FromBytes } from "../voice/live/live-pcm.ts";
import type { RfbDraw, TightSink } from "./rfb.ts";

/*
 * A Bot's screen drawn by a web page inside an app that has no canvas of its own. The app keeps the
 * socket, so the page never holds the session; it gets each update as text, draws it and says done.
 */

/** A batch goes out once it holds this many characters, so a first full picture is not one message. */
const BATCH_CHARS = 512 * 1024;

type PageOp =
  | { k: "size"; w: number; h: number }
  | { k: "reset"; s: number }
  | { k: "fill"; r: number[]; c: number }
  | { k: "copy"; r: number[]; f: number[] }
  | { k: "jpeg" | "pixels"; r: number[]; d: string }
  | { k: "tight"; r: number[]; d: string; s: number | null; z: number; f: string; p: string };

/** The page's script. It is plain JavaScript in a string because the phone's engine keeps no source. */
const PAGE_SCRIPT = `
(() => {
  const canvas = document.querySelector("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  const say = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const streams = [null, null, null, null];
  const open = () => {
    const stream = new DecompressionStream("deflate");
    return { writer: stream.writable.getWriter(), reader: stream.readable.getReader(), spare: new Uint8Array() };
  };
  const inflate = async (index, data, size) => {
    const stream = (streams[index] ??= open());
    stream.writer.write(data).catch(() => {});
    let out = stream.spare;
    while (out.length < size) {
      const { value, done } = await stream.reader.read();
      if (done) throw new Error("inflate");
      const joined = new Uint8Array(out.length + value.length);
      joined.set(out);
      joined.set(value, out.length);
      out = joined;
    }
    stream.spare = out.subarray(size);
    return out.subarray(0, size);
  };
  const unpack = (op, data) => {
    const [, , width, height] = op.r;
    const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
    const palette = op.p && bytes(op.p);
    const two = palette && palette.length === 6;
    const row = two ? Math.ceil(width / 8) : width;
    const around = (at) => (at < 0 ? 0 : rgba[at]);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = y * width + x;
        const to = from * 4;
        const colour = !palette ? 0 : two ? (data[y * row + (x >> 3)] >> (7 - (x & 7))) & 1 : data[from];
        for (let c = 0; c < 3; c++) {
          if (palette) rgba[to + c] = palette[colour * 3 + c];
          else if (op.f === "copy") rgba[to + c] = data[from * 3 + c];
          else {
            const left = x ? rgba[to - 4 + c] : 0;
            const up = around(to - width * 4 + c);
            const corner = x && y ? rgba[to - width * 4 - 4 + c] : 0;
            const near = Math.max(0, Math.min(255, left + up - corner));
            rgba[to + c] = (data[from * 3 + c] + near) & 255;
          }
        }
      }
    }
    return rgba;
  };
  const put = (rgba, [x, y, width, height]) => context.putImageData(new ImageData(rgba, width, height), x, y);
  const draw = async (op) => {
    if (op.k === "size") {
      if (canvas.width !== op.w) canvas.width = op.w;
      if (canvas.height !== op.h) canvas.height = op.h;
      return;
    }
    if (op.k === "reset") {
      for (let i = 0; i < 4; i++) {
        if (!(op.s & (1 << i))) continue;
        streams[i]?.writer.abort().catch(() => {});
        streams[i] = null;
      }
      return;
    }
    const [x, y, width, height] = op.r;
    if (op.k === "tight") {
      // Read even when nothing shows: the next rectangle continues the same stream.
      const data = op.s === null ? bytes(op.d) : await inflate(op.s, bytes(op.d), op.z);
      if (width && height) put(unpack(op, data), op.r);
      return;
    }
    if (!width || !height) return;
    if (op.k === "fill") {
      context.fillStyle = "#" + op.c.toString(16).padStart(6, "0");
      context.fillRect(x, y, width, height);
    } else if (op.k === "copy") {
      context.drawImage(canvas, op.f[0], op.f[1], width, height, x, y, width, height);
    } else if (op.k === "pixels") {
      put(new Uint8ClampedArray(bytes(op.d).buffer), op.r);
    } else if (op.k === "jpeg") {
      const picture = await createImageBitmap(new Blob([bytes(op.d)], { type: "image/jpeg" }));
      context.drawImage(picture, x, y, width, height);
      picture.close();
    }
  };
  let work = Promise.resolve();
  const receive = (event) => {
    if (typeof event.data !== "string") return;
    const batch = JSON.parse(event.data);
    work = work
      .then(async () => {
        for (const op of batch.ops) await draw(op);
        say({ done: batch.id });
      })
      .catch(() => say({ failed: batch.id }));
  };
  // Android hands messages to the document, iOS to the window.
  window.addEventListener("message", receive);
  document.addEventListener("message", receive);
  say({ ready: true });
})();
`;

/** The whole page: a canvas that fills it, and nothing it could load. */
export const SCREEN_PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}canvas{display:block;width:100%;height:100%}</style></head><body><canvas></canvas><script>${PAGE_SCRIPT}</script></body></html>`;

interface Painter {
  draw: (op: RfbDraw) => Promise<void>;
  tight: TightSink;
  resize: (size: { width: number; height: number }) => void;
  /** An update is whole: resolves once the page has drawn it. */
  updated: () => Promise<void>;
  /** A message the page sent. */
  heard: (message: string) => void;
  /** Lets go of whatever still waits for the page. */
  close: () => void;
}

/** Draws on `SCREEN_PAGE` through `post`; `onFailed` hears that the page could not follow. */
export function screenPagePainter(post: (message: string) => void, onFailed: () => void): Painter {
  let batch: PageOp[] = [];
  let chars = 0;
  let id = 0;
  let closed = false;
  const waiting = new Map<number, () => void>();

  const flush = () => {
    if (closed || batch.length === 0) return Promise.resolve();
    const mine = ++id;
    const drawn = new Promise<void>((resolve) => waiting.set(mine, resolve));
    post(JSON.stringify({ id: mine, ops: batch }));
    batch = [];
    chars = 0;
    return drawn;
  };
  const add = async (op: PageOp, length = 0) => {
    if (closed) return;
    batch.push(op);
    chars += length;
    if (chars > BATCH_CHARS) await flush();
  };
  return {
    draw(op) {
      const r = [op.x, op.y, op.width, op.height];
      switch (op.kind) {
        case "fill":
          return add({ k: "fill", r, c: op.rgb });
        case "copy":
          return add({ k: "copy", r, f: [op.fromX, op.fromY] });
        case "jpeg": {
          const d = base64FromBytes(op.data);
          return add({ k: "jpeg", r, d }, d.length);
        }
        case "pixels": {
          const { buffer, byteOffset, byteLength } = op.rgba;
          const d = base64FromBytes(new Uint8Array(buffer, byteOffset, byteLength));
          return add({ k: "pixels", r, d }, d.length);
        }
      }
    },
    tight: {
      reset: (streams) => add({ k: "reset", s: streams }),
      draw(rect) {
        const d = base64FromBytes(rect.data);
        const p = rect.palette ? base64FromBytes(rect.palette) : "";
        const r = [rect.x, rect.y, rect.width, rect.height];
        return add({ k: "tight", r, d, s: rect.stream, z: rect.size, f: rect.filter, p }, d.length);
      },
    },
    resize: ({ width, height }) => void add({ k: "size", w: width, h: height }),
    updated: flush,
    heard(message) {
      const said: unknown = JSON.parse(message);
      if (!said || typeof said !== "object") return;
      if ("done" in said && typeof said.done === "number") {
        waiting.get(said.done)?.();
        waiting.delete(said.done);
      } else if ("failed" in said) onFailed();
    },
    close() {
      closed = true;
      for (const release of waiting.values()) release();
      waiting.clear();
    },
  };
}
