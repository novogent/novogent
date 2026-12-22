import { fileRefKey } from "@novogent/api/schemas/file-ref";
import type { PageFile } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

import type { ChatFileDoor } from "./panel-file";

/**
 * A file a chat named, read through the door it came by; every door refuses any other address. The
 * bytes come as the browser's own Blob, keeping the type the door gave.
 */
export async function readChatFile(
  door: ChatFileDoor,
  botId: string,
  path: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const input = { botId, path };
  const got =
    door === "image"
      ? await client.files.image(input, { signal })
      : door === "attachment"
        ? await client.files.attachment(input, { signal })
        : await client.files.deliverable(input, { signal });
  return new Blob([await got.arrayBuffer()], { type: got.type });
}

/**
 * A web page a Bot handed over, with the pictures it names put in and its styles compiled, as a
 * reply's preview reads it; null for a file that came by another door.
 */
export function readChatPage(door: ChatFileDoor, botId: string, path: string) {
  if (door !== "deliverable") return null;
  return async (signal?: AbortSignal): Promise<PageFile> => {
    const preview = await client.files.preview({ botId, path }, { signal });
    if (preview.kind !== "page") throw new Error("not a page to draw");
    return preview;
  };
}

/** Where a chat's picture is kept once read: the chat, the lightbox and the panel share it. */
export const chatImageKey = (botId: string, path: string) =>
  ["chat-image", botId, fileRefKey(path)] as const;

/** Where a file a chat named is kept once read as `as`; a picture's blob is the chat's own. */
export function chatFileKey(
  botId: string,
  file: { door: ChatFileDoor; path: string },
  as: "text" | "bytes" | "blob" | "page",
): readonly unknown[] {
  return file.door === "image" && as === "blob"
    ? chatImageKey(botId, file.path)
    : ["chat-file", file.door, botId, fileRefKey(file.path), as];
}

/** Saves a file a chat named under its own name; a toast says so when it cannot be read. */
export function useChatFileDownload(botId: string) {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async ({ door, path, name }: { door: ChatFileDoor; path: string; name: string }) =>
      saveFile(await readChatFile(door, botId, path), name),
    onError: (_error, { name }) => toast.error(t("chat.replyFile.failed", { name })),
  });
}
