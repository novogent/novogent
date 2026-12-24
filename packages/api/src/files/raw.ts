import { folder, HermesApiError, type HermesHub } from "@novogent/hermes";

import type { Access } from "../access/access";
import { folderPathSchema } from "../schemas/files";

/** Where the server serves the working folder's files, for a reader, a player or a download. */
export const FOLDER_FILE_ROUTE = "/files/raw";

// Only types a browser shows without running anything open in place; everything else downloads.
// Text of any kind, HTML and SVG included, is shown as plain text, so a page a Bot wrote never
// runs as this server's own content.
const SHOWN: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".weba": "audio/webm",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".mov": "video/quicktime",
  ".pdf": "application/pdf",
};

const TEXT = new Set(
  (
    ".txt .md .markdown .csv .tsv .json .jsonl .log .yaml .yml .toml .ini .xml .html .htm .svg " +
    ".css .js .mjs .ts .tsx .jsx .py .rb .go .rs .java .kt .swift .c .h .cpp .sh .sql .env.example"
  ).split(" "),
);

const extension = (path: string) => {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot) : "";
};

const plain = (status: number, text: string) =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Serves a file of the working folder to whoever browses it, as `files.*` does: `?path=` inside the folder,
 * Range passed on to Hermes (so a player seeks and a large file streams).
 */
export async function serveFolderFile(
  request: Request,
  deps: { access: Access | null; hermes: () => Promise<HermesHub> },
): Promise<Response> {
  if (!deps.access?.person) return plain(401, "Sign in first.");
  if (!deps.access.allows("files")) return plain(404, "Not found.");
  const url = new URL(request.url);
  const path = folderPathSchema.min(1).safeParse(url.searchParams.get("path"));
  if (!path.success) return plain(400, "Not a file of the working folder.");

  let upstream: Response;
  try {
    const hub = await deps.hermes();
    upstream = await folder.open(hub.api, path.data, request.headers.get("range"), request.signal);
  } catch (error) {
    if (error instanceof folder.FolderUnavailable) return plain(503, "There is no working folder.");
    if (error instanceof folder.FolderRefused)
      return error.reason === "missing" ? plain(404, "Not found.") : plain(403, "Not allowed.");
    if (error instanceof HermesApiError && error.status === 416)
      return plain(416, "That part of the file does not exist.");
    throw error;
  }

  const name = path.data.slice(path.data.lastIndexOf("/") + 1);
  const ext = extension(name);
  const type =
    SHOWN[ext] ?? (TEXT.has(ext) ? "text/plain; charset=utf-8" : "application/octet-stream");
  const inline = type !== "application/octet-stream";
  const headers = new Headers({
    "content-type": type,
    "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cross-origin-resource-policy": "same-site",
    "cache-control": "private, no-cache",
  });
  for (const header of [
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "last-modified",
  ]) {
    const value = upstream.headers.get(header);
    if (value) headers.set(header, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
