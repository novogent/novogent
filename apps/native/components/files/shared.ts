import { errorCode, nameOf } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { shareAsync } from "expo-sharing";

import { type Session, useSession } from "@/lib/session";
import { givenFile } from "@/lib/temporary-files";

/** Fills a file of this phone. */
export type Save = (file: File, signal?: AbortSignal) => Promise<unknown>;

/**
 * What a call of the API returned for a file. The server's `File` type and the phone's `Blob` type
 * agree on this much, though both are the phone's own blob when the app runs.
 */
export type FileBytes = Pick<Blob, "size" | "type">;

/** Where the server serves a working-folder file, for a reader or a player. */
export const fileUrl = (session: Session, path: string): string =>
  session.url(`/files/raw?path=${encodeURIComponent(path)}`);

/** Brings a working-folder file to this phone, straight to storage. */
export const saveFolderFile =
  (session: Session, path: string): Save =>
  (file, signal) =>
    File.downloadFileAsync(fileUrl(session, path), file, {
      headers: session.headers(),
      idempotent: true,
      signal,
    }).catch((error: unknown) => {
      // The library names the server's answer only in its words, on both systems as "status 403".
      if (error instanceof Error && /status:? 403\b/.test(error.message))
        throw Object.assign(new Error("refused", { cause: error }), { code: "FORBIDDEN" });
      throw error;
    });

function readBlob(blob: Blob, how: (reader: FileReader) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("the file could not be read"));
    how(reader);
  });
}

/** Writes what a call of the API returned. React Native reads a blob only as a data address. */
export const saveBlob =
  (read: (signal?: AbortSignal) => Promise<FileBytes>): Save =>
  async (file, signal) => {
    const blob = await read(signal);
    if (blob.size === 0) return file.write("");
    if (!(blob instanceof Blob)) throw new TypeError("the file is no blob of this phone");
    const data = await readBlob(blob, (reader) => reader.readAsDataURL(blob));
    return file.write(data.slice(data.indexOf(",") + 1), { encoding: "base64" });
  };

/** Hands files to the phone's share sheet, one after another, where the person keeps or sends them. */
export function useShare() {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useMutation({
    mutationFn: async (files: readonly { name: string; save: Save }[]) => {
      for (const { name, save } of files)
        try {
          const file = await givenFile(name, save);
          await shareAsync(file.uri, { dialogTitle: name, mimeType: file.type || undefined });
        } catch (error) {
          tell({
            tone: "error",
            text:
              errorCode(error) === "FORBIDDEN"
                ? t("phone.files.refused")
                : t("files.downloadFailed", { name }),
          });
        }
    },
  });
}

/** A working-folder file, or several, to the share sheet. */
export function useDownload() {
  const session = useSession();
  const share = useShare();
  return {
    isPending: share.isPending,
    mutate: (...paths: readonly string[]) =>
      share.mutate(
        paths.map((path) => ({ name: nameOf(path), save: saveFolderFile(session, path) })),
      ),
  };
}

/** Opens a file in the phone's own viewer: Quick Look, or the app Android has for its kind. */
export function useOpenElsewhere() {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useMutation({
    mutationFn: async ({ name, save }: { name: string; save: Save }) => {
      const file = await givenFile(name, save);
      if (!(await file.canPreview())) return false;
      await file.preview();
      return true;
    },
    onSuccess: (opened, { name }) => {
      if (!opened) tell({ tone: "error", text: t("phone.files.noApp", { name }) });
    },
    onError: (_error, { name }) => tell({ tone: "error", text: t("files.open.failed", { name }) }),
  });
}
