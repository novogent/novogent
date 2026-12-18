import { isPicture, MARK_PICTURE, type PictureSize } from "@novogent/api/schemas/picture";

/** The chosen file is no picture this browser can draw, or none small enough came out of it. */
export class PictureUnreadable extends Error {
  constructor() {
    super("Not a picture this browser can draw");
  }
}

/** The encodings tried in turn; Safari writes no WebP and answers with a PNG instead. */
const ENCODINGS = [
  ["image/webp", 0.9],
  ["image/png", undefined],
  ["image/jpeg", 0.85],
] as const;

/**
 * The file as the square picture the server takes (`isPicture`), `size.side` px on a side: a face
 * cut from the middle (`cover`), or a logo whole on a clear ground (`contain`). Any picture the
 * browser draws goes in, an SVG too, and only its pixels come out, so a photo's location stays out.
 */
export async function pictureFrom(
  file: File,
  fit: "cover" | "contain",
  size: PictureSize = MARK_PICTURE,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new PictureUnreadable();
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = document.createElement("canvas");
    canvas.width = size.side;
    canvas.height = size.side;
    const context = canvas.getContext("2d");
    if (!context || width === 0 || height === 0) throw new PictureUnreadable();
    context.imageSmoothingQuality = "high";
    if (fit === "cover") {
      const side = Math.min(width, height);
      const [x, y] = [(width - side) / 2, (height - side) / 2];
      context.drawImage(image, x, y, side, side, 0, 0, size.side, size.side);
    } else {
      const scale = size.side / Math.max(width, height);
      const [w, h] = [width * scale, height * scale];
      context.drawImage(image, (size.side - w) / 2, (size.side - h) / 2, w, h);
    }
    for (const [type, quality] of ENCODINGS) {
      const picture = canvas.toDataURL(type, quality);
      if (picture.startsWith(`data:${type};`) && isPicture(picture, size)) return picture;
    }
    throw new PictureUnreadable();
  } finally {
    URL.revokeObjectURL(url);
  }
}
