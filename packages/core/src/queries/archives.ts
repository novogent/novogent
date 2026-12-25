import { ARCHIVE_PICKED_MAX } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { fileSize } from "../chat/attachments.ts";
import { archiveName } from "../files/archive.ts";
import { nameOf } from "../files/folder.ts";
import { useApi } from "./api.ts";

/** How a download or an unpacking goes, for one line that stays until the next replaces it. */
export type ArchiveProgress = {
  state: "working" | "done" | "failed";
  text: string;
  /** What to do with the result, such as opening the new folder. */
  action?: { label: string; onPress: () => void };
};

/** What each app does its own way for a zip. */
export interface ArchivePlatform {
  /** Fetches the entries as one zip and hands it to the person as `name`, telling the bytes so far. */
  save: (paths: readonly string[], name: string, onBytes: (bytes: number) => void) => Promise<void>;
  /** Draws the line `id` names. */
  say: (id: string, progress: ArchiveProgress) => void;
  /** Keeps the page while something runs; the function it returns lets go. */
  hold: () => () => void;
  /** Opens a folder of the working folder. */
  open: (path: string) => void;
}

/** A line that changes more often than this only flickers. */
const SAY_MS = 500;

/**
 * Downloading a folder or several picked entries as one zip, counted first, and unpacking a zip
 * into a new folder beside it.
 */
export function useArchives({ save, say, hold, open }: ArchivePlatform) {
  const { t, i18n } = useTranslation();
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const size = (bytes: number) => fileSize(bytes, i18n.language);
  const withLeftOut = (text: string, count: number) =>
    count ? `${text} ${t("files.archive.leftOut", { count })}` : text;

  /** `say` for progress, at most every half second. */
  const paced = (id: string) => {
    let at = 0;
    return (text: string) => {
      if (Date.now() - at < SAY_MS) return;
      at = Date.now();
      say(id, { state: "working", text });
    };
  };

  const download = useMutation({
    mutationFn: async (paths: readonly string[]) => {
      const name = archiveName(paths, t("files.home"));
      const id = `archive:${name}`;
      const failed = (text: string) => say(id, { state: "failed", text });
      if (paths.length > ARCHIVE_PICKED_MAX) return failed(t("files.archive.tooMany"));
      const release = hold();
      try {
        say(id, { state: "working", text: t("files.archive.counting") });
        const found = await client.files.measure({ paths: [...paths] });
        if (found.tooLarge)
          return failed(
            t("files.archive.tooLarge", {
              files: t("files.summary.files", { count: found.files }),
              size: size(found.bytes),
            }),
          );
        if (!found.files) return failed(withLeftOut(t("files.archive.empty"), found.leftOut));
        say(id, { state: "working", text: t("files.archive.preparing", { name }) });
        const progress = paced(id);
        await save(paths, name, (bytes) =>
          progress(t("files.archive.downloading", { name, size: size(bytes) })),
        );
        say(id, {
          state: "done",
          text: withLeftOut(t("files.archive.downloaded", { name }), found.leftOut),
        });
      } catch {
        failed(t("files.downloadFailed", { name }));
      } finally {
        release();
      }
    },
  });

  const unpack = useMutation({
    mutationFn: async (path: string) => {
      const name = nameOf(path);
      const id = `unpack:${path}`;
      const failed = (text: string) => say(id, { state: "failed", text });
      const release = hold();
      try {
        say(id, { state: "working", text: t("files.archive.opening", { name }) });
        const progress = paced(id);
        const events = await client.files.unpack({ path, language: i18n.language });
        for await (const event of events) {
          if (event.type === "progress") {
            const { done, total } = event;
            progress(t("files.archive.unpacking", { name, done, count: total }));
            continue;
          }
          if (event.type === "refused")
            return failed(t(`files.archive.refused.${event.reason}`, { name }));
          const { entry, leftOut } = event;
          return say(id, {
            state: "done",
            text: withLeftOut(t("files.archive.unpacked", { name: entry.name }), leftOut),
            action: { label: t("files.archive.open"), onPress: () => open(entry.path) },
          });
        }
        failed(t("files.archive.refused.failed", { name }));
      } catch {
        failed(t("files.archive.refused.failed", { name }));
      } finally {
        release();
        void queryClient.invalidateQueries({ queryKey: orpc.files.key() });
      }
    },
  });

  return { download, unpack };
}
