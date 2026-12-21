import { readFile, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute } from "node:path";

import type { Session } from "electron";

import { PICTURE_SCHEME } from "../shared/channels.ts";

/*
 * Pictures from this computer for the page of this computer's Novogent. A Bot's step can name a
 * picture outside the folders the server's picture door reads (a browser tool's own temporary
 * folder, say); the server keeps refusing it, since its door is open to every signed-in device,
 * but the app on the computer the file is on shows it. The scheme is registered without fetch and
 * CORS, so the page draws the picture in an `<img>` and cannot read its bytes: a file that is no
 * picture inside only fails to draw.
 */

/** The picture types a chat shows, by name, as the server's door takes them. */
const TYPES: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** The largest picture a chat shows, as the server's door takes it. */
const MAX_BYTES = 20 * 1024 * 1024;

/** The privileges `protocol.registerSchemesAsPrivileged` takes for the scheme, before ready. */
export const PICTURE_PRIVILEGES = { standard: true, secure: true } as const;

/** Where the session's company stands now: its origin, and whether it is this computer's. */
export interface PictureCompany {
  server: string;
  local: boolean;
  allows: (path: string) => boolean;
}

const notFound = () => new Response(null, { status: 404 });

/**
 * Answers a request for a picture: only from this computer's company, as Chromium names the origin
 * that made the request (a sign-in page in the same session is another origin), and only for a
 * regular file on this computer with a picture's name, no larger than a chat's pictures.
 */
export async function answerPicture(
  request: { url: string; initiatorOrigin?: string },
  company: PictureCompany | null,
): Promise<Response> {
  if (!company?.local || request.initiatorOrigin !== company.server) return notFound();
  const url = URL.canParse(request.url) ? new URL(request.url) : null;
  const path = url?.host === "picture" ? url.searchParams.get("path") : null;
  const type = path ? TYPES[extname(path).toLowerCase()] : undefined;
  if (!path || !type || path.includes("\0") || !isAbsolute(path)) return notFound();
  const real = await realpath(path).catch(() => null);
  const info = real ? await stat(real).catch(() => null) : null;
  if (!real || !info?.isFile() || info.size > MAX_BYTES || !company.allows(real)) return notFound();
  const bytes = await readFile(real).catch(() => null);
  if (!bytes) return notFound();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": type,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

/** Serves the scheme in `on`, a company's session; `company` reads that company as it is now. */
export function servePictures(on: Session, company: () => PictureCompany | null): void {
  on.protocol.handle(PICTURE_SCHEME, (request) => answerPicture(request, company()));
}
