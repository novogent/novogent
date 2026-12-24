import { type ChatFileDoor, openChatFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

/**
 * A file a chat named, read through the door it came by. The bytes come as the browser's own Blob,
 * keeping the type the door gave.
 */
export async function readChatFile(
  door: ChatFileDoor,
  botId: string,
  path: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const got = await openChatFile(client, door, botId, path, signal);
  return new Blob([await got.arrayBuffer()], { type: got.type });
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
