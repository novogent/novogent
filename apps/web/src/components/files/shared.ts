import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import { BOTS_FOLDER, type FolderEntry, UPLOAD_CHUNK_BYTES } from "@novogent/api/schemas/files";
import { createUploads, dateFormat, dayKey, daysApart, wallClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import type { FileSort } from "./search";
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

export const parentOf = (path: string) =>
  path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const joinPath = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

export const errorCode = (error: unknown) =>
  typeof error === "object" && error && "code" in error ? String(error.code) : null;

/** The Bot whose own folder `path` is (`bots/<botId>`), or null for any other path. */
export function botOfFolder(path: string): string | null {
  const [top, bot, ...rest] = path.split("/");
  return top === BOTS_FOLDER && bot && COMPANY_BOT_ID.test(bot) && rest.length === 0 ? bot : null;
}

/** The Bot whose folder holds `path`, at any depth, or null outside the Bots' folders. */
export function botAbove(path: string): string | null {
  const [top, bot] = path.split("/");
  return top === BOTS_FOLDER && bot && COMPANY_BOT_ID.test(bot) ? bot : null;
}

/** Each Bot by its company ID, for the Bots' folders; empty until the roster loads. */
export function useFileBots(): ReadonlyMap<string, Bot> {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return useMemo(() => new Map((bots.data ?? []).map((bot) => [bot.id, bot])), [bots.data]);
}

/** A folder's name for a person: a Bot's own folder by the Bot's name. */
export function useFolderLabel(): (path: string) => string {
  const { t } = useTranslation();
  const bots = useFileBots();
  return useCallback(
    (path: string) => {
      if (!path) return t("files.home");
      if (path === BOTS_FOLDER) return t("files.places.bots");
      const bot = botOfFolder(path);
      return (bot && bots.get(bot)?.name) || nameOf(path);
    },
    [bots, t],
  );
}

/**
 * When a file changed, by the calendar rather than the clock: the time today, then "Yesterday",
 * the weekday within the week and the date after it. `long` adds the time to each of the first
 * three, as a list's own column shows it.
 */
export function useFileTime(): (at: number, long?: boolean) => string {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const clock = dateFormat(i18n.language, { hour: "numeric", minute: "2-digit" });
    const weekday = dateFormat(i18n.language, { weekday: "short" });
    const day = dateFormat(i18n.language, { day: "numeric", month: "short" });
    const dayYear = dateFormat(i18n.language, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return (at, long = false) => {
      const now = Date.now();
      const days = daysApart(dayKey(at), dayKey(now));
      const time = clock.format(at);
      if (days <= 0) return long ? t("files.when.today", { time }) : time;
      if (days === 1)
        return long ? t("files.when.yesterdayAt", { time }) : t("files.when.yesterday");
      if (days < 7)
        return long
          ? t("files.when.weekday", { day: weekday.format(at), time })
          : weekday.format(at);
      return (wallClock(at).y === wallClock(now).y ? day : dayYear).format(at);
    };
  }, [i18n.language, t]);
}

/** Names compared as a person reads them: "file 2" before "file 10", case aside. */
export function useCollator(): Intl.Collator {
  const { i18n } = useTranslation();
  return useMemo(
    () => new Intl.Collator(i18n.language, { numeric: true, sensitivity: "base" }),
    [i18n.language],
  );
}

/** Folders first, then the order the person chose; names compare as a person reads them. */
export function sortEntries(
  entries: readonly FolderEntry[],
  sort: FileSort,
  collator: Intl.Collator,
) {
  return [...entries].sort((a, b) => {
    if (a.folder !== b.folder) return a.folder ? -1 : 1;
    const byName = collator.compare(a.name, b.name);
    if (sort === "recent") return (b.at ?? 0) - (a.at ?? 0) || byName;
    if (sort === "size") return (b.size ?? 0) - (a.size ?? 0) || byName;
    return byName;
  });
}
