import type { AppRouterClient } from "@novogent/api/routers/index";
import { fileRefKey, readFileRef } from "@novogent/api/schemas/file-ref";
import type { SlidesView } from "@novogent/api/schemas/documents";
import type { PageFile } from "@novogent/api/schemas/files";

import type { FileVersion } from "./versions.ts";

/** How the server reads a file a chat named: a picture, a file handed over or one a person sent. */
export type ChatFileDoor = "image" | "deliverable" | "attachment";

/** Asks for a file a chat named through the door it came by; every door refuses any other address. */
export function openChatFile(
  client: AppRouterClient,
  door: ChatFileDoor,
  botId: string,
  path: string,
  signal?: AbortSignal,
): ReturnType<AppRouterClient["files"][ChatFileDoor]> {
  return client.files[door]({ botId, path }, { signal });
}

/**
 * A web page a Bot handed over, with the pictures it names put in and its styles compiled, as a
 * reply's preview reads it; null for a file that came by another door.
 */
export function chatPageReader(
  client: AppRouterClient,
  door: ChatFileDoor,
  botId: string,
  path: string,
): ((signal?: AbortSignal) => Promise<PageFile>) | null {
  if (door !== "deliverable") return null;
  return async (signal) => {
    const preview = await client.files.preview({ botId, path }, { signal });
    if (preview.kind !== "page") throw new Error("not a page to draw");
    return preview;
  };
}

/** The slides of a file a chat named, drawn by the server. */
export const chatSlidesReader =
  (client: AppRouterClient, door: ChatFileDoor, botId: string, path: string) =>
  (signal?: AbortSignal): Promise<SlidesView> =>
    client.files.chatSlides({ botId, door, path }, { signal });

/** When the conversation last had the file in hand: a Bot may have written it anew since a read. */
const inHand = (path: string) => readFileRef(path)?.at ?? 0;

/** Every copy of a chat's picture that was read, whichever version of the file it holds. */
export const chatImageCopies = (botId: string, path: string) =>
  ["chat-image", botId, fileRefKey(path)] as const;

/** Where a chat's picture is kept once read: the chat, the lightbox and the panel share it. */
export const chatImageKey = (botId: string, path: string) =>
  [...chatImageCopies(botId, path), inHand(path)] as const;

/**
 * Where a file a chat named is kept once read as `as`; a picture's blob is the chat's own. A reader
 * that knows which `version` it shows names it, so a newer address of the same one reads nothing.
 */
export function chatFileKey(
  botId: string,
  file: { door: ChatFileDoor; path: string },
  as: "text" | "bytes" | "blob" | "page" | "slides",
  version?: FileVersion,
): readonly unknown[] {
  const which = version && version.at !== null ? `${version.at}:${version.size}` : null;
  return file.door === "image" && as === "blob"
    ? which
      ? [...chatImageCopies(botId, file.path), which]
      : chatImageKey(botId, file.path)
    : ["chat-file", file.door, botId, fileRefKey(file.path), which ?? inHand(file.path), as];
}
