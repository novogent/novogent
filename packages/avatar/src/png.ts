/**
 * A bitmap from `rasterize` as a PNG file, on Node, for the scripts that write icon files. node:zlib
 * covers the whole format for these few files; an image library would bring a native build for it.
 */
import { crc32, deflateSync } from "node:zlib";

import type { Bitmap } from "./raster.ts";

/**
 * Straight RGBA, or RGB when every pixel is opaque: an iOS app icon must carry no alpha channel,
 * and the files come out smaller.
 */
export function png({ width, height, data }: Bitmap): Buffer {
  let opaque = true;
  for (let at = 3; at < data.length; at += 4) if (data[at] !== 255) opaque = false;
  const channels = opaque ? 3 : 4;
  const rows = Buffer.alloc(height * (width * channels + 1));
  for (let y = 0; y < height; y++) {
    const row = y * (width * channels + 1);
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = row + 1 + x * channels;
      const alpha = data[from + 3] ?? 0;
      const unpremultiply = (value: number) =>
        alpha === 0 ? 0 : Math.min(255, Math.round((value * 255) / alpha));
      rows[to] = unpremultiply(data[from + 2] ?? 0);
      rows[to + 1] = unpremultiply(data[from + 1] ?? 0);
      rows[to + 2] = unpremultiply(data[from] ?? 0);
      if (!opaque) rows[to + 3] = alpha;
    }
  }
  const chunk = (type: string, body: Buffer) => {
    const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(typed));
    return Buffer.concat([length, typed, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, opaque ? 2 : 6, 0, 0, 0], 8); // 8 bits a channel, RGB or RGBA, no interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
