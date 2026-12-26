import type { Bot } from "@novogent/api/schemas/bots";
import { botFolder, BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fileSize } from "../chat/attachments.ts";
import { botAbove, botOfFolder, joinPath, nameOf, parentOf, sortEntries } from "../files/folder.ts";
import { FILE_SPANS, type FileSort, type FilesSearch } from "../files/search.ts";
import type { UploadItem } from "../files/uploads.ts";
import { dateFormat, dayKey, daysApart, startOfToday, wallClock } from "../index.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { useUnsaved } from "./unsaved.ts";
import { NAMELESS_BOT, useSayBot } from "./bot-name.ts";
import { useFileNow } from "./file-versions.ts";

const DAY = 24 * 60 * 60 * 1000;
/** How many files a filtered list shows; the walk counts the rest. */
const FOUND_SHOWN = 200;
/** How many files changed lately the overview shows before "See all". */
export const RECENT_SHOWN = 4;
/** The places list this many Bots' folders, or every team lead if there are more. */
const BOTS_LISTED = 8;
/** The most a file may hold to open in the editor: what Hermes's text read returns whole. */
export const EDIT_LIMIT = 512 * 1024;

const ownErrorState = { ownErrorState: true };

/** Each Bot by its company ID, for the Bots' folders; empty until the roster loads. */
export function useFileBots(): ReadonlyMap<string, Bot> {
  const { orpc } = useApi();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: ownErrorState });
  return useMemo(() => new Map((bots.data ?? []).map((bot) => [bot.id, bot])), [bots.data]);
}

/**
 * A Bot's own folder of the working folder, or the `folder` under it, as its chat lists it. It is
 * read again each time `version` grows, when the Bot may have saved something. `code` says why it
 * could not be read.
 */
export function useBotFolder(botId: string, folder: string, version: number) {
  const { orpc } = useApi();
  const root = botFolder(botId);
  const path = folder ? `${root}/${folder}` : root;
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    meta: ownErrorState,
    retry: false,
  });
  const { refetch } = listing;
  useEffect(() => {
    if (version > 0) void refetch();
  }, [version, refetch]);
  return { root, path, listing, code: listing.isError ? errorCode(listing.error) : null };
}

/** A folder's name for a person: a Bot's own folder by the Bot's name. */
export function useFolderLabel(): (path: string) => string {
  const { t } = useTranslation();
  const bots = useFileBots();
  const sayBot = useSayBot();
  return useCallback(
    (path: string) => {
      if (!path) return t("files.home");
      if (path === BOTS_FOLDER) return t("files.places.bots");
      const bot = botOfFolder(path);
      // Until the Bots are read, none of them is said to be gone.
      return bot ? sayBot(bots.size ? bots.get(bot)?.name : NAMELESS_BOT, bot) : nameOf(path);
    },
    [bots, sayBot, t],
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

/** The Bots' folders in two parts: those listed, and those a person unfolds in a large company. */
export interface BotPlaces {
  /** The main Bot, the Bots that lead a team, then others by name. */
  first: readonly Bot[];
  /** The other Bots of a large company, by name. */
  more: readonly Bot[];
}

/**
 * The Bots in the order a person looks for their folders: the company's main Bot, the Bots that
 * lead a team, then the others by name. A large company folds the rest under one row.
 */
export function useBotPlaces(bots: ReadonlyMap<string, Bot>): BotPlaces {
  const { orpc } = useApi();
  const chart = useQuery({ ...orpc.organization.chart.queryOptions(), meta: ownErrorState });
  const collator = useCollator();
  return useMemo(() => {
    const leads = new Set(
      (chart.data?.teams ?? []).flatMap((key) => (key.startsWith("bot:") ? [key.slice(4)] : [])),
    );
    const byName = [...bots.values()].sort((a, b) => collator.compare(a.name, b.name));
    const ahead = [
      ...byName.filter((bot) => bot.isDefault),
      ...byName.filter((bot) => !bot.isDefault && leads.has(bot.id)),
    ];
    const ranked = [...ahead, ...byName.filter((bot) => !ahead.includes(bot))];
    const listed = Math.max(ahead.length, BOTS_LISTED);
    return { first: ranked.slice(0, listed), more: ranked.slice(listed) };
  }, [bots, chart.data, collator]);
}

/** The words over a phone's overview: how many files there are and how many changed today. */
export function useFilesSummary(enabled: boolean): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  // Fixed once, so the list is not read again on every render.
  const since = useMemo(() => startOfToday(Date.now()), []);
  const every = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", sort: "recent", limit: RECENT_SHOWN } }),
    enabled,
    meta: ownErrorState,
  });
  const today = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", since, limit: 1 } }),
    enabled,
    meta: ownErrorState,
  });
  if (!every.data) return null;
  const files = t("files.summary.files", { count: every.data.total });
  return today.data?.total
    ? `${files} · ${t("files.summary.today", { count: today.data.total })}`
    : files;
}

/** What a phone's overview shows: the folders, the Bots that keep one, and the newest files. */
export function useFilesOverview(places: BotPlaces) {
  const { orpc } = useApi();
  const collator = useCollator();
  const root = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: "" } }),
    meta: ownErrorState,
  });
  const botFolders = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: BOTS_FOLDER } }),
    meta: ownErrorState,
  });
  const recent = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", sort: "recent", limit: RECENT_SHOWN } }),
    meta: ownErrorState,
  });
  const handed = useQuery({ ...orpc.files.handedOver.queryOptions(), meta: ownErrorState });
  const folders = (root.data?.entries ?? [])
    .filter((entry) => entry.folder && entry.path !== BOTS_FOLDER)
    .sort((a, b) => collator.compare(a.name, b.name));
  // The Bots whose folders exist, in the order the places list them.
  const kept = new Set(
    (botFolders.data?.entries ?? []).flatMap((entry) => {
      const id = entry.folder ? botOfFolder(entry.path) : null;
      return id ? [id] : [];
    }),
  );
  const bots = [...places.first, ...places.more].filter((bot) => kept.has(bot.id));
  return { root, recent, handed, folders, bots };
}

/**
 * What the Files page lists: one folder's entries, every file under it that passes the filters, or
 * what a search found inside the place. `query` is the text searched, empty for none.
 */
export function useFilesPlace(
  search: FilesSearch,
  { overview, query, inside }: { overview: boolean; query: string; inside: boolean },
) {
  const { orpc } = useApi();
  const collator = useCollator();
  const { path = "", kind, when } = search;
  const flat = Boolean(search.all || kind || when);
  const sort: FileSort = search.sort ?? (flat ? "recent" : "name");
  // Fixed when the filter is picked, so the list is not read again on every render.
  const since = useMemo(() => (when ? Date.now() - FILE_SPANS[when] * DAY : undefined), [when]);
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    enabled: !flat && !overview,
    meta: ownErrorState,
  });
  const found = useQuery({
    ...orpc.files.find.queryOptions({
      input: { under: path, category: kind, since, sort, limit: FOUND_SHOWN },
    }),
    enabled: flat,
    meta: ownErrorState,
  });
  const searched = useQuery({
    ...orpc.files.search.queryOptions({ input: { query, inside, under: path } }),
    enabled: query.length > 0,
    meta: ownErrorState,
  });
  // The entries the list shows, in its order: what "all" picks and what a pick refers to.
  const entries = useMemo(
    () =>
      flat ? (found.data?.entries ?? []) : sortEntries(listing.data?.entries ?? [], sort, collator),
    [flat, found.data, listing.data, sort, collator],
  );
  return { path, flat, sort, listing, found, searched, entries };
}

/** What a list says of an entry: its size or how many items it holds, and when it changed. */
export function useEntryWords(): (entry: FolderEntry) => {
  /** A folder's size is how many items it holds, where its listing counted them. */
  size: string | null;
  /** Its size, or the word Folder for a folder not counted. */
  sized: string | null;
  at: string | null;
  /** The line under the name where a row stacks: where it is, its size and when it changed. */
  meta: (where: string | null) => string;
} {
  const { t, i18n } = useTranslation();
  const fileTime = useFileTime();
  return (entry) => {
    const size = entry.folder
      ? entry.items !== null
        ? t("files.items", { count: entry.items })
        : null
      : entry.size !== null
        ? fileSize(entry.size, i18n.language)
        : null;
    const short = entry.at !== null ? t("files.changed", { when: fileTime(entry.at) }) : null;
    const sized = size ?? (entry.folder ? t("files.folder") : null);
    return {
      size,
      sized,
      at: entry.at !== null ? fileTime(entry.at, true) : null,
      meta: (where) => [where, sized, short].filter(Boolean).join(" · "),
    };
  };
}

/** The Bot whose own folder an entry is, and the Bot whose folder holds a file. */
export function entryBots(entry: FolderEntry, bots: ReadonlyMap<string, Bot>) {
  const own = entry.folder ? botOfFolder(entry.path) : null;
  const holder = entry.folder ? null : botAbove(entry.path);
  return {
    bot: own ? bots.get(own) : undefined,
    holder: holder ? bots.get(holder) : undefined,
  };
}

/** How an upload stands, in the person's words. */
export function useUploadWords(): (item: UploadItem) => string {
  const { t, i18n } = useTranslation();
  const size = (bytes: number) => fileSize(bytes, i18n.language);
  return (item) => {
    switch (item.state) {
      case "queued":
        return t("files.uploads.queued");
      case "sending":
        return t("files.uploads.sending", { sent: size(item.sent), size: size(item.size) });
      case "waiting":
        return t("files.uploads.waiting");
      case "done":
        return t("files.uploads.done");
      case "cancelled":
        return t("files.uploads.cancelled");
      case "failed":
        return item.failure === "too-large"
          ? t("files.uploads.tooLarge")
          : item.failure === "not-allowed"
            ? t("files.uploads.notAllowed")
            : item.failure === "gone"
              ? t("files.uploads.gone")
              : t("files.uploads.connection");
    }
  };
}

/** The refusal of a write, in the person's words. */
export function useRefusal(): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) => {
    const code = errorCode(error);
    if (code === "CONFLICT") return t("files.taken");
    if (code === "FORBIDDEN" || code === "BAD_REQUEST") return t("files.notAllowed");
    return t("files.failed");
  };
}

/** The writes of a folder (make, rename, move, delete with undo), each read again when done. */
export function useFolderWrites() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.files.key() });
  const refusal = useRefusal();
  const refused = (error: unknown) => tell({ tone: "error", text: refusal(error) });
  const restore = useMutation(orpc.files.restore.mutationOptions({ onSettled: refresh }));
  const remove = useMutation(
    orpc.files.remove.mutationOptions({
      onSuccess: ({ undo }, input) =>
        tell({
          tone: "success",
          text: t("files.deleted", { name: nameOf(input.path) }),
          action: {
            label: t("files.undo"),
            onPress: () =>
              restore.mutate(
                { undo },
                {
                  onSuccess: (entry) =>
                    tell({ tone: "success", text: t("files.restored", { name: entry.name }) }),
                  onError: refused,
                },
              ),
          },
        }),
      onError: refused,
      onSettled: refresh,
    }),
  );
  const makeFolder = useMutation(orpc.files.makeFolder.mutationOptions({ onSettled: refresh }));
  const move = useMutation(orpc.files.move.mutationOptions({ onSettled: refresh }));
  // One entry after another, so a refusal names the entry it stopped at and the rest stay put.
  const moveMany = useMutation({
    mutationFn: async ({ paths, parent }: { paths: readonly string[]; parent: string }) => {
      for (const path of paths) {
        if (parentOf(path) === parent || parent === path || parent.startsWith(`${path}/`)) continue;
        await client.files
          .move({ from: path, to: joinPath(parent, nameOf(path)) })
          .catch((error: unknown) => {
            throw Object.assign(new Error("not moved"), { path, reason: refusal(error) });
          });
      }
    },
    onSettled: refresh,
  });
  const restoreMany = useMutation({
    mutationFn: (undos: readonly string[]) =>
      Promise.all(undos.map((undo) => client.files.restore({ undo }))),
    onSuccess: (entries) =>
      tell({ tone: "success", text: t("files.restoredMany", { count: entries.length }) }),
    onError: refused,
    onSettled: refresh,
  });
  // Every entry it can, each with its undo, so one refusal neither stops the rest nor loses the
  // undo of those already gone.
  const removeMany = useMutation({
    mutationFn: async (paths: readonly string[]) => {
      const outcome: { undos: string[]; failed: { path: string; reason: string } | null } = {
        undos: [],
        failed: null,
      };
      for (const path of paths)
        await client.files.remove({ path }).then(
          ({ undo }) => void outcome.undos.push(undo),
          (error: unknown) => {
            outcome.failed ??= { path, reason: refusal(error) };
          },
        );
      return outcome;
    },
    onSuccess: ({ undos, failed }) => {
      if (undos.length)
        tell({
          tone: "success",
          text: t("files.deletedMany", { count: undos.length }),
          action: { label: t("files.undo"), onPress: () => restoreMany.mutate(undos) },
        });
      if (failed)
        tell({
          tone: "error",
          text: t("files.notDeleted", { name: nameOf(failed.path), reason: failed.reason }),
        });
    },
    onSettled: refresh,
  });
  return { remove, makeFolder, move, moveMany, removeMany };
}

/** Where a refused move stopped, in the person's words. */
export function notMoved(error: unknown): { path: string; reason: string } | null {
  return typeof error === "object" && error && "path" in error && "reason" in error
    ? { path: String(error.path), reason: String(error.reason) }
    : null;
}

/** What a person is doing to an entry through a sheet. */
export type Editing =
  | { kind: "new-folder" }
  | { kind: "rename"; entry: FolderEntry }
  | { kind: "move"; entries: FolderEntry[] };

/**
 * The write behind an open sheet of a folder: a new folder in `path`, a rename or a move. A refusal
 * is `error`, which the sheet shows while it stays open; `close` runs once the write is done.
 */
export function useEntryEdit(path: string, close: () => void, onMoved?: () => void) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const refusal = useRefusal();
  const writes = useFolderWrites();
  const [error, setError] = useState<string | null>(null);
  const end = () => {
    setError(null);
    close();
  };
  const done = (text: string) => {
    end();
    tell({ tone: "success", text });
  };
  const fail = (failure: unknown) => setError(refusal(failure));
  return {
    error,
    pending: writes.makeFolder.isPending || writes.move.isPending || writes.moveMany.isPending,
    end,
    make: (name: string) =>
      writes.makeFolder.mutate(
        { parent: path, name },
        { onSuccess: (entry) => done(t("files.made", { name: entry.name })), onError: fail },
      ),
    rename: (entry: FolderEntry, name: string) =>
      name === entry.name
        ? end()
        : writes.move.mutate(
            { from: entry.path, to: joinPath(parentOf(entry.path), name) },
            {
              onSuccess: (renamed) => done(t("files.renamed", { name: renamed.name })),
              onError: fail,
            },
          ),
    move: (entries: readonly FolderEntry[], parent: string) =>
      writes.moveMany.mutate(
        { paths: entries.map((entry) => entry.path), parent },
        {
          onSuccess: () => {
            onMoved?.();
            const folder = parent ? nameOf(parent) : t("files.home");
            done(
              entries.length === 1
                ? t("files.moved", { folder })
                : t("files.movedMany", { count: entries.length, folder }),
            );
          },
          onError: (failure) => {
            const stopped = notMoved(failure);
            setError(
              stopped
                ? t("files.notMoved", { name: nameOf(stopped.path), reason: stopped.reason })
                : refusal(failure),
            );
          },
        },
      ),
  };
}

/** The folders a move can go into from `at`; a folder never goes inside itself. */
export function useMoveFolders(entries: readonly FolderEntry[]) {
  const { orpc } = useApi();
  const label = useFolderLabel();
  const [at, setAt] = useState(parentOf(entries[0]?.path ?? ""));
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: at } }),
    meta: ownErrorState,
  });
  const moved = entries.filter((entry) => entry.folder).map((entry) => entry.path);
  const folders = (listing.data?.entries ?? []).filter(
    (entry) =>
      entry.folder &&
      !moved.some((path) => entry.path === path || entry.path.startsWith(`${path}/`)),
  );
  return {
    at,
    setAt,
    listing,
    folders,
    label,
    /** Every entry is in this folder already, so nothing would move. */
    already: entries.every((entry) => parentOf(entry.path) === at),
  };
}

/** The file's entry and, in the order its folder lists by name, the files before and after it. */
export function useFileEntry(path: string) {
  const { orpc } = useApi();
  const collator = useCollator();
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: parentOf(path) } }),
    meta: ownErrorState,
  });
  const files = sortEntries(
    listing.data?.entries.filter((each) => !each.folder) ?? [],
    "name",
    collator,
  );
  const at = files.findIndex((each) => each.path === path);
  return {
    listing,
    entry: files[at],
    previous: at > 0 ? files[at - 1] : undefined,
    next: at >= 0 ? files[at + 1] : undefined,
    code: listing.isError ? errorCode(listing.error) : null,
  };
}

const textPlace = (path: string) => `file/${path}`;

/** Whether a file's editor is open; one left with unsaved text is open again on the way back. */
export function useEditing(path: string): [boolean, (editing: boolean) => void] {
  const [draft] = useUnsaved(textPlace(path));
  return useState(draft !== null);
}

/**
 * A text file being edited. A save replaces the file without asking and offers Undo, which writes
 * the old text back; a file changed since it opened is refused (`changed`) rather than overwritten.
 */
export function useTextEdit(path: string, onDone: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const file = useQuery({
    ...orpc.files.readText.queryOptions({ input: { path } }),
    staleTime: 0,
    gcTime: 0,
    meta: ownErrorState,
  });
  // What the person typed, on the version they began with: the file may be read again meanwhile, and
  // a save must still be checked against that one. Null shows the file as read.
  const [draft, setDraft] = useUnsaved<{ text: string; version: string }>(textPlace(path));
  // The version whose offer the person put away to go on with their own text.
  const [kept, setKept] = useState<string | null>(null);
  const look = useFileNow({ kind: "folder", path }).data;
  const onDisk = look?.state === "here" ? `${look.at}:${look.size}` : null;
  const seen = useRef<string | null>(null);
  const { refetch: readAgain } = file;
  useEffect(() => {
    if (onDisk === null) return;
    if (seen.current !== null && seen.current !== onDisk) void readAgain();
    seen.current = onDisk;
  }, [onDisk, readAgain]);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.files.key() });
    void queryClient.invalidateQueries({ queryKey: ["files", "text", path] });
  };
  const save = useMutation({
    mutationFn: (input: { text: string; version: string }) =>
      client.files.writeText({ path, ...input }),
    onSuccess: ({ version: saved }) => {
      const before = file.data?.text ?? "";
      refresh();
      setDraft(null);
      onDone();
      tell({
        tone: "success",
        text: t("files.view.saved", { name: nameOf(path) }),
        action: {
          label: t("files.view.undo"),
          onPress: () =>
            void client.files.writeText({ path, text: before, version: saved }).then(
              () => {
                refresh();
                tell({ tone: "success", text: t("files.view.undone") });
              },
              () => tell({ tone: "error", text: t("files.view.saveError") }),
            ),
        },
      });
    },
  });
  const text = draft?.text ?? file.data?.text ?? "";
  const read = file.data?.version;
  return {
    file,
    text,
    setText: (typed: string) =>
      setDraft((now) => {
        const version = now?.version ?? read;
        return version === undefined ? now : { text: typed, version };
      }),
    unchanged: text === file.data?.text,
    save: () => {
      if (draft) save.mutate(draft);
    },
    saving: save.isPending,
    failed: save.isError,
    changed: save.isError && errorCode(save.error) === "CONFLICT",
    /** The file changed under what the person typed; without a word typed the new text just shows. */
    newer: draft !== null && read !== undefined && draft.version !== read && kept !== read,
    gone: look?.state === "gone",
    keepMine: () => setKept(read ?? null),
    /** Ends the edit without its text. */
    cancel: () => {
      setDraft(null);
      onDone();
    },
    reload: () => {
      save.reset();
      setDraft(null);
      void file.refetch();
    },
  };
}
