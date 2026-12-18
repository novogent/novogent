import { open, realpath } from "node:fs/promises";
import { extname, isAbsolute, join, sep } from "node:path";

import { hermesRoot, type HermesInstall } from "./install";

/** The largest picture the server hands a chat. */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** Whether a file's name is one of a picture the chat shows. */
export const isPictureName = (path: string): boolean =>
  IMAGE_TYPES[extname(path).toLowerCase()] !== undefined;

/** The picture type a file's leading bytes show, so a file named `.png` must be one; else null. */
export function pictureType(head: Uint8Array): string | null {
  const starts = (...bytes: number[]) => bytes.every((byte, i) => head[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (starts(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42)
    return "image/webp";
  return null;
}

export class ImageRefused extends Error {}

/**
 * Reads a picture a Bot's step produced or a person attached, from where Hermes keeps such files:
 * the Hermes home (profile caches, attachments) or the company's working folder, which a path
 * relative to it names (a picture a person sent, by its `@file:` reference). A path is served
 * only when it resolves, links followed, inside one of those folders, is an image by both its name
 * and its bytes, and is no larger than `MAX_IMAGE_BYTES`; anything else is `ImageRefused`.
 */
export async function readImage(
  install: HermesInstall,
  workspace: string | undefined,
  path: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string; name: string }> {
  if (path.includes("\0")) throw new ImageRefused("not a path");
  const named = isAbsolute(path) ? path : workspace ? join(workspace, path) : null;
  if (!named) throw new ImageRefused("a relative path without a working folder");
  const declared = IMAGE_TYPES[extname(named).toLowerCase()];
  if (!declared) throw new ImageRefused("not an image name");
  const roots = await Promise.all(
    [hermesRoot(install), workspace]
      .filter((root): root is string => Boolean(root))
      .map((root) => realpath(root).catch(() => null)),
  );
  const real = await realpath(named).catch(() => {
    throw new ImageRefused("no such file");
  });
  if (!roots.some((root) => root && (real === root || real.startsWith(root + sep)))) {
    throw new ImageRefused("outside the folders Hermes keeps files in");
  }
  const file = await open(real, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_IMAGE_BYTES) throw new ImageRefused("too large");
    const bytes = new Uint8Array(info.size);
    await file.read(bytes, 0, info.size, 0);
    const mime = pictureType(bytes.subarray(0, 16));
    if (!mime) throw new ImageRefused("not image bytes");
    return { bytes, mime, name: real.split(sep).pop() ?? "image" };
  } finally {
    await file.close();
  }
}
