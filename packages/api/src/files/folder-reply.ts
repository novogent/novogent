import { folder } from "@novogent/hermes";

import type { Access } from "../access/access";

/** What the routes that serve the working folder answer in words. */
export const plain = (status: number, text: string): Response =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/** Why somebody may not read the working folder; null when they may. */
export function folderClosed(access: Access | null): Response | null {
  if (!access?.person) return plain(401, "Sign in first.");
  return access.allows("files") ? null : plain(404, "Not found.");
}

/** The answer to a read the folder refused; any other error is thrown on. */
export function folderFailed(error: unknown): Response {
  if (error instanceof folder.FolderUnavailable) return plain(503, "There is no working folder.");
  if (!(error instanceof folder.FolderRefused)) throw error;
  if (error.reason === "too-large") return plain(413, "Too large for one download.");
  return error.reason === "missing" ? plain(404, "Not found.") : plain(403, "Not allowed.");
}
