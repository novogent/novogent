import { z } from "zod";

/** The side in px of the square a client makes a picture, and its largest size once decoded. */
export interface PictureSize {
  side: number;
  maxBytes: number;
}

/** A person's picture or a company's logo; a 128 px square PNG of a photo stays well under 64 KiB. */
export const MARK_PICTURE: PictureSize = { side: 128, maxBytes: 64 * 1024 };

/** A Bot's picture, which its face shows up to 104 px wide (design system section 6). */
export const BOT_PICTURE: PictureSize = { side: 256, maxBytes: 192 * 1024 };

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** The first bytes each kind starts with; `null` stands for any byte (a RIFF chunk's length). */
const SIGNATURES: Record<string, readonly (number | null)[]> = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpeg: [0xff, 0xd8, 0xff],
  webp: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
};

/**
 * True for a PNG, JPEG or WebP picture as a base64 data URL whose bytes start as its kind says and
 * stay under the size's `maxBytes`. Nothing else, an SVG above all, can stand for a logo or a face:
 * every client draws these with `<img>`, and only raster pictures are safe there from any source.
 */
export function isPicture(value: string, size: PictureSize = MARK_PICTURE): boolean {
  const match = DATA_URL.exec(value);
  const kind = match?.[1];
  const data = match?.[2];
  if (!kind || !data || data.length % 4 !== 0) return false;
  const bytes = (data.length / 4) * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes > size.maxBytes) return false;
  const signature = SIGNATURES[kind] ?? [];
  const head = atob(data.slice(0, 16));
  return signature.every((byte, index) => byte === null || head.charCodeAt(index) === byte);
}

// Hermes profiles.set_asset also accepts portraits set by another client, up to 2 MB.
export const isPortrait = (data: string) =>
  isPicture(data, { ...BOT_PICTURE, maxBytes: 2_000_000 });

const pictureOf = (size: PictureSize) =>
  z
    .string()
    .max(Math.ceil(size.maxBytes / 3) * 4 + 32)
    .refine(
      (value) => isPicture(value, size),
      `Not a PNG, JPEG or WebP picture of at most ${size.maxBytes / 1024} KiB`,
    );

/** A company's logo or a person's picture: a small raster picture as a data URL (`isPicture`). */
export const pictureSchema = pictureOf(MARK_PICTURE);
export type Picture = z.infer<typeof pictureSchema>;

/** A picture a Bot wears instead of its drawn look, as a client sends it (`BOT_PICTURE`). */
export const botPictureSchema = pictureOf(BOT_PICTURE);
