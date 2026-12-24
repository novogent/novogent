/**
 * The viewer side of the RFB protocol (RFC 6143) for a Bot's computer: the handshake without a
 * password (Hermes's screen has none; the server relay is the way in), the Tight, Hextile,
 * CopyRect and Raw encodings, desktop size changes, pointer, keys and pasting. Bytes go in through
 * `receive`; what to draw comes out as operations a platform applies in order, so web and native
 * share it. Tight's zlib streams are inflated by the platform (`Inflater`), or go still packed to
 * where they are drawn (`TightSink`).
 */

export type RfbDraw =
  | { kind: "fill"; x: number; y: number; width: number; height: number; rgb: number }
  /** RGBA, alpha always 255. */
  | { kind: "pixels"; x: number; y: number; width: number; height: number; rgba: Uint8ClampedArray }
  | {
      kind: "copy";
      x: number;
      y: number;
      width: number;
      height: number;
      fromX: number;
      fromY: number;
    }
  | { kind: "jpeg"; x: number; y: number; width: number; height: number; data: Uint8Array };

export type RfbFailure = "protocol" | "security" | "closed";

export interface RfbEvents {
  /** Bytes for the server. */
  send(bytes: Uint8Array<ArrayBuffer>): void;
  ready(screen: { width: number; height: number; name: string }): void;
  resize(size: { width: number; height: number }): void;
  /** Awaited before the next operation, so a picture that decodes later still lands in order. */
  draw(op: RfbDraw): void | Promise<void>;
  /** One update has been drawn whole; awaited before the next is asked for. */
  updated?(): void | Promise<void>;
  bell?(): void;
  clipboard?(text: string): void;
  failed(reason: RfbFailure): void;
}

/** One continuing zlib stream of Tight, inflated a sync-flushed chunk at a time. */
export interface Inflater {
  inflate(data: Uint8Array, size: number): Promise<Uint8Array>;
  reset(): void;
}

/** One Tight rectangle of pixels as it came. */
export interface TightRect {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Which of the four zlib streams `data` continues, or null when it is not packed. */
  stream: number | null;
  data: Uint8Array;
  /** Bytes in `data` once it is inflated. */
  size: number;
  filter: "copy" | "palette" | "gradient";
  /** The colours of a `palette` rectangle, three bytes each. */
  palette: Uint8Array | null;
}

/** Takes Tight's rectangles still packed, for an app whose drawing side inflates them. */
export interface TightSink {
  /** Starts these zlib streams (a bit each) over. */
  reset(streams: number): void | Promise<void>;
  draw(rect: TightRect): void | Promise<void>;
}

/** Buttons as the pointer message carries them. */
export const BUTTON = {
  left: 1,
  middle: 2,
  right: 4,
  wheelUp: 8,
  wheelDown: 16,
  wheelLeft: 32,
  wheelRight: 64,
} as const;

const ENCODING = {
  raw: 0,
  copyRect: 1,
  hextile: 5,
  tight: 7,
  desktopSize: -223,
  lastRect: -224,
  extendedDesktopSize: -308,
} as const;

/** Most an RFB clipboard message carries from here; Hermes takes at most 256 KiB. */
export const MAX_PASTE_BYTES = 255 * 1024;
const MAX_SERVER_TEXT = 1 << 20;
const MAX_SIDE = 16384;

class Closed extends Error {}

/** Incoming bytes, taken in the sizes the protocol asks for. */
class ByteQueue {
  private chunks: Uint8Array[] = [];
  private offset = 0;
  private size = 0;
  private waiter: { need: number; resolve: () => void; reject: (error: Error) => void } | null =
    null;
  private closed = false;

  push(chunk: Uint8Array): void {
    if (this.closed || chunk.length === 0) return;
    this.chunks.push(chunk);
    this.size += chunk.length;
    if (this.waiter && this.size >= this.waiter.need) {
      const waiter = this.waiter;
      this.waiter = null;
      waiter.resolve();
    }
  }

  close(): void {
    this.closed = true;
    this.waiter?.reject(new Closed());
    this.waiter = null;
  }

  async take(count: number): Promise<Uint8Array> {
    if (this.closed) throw new Closed();
    if (this.size < count) {
      await new Promise<void>((resolve, reject) => {
        this.waiter = { need: count, resolve, reject };
      });
    }
    return this.splice(count);
  }

  private splice(count: number): Uint8Array {
    const first = this.chunks[0];
    if (first && first.length - this.offset >= count) {
      const out = first.subarray(this.offset, this.offset + count);
      this.advance(first, count);
      return out;
    }
    const out = new Uint8Array(count);
    let filled = 0;
    while (filled < count) {
      const chunk = this.chunks[0];
      if (!chunk) throw new Closed();
      const part = Math.min(chunk.length - this.offset, count - filled);
      out.set(chunk.subarray(this.offset, this.offset + part), filled);
      filled += part;
      this.advance(chunk, part);
    }
    return out;
  }

  private advance(chunk: Uint8Array, count: number): void {
    this.offset += count;
    this.size -= count;
    if (this.offset >= chunk.length) {
      this.chunks.shift();
      this.offset = 0;
    }
  }
}

const u16 = (bytes: Uint8Array, at = 0) => ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);
const u32 = (bytes: Uint8Array, at = 0) =>
  (((bytes[at] ?? 0) << 24) >>> 0) +
  (((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));
const s32 = (bytes: Uint8Array, at = 0) => u32(bytes, at) | 0;

function latin1(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 4096) {
    text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  }
  return text;
}

/** Text as the clipboard message carries it: Latin-1, with anything else as "?". */
export function latin1Bytes(text: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[i] = code < 0x100 ? code : 0x3f;
  }
  return out;
}

/** Bytes are R, G, B, X in memory with this pixel format, so a frame copies straight into RGBA. */
function toRgba(source: Uint8Array, pixels: number, bytesPerPixel: 3 | 4): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels * 4);
  for (let i = 0, j = 0; i < pixels; i++, j += bytesPerPixel) {
    out[i * 4] = source[j] ?? 0;
    out[i * 4 + 1] = source[j + 1] ?? 0;
    out[i * 4 + 2] = source[j + 2] ?? 0;
    out[i * 4 + 3] = 255;
  }
  return out;
}

const rgbOf = (bytes: Uint8Array, at = 0) =>
  ((bytes[at] ?? 0) << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);

function paint(target: Uint8ClampedArray, stride: number, rect: number[], rgb: number) {
  const [x = 0, y = 0, width = 0, height = 0] = rect;
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  for (let row = y; row < y + height; row++) {
    for (let col = x; col < x + width; col++) {
      const at = (row * stride + col) * 4;
      target[at] = r;
      target[at + 1] = g;
      target[at + 2] = b;
      target[at + 3] = 255;
    }
  }
}

export interface RfbOptions {
  /** One inflater per Tight stream (0 to 3); without it or `tight`, Tight is not offered. */
  inflater?: (stream: number) => Inflater;
  /** Takes the packed rectangles instead of an inflater. */
  tight?: TightSink;
  /** Tight's JPEG quality, 0 to 9. */
  quality?: number;
  /** Tight's compression level, 0 to 9. */
  compression?: number;
}

/** One viewer's RFB session over a byte stream the platform carries. */
export class RfbClient {
  private readonly queue = new ByteQueue();
  private readonly inflaters: Inflater[] = [];
  private width = 0;
  private height = 0;
  private stopped = false;
  private readonly events: RfbEvents;
  private readonly options: RfbOptions;

  constructor(events: RfbEvents, options: RfbOptions = {}) {
    this.events = events;
    this.options = options;
    if (options.inflater) {
      for (let stream = 0; stream < 4; stream++) this.inflaters.push(options.inflater(stream));
    }
    void this.run();
  }

  private get takesTight(): boolean {
    return this.inflaters.length > 0 || this.options.tight !== undefined;
  }

  /** Bytes from the server, in the order they came. */
  receive(chunk: Uint8Array): void {
    this.queue.push(chunk);
  }

  /** Moves the pointer to a screen position with these buttons held (`BUTTON` bits). */
  pointer(x: number, y: number, buttons: number): void {
    if (!this.width) return;
    const at = new Uint8Array(6);
    const view = new DataView(at.buffer);
    at[0] = 5;
    at[1] = buttons & 0xff;
    view.setUint16(2, Math.max(0, Math.min(this.width - 1, Math.round(x))));
    view.setUint16(4, Math.max(0, Math.min(this.height - 1, Math.round(y))));
    this.events.send(at);
  }

  /** Presses or lets go of a key, named by its X keysym. */
  key(keysym: number, down: boolean): void {
    if (!this.width) return;
    const at = new Uint8Array(8);
    at[0] = 4;
    at[1] = down ? 1 : 0;
    new DataView(at.buffer).setUint32(4, keysym >>> 0);
    this.events.send(at);
  }

  /** Puts text on the screen's clipboard; false when it is too long to send. */
  clipboard(text: string): boolean {
    const bytes = latin1Bytes(text);
    if (!this.width || bytes.length > MAX_PASTE_BYTES) return false;
    const at = new Uint8Array(8 + bytes.length);
    at[0] = 6;
    new DataView(at.buffer).setUint32(4, bytes.length);
    at.set(bytes, 8);
    this.events.send(at);
    return true;
  }

  /** Stops reading; nothing more is drawn. */
  close(): void {
    this.stopped = true;
    this.queue.close();
  }

  private async run(): Promise<void> {
    try {
      await this.handshake();
      for (;;) await this.message();
    } catch (error) {
      if (this.stopped) return;
      this.stopped = true;
      this.events.failed(
        error instanceof Closed
          ? "closed"
          : error instanceof SecurityRefused
            ? "security"
            : "protocol",
      );
    }
  }

  private async handshake(): Promise<void> {
    const version = latin1(await this.queue.take(12));
    const match = /^RFB (\d{3})\.(\d{3})\n$/.exec(version);
    if (!match) throw new Error("not RFB");
    const minor = Number(match[1]) > 3 ? 8 : Number(match[2]);
    const speak = minor >= 8 ? 8 : minor >= 7 ? 7 : 3;
    this.events.send(latin1Bytes(`RFB 003.00${speak}\n`));

    if (speak === 3) {
      const type = u32(await this.queue.take(4));
      if (type !== 1) throw new SecurityRefused();
    } else {
      const count = (await this.queue.take(1))[0] ?? 0;
      if (count === 0) throw new SecurityRefused();
      const types = await this.queue.take(count);
      if (!types.includes(1)) throw new SecurityRefused();
      this.events.send(Uint8Array.of(1));
      if (speak === 8 && u32(await this.queue.take(4)) !== 0) throw new SecurityRefused();
    }

    this.events.send(Uint8Array.of(1));
    const init = await this.queue.take(24);
    this.setSize(u16(init, 0), u16(init, 2));
    const nameLength = u32(init, 20);
    const name =
      nameLength > 0 && nameLength < 4096 ? latin1(await this.queue.take(nameLength)) : "";
    this.events.ready({ width: this.width, height: this.height, name });

    this.events.send(
      Uint8Array.of(0, 0, 0, 0, 32, 24, 0, 1, 0, 255, 0, 255, 0, 255, 0, 8, 16, 0, 0, 0),
    );
    const quality = Math.max(0, Math.min(9, this.options.quality ?? 6));
    const compression = Math.max(0, Math.min(9, this.options.compression ?? 2));
    const encodings = [
      ...(this.takesTight ? [ENCODING.tight] : []),
      ENCODING.copyRect,
      ENCODING.hextile,
      ENCODING.raw,
      ...(this.takesTight ? [-32 + quality, -256 + compression] : []),
      ENCODING.desktopSize,
      ENCODING.extendedDesktopSize,
      ENCODING.lastRect,
    ];
    const message = new Uint8Array(4 + encodings.length * 4);
    const view = new DataView(message.buffer);
    message[0] = 2;
    view.setUint16(2, encodings.length);
    encodings.forEach((encoding, i) => view.setInt32(4 + i * 4, encoding));
    this.events.send(message);
    this.requestUpdate(false);
  }

  private requestUpdate(incremental: boolean): void {
    const at = new Uint8Array(10);
    const view = new DataView(at.buffer);
    at[0] = 3;
    at[1] = incremental ? 1 : 0;
    view.setUint16(6, this.width);
    view.setUint16(8, this.height);
    this.events.send(at);
  }

  private setSize(width: number, height: number): void {
    if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) throw new Error("size");
    this.width = width;
    this.height = height;
  }

  private async message(): Promise<void> {
    const type = (await this.queue.take(1))[0];
    switch (type) {
      case 0:
        return this.update();
      case 1: {
        const head = await this.queue.take(5);
        await this.queue.take(u16(head, 3) * 6);
        return;
      }
      case 2:
        this.events.bell?.();
        return;
      case 3: {
        const length = u32(await this.queue.take(7), 3);
        if (length > MAX_SERVER_TEXT) throw new Error("text");
        this.events.clipboard?.(latin1(await this.queue.take(length)));
        return;
      }
      case 150:
        return;
      case 248: {
        const head = await this.queue.take(8);
        await this.queue.take(head[7] ?? 0);
        return;
      }
      default:
        throw new Error("message");
    }
  }

  private async update(): Promise<void> {
    const count = u16(await this.queue.take(3), 1);
    for (let i = 0; i < count; i++) {
      const head = await this.queue.take(12);
      const x = u16(head, 0);
      const y = u16(head, 2);
      const width = u16(head, 4);
      const height = u16(head, 6);
      const encoding = s32(head, 8);
      if (encoding === ENCODING.lastRect) break;
      await this.rect(encoding, x, y, width, height);
      if (this.stopped) return;
    }
    await this.events.updated?.();
    if (this.stopped) return;
    this.requestUpdate(true);
  }

  private async rect(encoding: number, x: number, y: number, width: number, height: number) {
    switch (encoding) {
      case ENCODING.raw: {
        const data = await this.queue.take(width * height * 4);
        await this.events.draw({
          kind: "pixels",
          x,
          y,
          width,
          height,
          rgba: toRgba(data, width * height, 4),
        });
        return;
      }
      case ENCODING.copyRect: {
        const from = await this.queue.take(4);
        await this.events.draw({
          kind: "copy",
          x,
          y,
          width,
          height,
          fromX: u16(from, 0),
          fromY: u16(from, 2),
        });
        return;
      }
      case ENCODING.hextile:
        return this.hextile(x, y, width, height);
      case ENCODING.tight:
        if (!this.takesTight) throw new Error("tight");
        return this.tight(x, y, width, height);
      case ENCODING.desktopSize:
        this.setSize(width, height);
        this.events.resize({ width, height });
        return;
      case ENCODING.extendedDesktopSize: {
        const screens = (await this.queue.take(4))[0] ?? 0;
        await this.queue.take(screens * 16);
        // `y` is the outcome of a size request; 0 is success and a change the server made itself.
        if (y === 0) {
          this.setSize(width, height);
          this.events.resize({ width, height });
        }
        return;
      }
      default:
        throw new Error("encoding");
    }
  }

  private async hextile(x: number, y: number, width: number, height: number): Promise<void> {
    const rgba = new Uint8ClampedArray(width * height * 4);
    let background = 0;
    let foreground = 0;
    for (let ty = 0; ty < height; ty += 16) {
      const th = Math.min(16, height - ty);
      for (let tx = 0; tx < width; tx += 16) {
        const tw = Math.min(16, width - tx);
        const flags = (await this.queue.take(1))[0] ?? 0;
        if (flags & 1) {
          const raw = await this.queue.take(tw * th * 4);
          for (let row = 0; row < th; row++) {
            for (let col = 0; col < tw; col++) {
              const from = (row * tw + col) * 4;
              const to = ((ty + row) * width + tx + col) * 4;
              rgba[to] = raw[from] ?? 0;
              rgba[to + 1] = raw[from + 1] ?? 0;
              rgba[to + 2] = raw[from + 2] ?? 0;
              rgba[to + 3] = 255;
            }
          }
          continue;
        }
        if (flags & 2) background = rgbOf(await this.queue.take(4));
        if (flags & 4) foreground = rgbOf(await this.queue.take(4));
        paint(rgba, width, [tx, ty, tw, th], background);
        if (flags & 8) {
          const subrects = (await this.queue.take(1))[0] ?? 0;
          const coloured = (flags & 16) !== 0;
          const data = await this.queue.take(subrects * (coloured ? 6 : 2));
          for (let i = 0, at = 0; i < subrects; i++) {
            const rgb = coloured ? rgbOf(data, at) : foreground;
            if (coloured) at += 4;
            const xy = data[at] ?? 0;
            const wh = data[at + 1] ?? 0;
            at += 2;
            const sx = xy >> 4;
            const sy = xy & 15;
            const sw = Math.min((wh >> 4) + 1, tw - sx);
            const sh = Math.min((wh & 15) + 1, th - sy);
            paint(rgba, width, [tx + sx, ty + sy, sw, sh], rgb);
          }
        }
      }
    }
    await this.events.draw({ kind: "pixels", x, y, width, height, rgba });
  }

  private async compactLength(): Promise<number> {
    let byte = (await this.queue.take(1))[0] ?? 0;
    let length = byte & 0x7f;
    if (byte & 0x80) {
      byte = (await this.queue.take(1))[0] ?? 0;
      length |= (byte & 0x7f) << 7;
      if (byte & 0x80) length |= ((await this.queue.take(1))[0] ?? 0) << 14;
    }
    return length;
  }

  /** Tight data: under 12 bytes it comes as is, else zlib-compressed on one of four streams. */
  private async tightData(size: number, stream: number) {
    if (size < 12) return { data: await this.queue.take(size), stream: null };
    return { data: await this.queue.take(await this.compactLength()), stream };
  }

  private async inflated({ stream, data, size }: TightRect): Promise<Uint8Array> {
    if (stream === null) return data;
    const inflater = this.inflaters[stream];
    if (!inflater) throw new Error("stream");
    const out = await inflater.inflate(data, size);
    if (out.length < size) throw new Error("inflate");
    return out;
  }

  private async tight(x: number, y: number, width: number, height: number): Promise<void> {
    const control = (await this.queue.take(1))[0] ?? 0;
    for (let stream = 0; stream < 4; stream++) {
      if (control & (1 << stream)) this.inflaters[stream]?.reset();
    }
    if (control & 15) await this.options.tight?.reset(control & 15);
    const type = control >> 4;
    if (type === 0x08) {
      const rgb = rgbOf(await this.queue.take(3));
      await this.events.draw({ kind: "fill", x, y, width, height, rgb });
      return;
    }
    if (type === 0x09) {
      const data = await this.queue.take(await this.compactLength());
      await this.events.draw({ kind: "jpeg", x, y, width, height, data });
      return;
    }
    if (type > 0x09) throw new Error("tight type");
    const stream = type & 0x03;
    const filter = type & 0x04 ? ((await this.queue.take(1))[0] ?? 0) : 0;
    let palette: Uint8Array | null = null;
    let size = width * height * 3;
    if (filter === 1) {
      const colours = ((await this.queue.take(1))[0] ?? 0) + 1;
      palette = await this.queue.take(colours * 3);
      size = (colours === 2 ? Math.ceil(width / 8) : width) * height;
    } else if (filter > 2) throw new Error("tight filter");
    const rect: TightRect = {
      x,
      y,
      width,
      height,
      size,
      palette,
      filter: filter === 0 ? "copy" : filter === 1 ? "palette" : "gradient",
      ...(await this.tightData(size, stream)),
    };
    if (this.options.tight) return this.options.tight.draw(rect);
    const rgba = tightPixels(rect, await this.inflated(rect));
    await this.events.draw({ kind: "pixels", x, y, width, height, rgba });
  }
}

/** The pixels of a Tight rectangle, from its inflated bytes. */
function tightPixels({ width, height, filter, palette }: TightRect, data: Uint8Array) {
  const pixels = width * height;
  if (filter === "copy") return toRgba(data, pixels, 3);
  const rgba = new Uint8ClampedArray(pixels * 4);
  if (palette) {
    const two = palette.length === 6;
    const rowBytes = two ? Math.ceil(width / 8) : width;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const index = two
          ? ((data[row * rowBytes + (col >> 3)] ?? 0) >> (7 - (col & 7))) & 1
          : (data[row * width + col] ?? 0);
        const at = (row * width + col) * 4;
        rgba[at] = palette[index * 3] ?? 0;
        rgba[at + 1] = palette[index * 3 + 1] ?? 0;
        rgba[at + 2] = palette[index * 3 + 2] ?? 0;
        rgba[at + 3] = 255;
      }
    }
    return rgba;
  }
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const at = (row * width + col) * 4;
      for (let c = 0; c < 3; c++) {
        const left = col > 0 ? (rgba[at - 4 + c] ?? 0) : 0;
        const up = row > 0 ? (rgba[at - width * 4 + c] ?? 0) : 0;
        const corner = row > 0 && col > 0 ? (rgba[at - width * 4 - 4 + c] ?? 0) : 0;
        const predicted = Math.max(0, Math.min(255, left + up - corner));
        rgba[at + c] = ((data[(row * width + col) * 3 + c] ?? 0) + predicted) & 0xff;
      }
      rgba[at + 3] = 255;
    }
  }
  return rgba;
}

class SecurityRefused extends Error {}
