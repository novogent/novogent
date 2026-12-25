import type { FileNow } from "@novogent/api/schemas/files";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import type { ChatFileDoor } from "../files/chat-files.ts";
import { parentOf } from "../files/folder.ts";
import {
  followVersion,
  sameVersion,
  type FileVersion,
  type VersionView,
} from "../files/versions.ts";
import { useApi } from "./api.ts";

/** How often an open file is looked at again while its window shows. */
const LOOK_MS = 10_000;
/** How long an open file says that it was just updated. */
const UPDATED_MS = 8_000;

/** A file a person has open: one of the working folder, or one a chat named. */
export type OpenFile =
  | { kind: "folder"; path: string }
  | { kind: "chat"; botId: string; door: ChatFileDoor; path: string };

/**
 * What became of an open file, looked at every ten seconds while its window shows, on coming back
 * to it and each time `turns` grows, when a Bot may have changed it.
 */
export function useFileNow(file: OpenFile, turns = 0) {
  const { client } = useApi();
  const look = useQuery({
    queryKey: [
      "file-now",
      ...(file.kind === "folder" ? [file.path] : [file.botId, file.door, file.path]),
    ],
    queryFn: ({ signal }): Promise<FileNow> =>
      file.kind === "folder"
        ? client.files.version({ path: file.path }, { signal })
        : client.files.chatVersion(
            { botId: file.botId, door: file.door, path: file.path },
            { signal },
          ),
    refetchInterval: ({ state }) => (state.data?.state === "unknown" ? false : LOOK_MS),
    // A chat gives the same file a newer address; what was known holds until that one answers.
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    meta: { ownErrorState: true },
  });
  const { refetch } = look;
  useEffect(() => {
    if (turns > 0) void refetch();
  }, [turns, refetch]);
  return look;
}

/** What an open file shows of its versions, and what its reader says of them. */
export interface OpenVersion {
  shown: FileVersion;
  /** False while the version to read first is not known yet. */
  ready: boolean;
  /** `newer` waits to be asked for, `gone` keeps the last view, `closed` opens from here no more. */
  notice: "updated" | "newer" | "gone" | "closed" | null;
  /** The person commented on the version that shows. */
  held: boolean;
  showNewest: () => void;
  /** Stops offering the newer version, until there is another. */
  keep: () => void;
}

/**
 * The version of an open file its reader shows. `listed` is what its list or chat said of it,
 * `inPlace` whether a newer one may take its place, and `heldBy` whether a comment stands on a
 * version.
 */
export function useOpenVersion(
  file: OpenFile,
  listed: FileVersion,
  how: { inPlace: boolean; heldBy: (shown: FileVersion) => boolean; turns?: number },
): OpenVersion {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const look = useFileNow(file, how.turns);
  const now = look.data;
  const [view, setView] = useState<VersionView>({
    shown: listed,
    opened: false,
    updatedAt: null,
  });
  const [kept, setKept] = useState<FileVersion | null>(null);
  const looked = look.isFetched;
  // A list names a file's older version for a while after the file went away, so it is not asked then.
  const last = view.opened && (file.kind === "chat" || now?.state === "gone");
  const { at, size } = now?.state === "here" ? now : last ? view.shown : listed;
  const held = how.heldBy(view.shown);
  const { inPlace } = how;
  useEffect(() => {
    setView((was) => followVersion(was, { at, size }, { looked, inPlace, held, now: Date.now() }));
  }, [at, size, looked, inPlace, held]);

  const { updatedAt } = view;
  useEffect(() => {
    if (updatedAt === null) return;
    const timer = setTimeout(
      () => setView((was) => (was.updatedAt === updatedAt ? { ...was, updatedAt: null } : was)),
      UPDATED_MS,
    );
    return () => clearTimeout(timer);
  }, [updatedAt]);

  // The list around the reader names the file's time and size too.
  const folder = file.kind === "folder" ? parentOf(file.path) : null;
  const stale = now?.state === "here" && !sameVersion(now, listed);
  useEffect(() => {
    if (stale && folder !== null && at !== null)
      void queryClient.invalidateQueries({
        queryKey: orpc.files.list.queryKey({ input: { path: folder } }),
      });
  }, [stale, folder, at, size, queryClient, orpc]);

  const newest = { at, size };
  // One that takes its place by itself does so right after this drawing, without an offer.
  const newer = view.opened && (held || !inPlace) && !sameVersion(view.shown, newest);
  const showNewest = useCallback(
    () => setView({ shown: { at, size }, opened: true, updatedAt: null }),
    [at, size],
  );
  const notice =
    now?.state === "gone" || now?.state === "closed"
      ? now.state
      : newer && !(kept && sameVersion(kept, newest))
        ? "newer"
        : updatedAt !== null
          ? "updated"
          : null;
  return {
    shown: view.shown,
    ready: looked || listed.at !== null,
    notice,
    held,
    showNewest,
    keep: () => setKept(newest),
  };
}
