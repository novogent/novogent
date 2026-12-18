/**
 * Writes the packaged app's icons from the same drawing the shell uses at runtime (`appIcon` in
 * src/main/icon.ts), so the launcher, the dock and the window show the Novogent mark:
 * `resources/icon.png` (1024 px), which electron-builder turns into the .icns and the .ico, and
 * `resources/icons/<n>x<n>.png` for Linux, each drawn at its own size. Linux needs the sizes the
 * hicolor theme lists (up to 512): an icon only at 1024 resolves nowhere and the menu shows a
 * generic one, and electron-builder installs a single PNG at its own size without resizing it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

import { appIcon, type Bitmap } from "../src/main/icon.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Where electron-builder's `linux.icon` points: one PNG per size, named `<n>x<n>.png`. */
export const LINUX_ICONS = "resources/icons";
/** Sizes the hicolor theme lists for apps; the menu resolves an icon only at one of these. */
export const LINUX_SIZES = [16, 24, 32, 48, 64, 128, 256, 512] as const;

/**
 * A PNG of a premultiplied BGRA bitmap, as straight RGBA. node:zlib covers the whole format for
 * these few files; an image library would bring a native build for it.
 */
function png({ width, height, data }: Bitmap): Buffer {
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = row + 1 + x * 4;
      const alpha = data[from + 3] ?? 0;
      const unpremultiply = (value: number) =>
        alpha === 0 ? 0 : Math.min(255, Math.round((value * 255) / alpha));
      rows[to] = unpremultiply(data[from + 2] ?? 0);
      rows[to + 1] = unpremultiply(data[from + 1] ?? 0);
      rows[to + 2] = unpremultiply(data[from] ?? 0);
      rows[to + 3] = alpha;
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
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, no interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const icons = resolve(root, LINUX_ICONS);
  mkdirSync(icons, { recursive: true });
  writeFileSync(resolve(root, "resources/icon.png"), png(appIcon(1024)));
  for (const size of LINUX_SIZES)
    writeFileSync(resolve(icons, `${size}x${size}.png`), png(appIcon(size)));
  console.log(`app icons: ${resolve(root, "resources")}`);
}
