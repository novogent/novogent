import { UPLOAD_CHUNK_BYTES } from "@novogent/api/schemas/files";
import { createUploads, nameOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { holdPage } from "@/lib/page-hold";
import { SERVER_URL } from "@/lib/server-url";
import { saveFile } from "@/lib/save-file";
import { client, orpc, queryClient } from "@/utils/orpc";

/** The app's uploads, kept while the person moves between folders and pages. */
export const uploads = createUploads(client, UPLOAD_CHUNK_BYTES, (_entry, parent) => {
  void queryClient.invalidateQueries({
    queryKey: orpc.files.list.queryKey({ input: { path: parent } }),
  });
});

// An upload goes on while the person is elsewhere, so the page stays until the last one ends.
let release: (() => void) | null = null;
uploads.subscribe(() => {
  const going = uploads
    .snapshot()
    .some(({ state }) => state === "queued" || state === "sending" || state === "waiting");
  if (going) release ??= holdPage();
  else {
    release?.();
    release = null;
  }
});

export function useUploads() {
  return useSyncExternalStore(uploads.subscribe, uploads.snapshot, uploads.snapshot);
}

/** Where the server serves a working-folder file, for a reader or a player. */
export function fileUrl(path: string): string {
  return `${SERVER_URL}/files/raw?path=${encodeURIComponent(path)}`;
}

/** A file's bytes through the server's file route, signed by the session cookie. */
export async function readFile(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(fileUrl(path), { credentials: "include", signal });
  if (!response.ok) throw Object.assign(new Error("read failed"), { status: response.status });
  return response;
}

/**
 * Saves a file of the working folder. It is read through the session and handed over as a blob:
 * a link to the server's address would leave the desktop window, which keeps to the app's own.
 */
export async function downloadFile(path: string): Promise<void> {
  saveFile(await (await readFile(path)).blob(), nameOf(path));
}

/** A download a person starts, told in a toast when it fails. */
export function useDownload() {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: downloadFile,
    onError: (_error, path) => toast.error(t("files.downloadFailed", { name: nameOf(path) })),
  });
}
