import {
  VERSION_DAYS,
  VERSION_SPACES,
  VERSIONS_MAX,
  type FileVersionItem,
  type HeldVersions,
} from "@novogent/api/schemas/file-versions";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { fileSize } from "../chat/attachments.ts";
import { dateFormat, dayKey, daysApart } from "../index.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";
import { useFileTime } from "./files.ts";
import { useAccessStatus } from "./settings.ts";

/** Names a version's content in the query cache; it never changes under one. */
export const handedVersionKey = (id: string, version?: string) =>
  version ? (["handed-version", id, version] as const) : (["handed-version", id] as const);

/** What a list says of a file's kept versions; null where none is kept. */
export function useVersionsLine() {
  const { t } = useTranslation();
  return useCallback(
    (held: HeldVersions | undefined): { id: string; text: string; several: boolean } | null => {
      if (!held?.count) return null;
      const { id, count, others } = held;
      return {
        id,
        text:
          count === 1 && others > 0
            ? t("files.versions.beside", { count: others })
            : t("files.versions.count", { count }),
        /** There is something to compare: another version, or a file of nearly its name. */
        several: count > 1 || others > 0,
      };
    },
    [t],
  );
}

const PROBLEMS = {
  ELSEWHERE: "files.versions.problem.elsewhere",
  CHANGED: "files.versions.problem.changed",
  GONE: "files.versions.problem.gone",
} as const;

const isProblem = (code: string): code is keyof typeof PROBLEMS => Object.hasOwn(PROBLEMS, code);

/** When a version came to be, always with its time: several of one day must read apart. */
function useVersionTime(): (at: number) => string {
  const { i18n } = useTranslation();
  const fileTime = useFileTime();
  return useMemo(() => {
    const dated = dateFormat(i18n.language, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    return (at) =>
      daysApart(dayKey(at), dayKey(Date.now())) < 7 ? fileTime(at, true) : dated.format(at);
  }, [i18n.language, fileTime]);
}

/** A version as the file's page lists it. */
export interface VersionRow {
  version: FileVersionItem;
  when: string;
  /** How it came to be, and its size. */
  about: string;
  newest: boolean;
}

/**
 * The page of a file a Bot handed over: its versions, the one that shows, and what the person does
 * with them. Going back adds a version, and its notice offers the way back.
 */
export function useHandedFile(id: string) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const timeOf = useVersionTime();
  const file = useQuery({
    ...orpc.fileVersions.read.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
  });
  const [picked, setPicked] = useState<string | null>(null);
  const refreshList = () =>
    void queryClient.invalidateQueries({ queryKey: orpc.files.handedOver.key() });

  // Declared with its type, because the mutation names it while its own type is inferred.
  function goTo(version: string): void {
    use.mutate(version);
  }
  const use = useMutation({
    mutationFn: (version: string) => client.fileVersions.use({ id, version }),
    onSuccess: ({ before }) => {
      // The newest shows again: it now holds what was asked for.
      setPicked(null);
      refreshList();
      void queryClient.invalidateQueries({
        queryKey: orpc.fileVersions.read.key({ input: { id } }),
      });
      tell({
        text: t("files.versions.used"),
        ...(before ? { action: { label: t("files.undo"), onPress: () => goTo(before) } } : {}),
      });
    },
    onError: (error) => {
      const code = errorCodeOf(error);
      tell({
        tone: "error",
        text: t(code && isProblem(code) ? PROBLEMS[code] : "files.versions.problem.failed"),
      });
    },
  });
  const forget = useMutation({
    mutationFn: () => client.fileVersions.forget({ id }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: handedVersionKey(id) });
      refreshList();
      tell({ text: t("files.versions.forgotten") });
    },
    onError: () => tell({ tone: "error", text: t("files.versions.forgetFailed") }),
  });

  const aboutOf = ({ rowId, back, size, kept }: FileVersionItem): string => {
    const how = back
      ? back.by
        ? t("files.versions.back", { name: back.by, when: timeOf(back.to) })
        : t("files.versions.backUnnamed", { when: timeOf(back.to) })
      : t(rowId === null ? "files.versions.found" : "files.versions.handed");
    const parts = [how, fileSize(size, i18n.language)];
    if (!kept) parts.push(t("files.versions.tooLarge"));
    return parts.join(" · ");
  };
  const rows = (file.data?.versions ?? []).map((version, index): VersionRow => ({
    version,
    when: timeOf(version.at),
    about: aboutOf(version),
    newest: index === 0,
  }));
  const kept = rows.filter(({ version }) => version.kept);
  const code = errorCodeOf(file.error);
  return {
    file,
    /** The file, its chat or its versions are gone, or were never this person's. */
    missing: code === "NOT_FOUND" || code === "BAD_REQUEST" || code === "FORBIDDEN",
    rows,
    /** The version that shows: the one picked, else the newest that was kept. */
    shown: kept.find(({ version }) => version.id === picked) ?? kept[0] ?? null,
    pick: setPicked,
    note: t("files.versions.note", { max: VERSIONS_MAX, days: VERSION_DAYS }),
    use,
    forget,
  };
}

const GB = 1024 ** 3;

/** How much all kept versions may take, for an owner; null for anybody else and until it is read. */
export function useVersionSpace() {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { owner } = useAccessStatus();
  const space = useQuery({
    ...orpc.fileVersions.space.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
  const set = useMutation({
    mutationFn: (limit: number) => client.fileVersions.setSpace({ limit }),
    onSuccess: (now) => queryClient.setQueryData(orpc.fileVersions.space.queryKey(), now),
    onError: () => tell({ tone: "error", text: t("files.versions.space.failed") }),
  });
  if (!owner || !space.data) return null;
  const sizeOf = (bytes: number) =>
    bytes >= GB
      ? new Intl.NumberFormat(i18n.language, {
          style: "unit",
          unit: "gigabyte",
          maximumFractionDigits: 1,
        }).format(bytes / GB)
      : fileSize(bytes, i18n.language);
  return {
    value: String(set.isPending ? set.variables : space.data.limit),
    options: VERSION_SPACES.map((bytes) => ({ value: String(bytes), label: sizeOf(bytes) })),
    note: t("files.versions.space.note", {
      used: space.data.used > 0 ? sizeOf(space.data.used) : t("files.versions.space.nothing"),
    }),
    busy: set.isPending,
    set: (value: string) => set.mutate(Number(value)),
  };
}
