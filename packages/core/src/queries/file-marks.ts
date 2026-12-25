import type { AppRouterClient } from "@novogent/api/routers/index";
import type { AppSummary } from "@novogent/api/schemas/apps";
import type { DraftQuote } from "@novogent/api/schemas/drafts";
import type { FileMark, MarkPlace, PartRole } from "@novogent/api/schemas/file-marks";
import type { FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { clockOf, type MarkSending } from "../chat/file-marks.ts";
import { parentOf } from "../files/folder.ts";
import { sameVersion } from "../files/versions.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";

/** What a part of a page is, in the person's language. */
export function usePartName(): (role: PartRole) => string {
  const { t } = useTranslation();
  return useCallback(
    (role) => {
      switch (role) {
        case "list item":
          return t("files.point.part.listItem");
        case "table row":
          return t("files.point.part.tableRow");
        case "table cell":
          return t("files.point.part.tableCell");
        default:
          return t(`files.point.part.${role}`);
      }
    },
    [t],
  );
}

/** Where a comment stands in its file, in the person's language. */
export function usePlaceText(): (place: MarkPlace) => string {
  const { t } = useTranslation();
  const partName = usePartName();
  return useCallback(
    (place) => {
      switch (place.kind) {
        case "words":
          if (!place.lines) return t("files.marks.place.words");
          return place.lines.from === place.lines.to
            ? t("files.marks.place.line", place.lines)
            : t("files.marks.place.lines", place.lines);
        case "page":
          return t("files.marks.place.page", { page: place.page });
        case "cells": {
          const cells =
            place.from === place.to
              ? place.from
              : t("files.marks.place.range", { from: place.from, to: place.to });
          return place.sheet === null
            ? cells
            : t("files.marks.place.sheet", { sheet: place.sheet, cells });
        }
        case "time":
          return clockOf(place.at);
        case "point":
          return t("files.marks.place.point");
        case "box":
          return t("files.marks.place.box");
        case "part":
          return partName(place.role);
        case "screen":
          return t("files.marks.place.screen");
        case "file":
          return t("files.marks.place.file");
      }
    },
    [t, partName],
  );
}

/** The folders of the working folder that hold the files marked in `quotes`. */
const foldersOf = (quotes: readonly DraftQuote[]): string[] => [
  ...new Set(
    quotes.flatMap(({ mark }) => (mark?.file.kind === "folder" ? [parentOf(mark.file.path)] : [])),
  ),
];

const marksApp = (quotes: readonly DraftQuote[]) =>
  quotes.some(({ mark }) => mark?.file.kind === "app");

/**
 * What became of a marked file or app, given its folder's entries and the apps the person opens;
 * nothing while they are not known.
 */
function changeOf(
  mark: FileMark | undefined,
  entriesOf: (folder: string) => readonly FolderEntry[] | undefined,
  apps: readonly AppSummary[] | undefined,
): MarkSending["change"] {
  if (mark?.file.kind === "app") {
    const { app: name, version } = mark.file;
    if (!apps) return undefined;
    const app = apps.find((each) => each.name === name);
    return !app ? "gone" : app.version === version ? undefined : "changed";
  }
  if (mark?.file.kind !== "folder") return undefined;
  const { path } = mark.file;
  const entries = entriesOf(parentOf(path));
  if (!entries) return undefined;
  const entry = entries.find((each) => each.path === path && !each.folder);
  if (!entry) return "gone";
  return mark.version.at !== null && entry.at !== null && !sameVersion(entry, mark.version)
    ? "changed"
    : undefined;
}

/** Which marked files and apps changed or went away since, by the quote's id, as their folders are listed. */
export function useMarkChanges(
  quotes: readonly DraftQuote[],
): ReadonlyMap<string, NonNullable<MarkSending["change"]>> {
  const { orpc } = useApi();
  const folders = useMemo(() => foldersOf(quotes), [quotes]);
  const listings = useQueries({
    queries: folders.map((path) => ({
      ...orpc.files.list.queryOptions({ input: { path } }),
      retry: false,
      meta: { ownErrorState: true },
    })),
  });
  const apps = useQuery({
    ...orpc.apps.list.queryOptions(),
    enabled: marksApp(quotes),
    meta: { ownErrorState: true },
  }).data;
  const entriesOf = (folder: string) => {
    const listing = listings[folders.indexOf(folder)];
    if (listing?.isError) return errorCode(listing.error) === "NOT_FOUND" ? [] : undefined;
    return listing?.data?.entries;
  };
  return new Map(
    quotes.flatMap(({ id, mark }) => {
      const change = changeOf(mark, entriesOf, apps);
      return change ? [[id, change] as const] : [];
    }),
  );
}

/**
 * The same, read afresh as the message goes. A folder that cannot be read says nothing: the comment
 * still names the version it was made on.
 */
export async function readMarkChanges(
  client: AppRouterClient,
  quotes: readonly DraftQuote[],
): Promise<Map<string, MarkSending>> {
  const listed = new Map<string, readonly FolderEntry[]>();
  const [apps] = await Promise.all([
    marksApp(quotes) ? client.apps.list().catch(() => undefined) : undefined,
    ...foldersOf(quotes).map(async (path) => {
      try {
        listed.set(path, (await client.files.list({ path })).entries);
      } catch (error) {
        if (errorCode(error) === "NOT_FOUND") listed.set(path, []);
      }
    }),
  ]);
  return new Map(
    quotes.flatMap(({ id, mark }): [string, MarkSending][] => {
      const change = changeOf(mark, (folder) => listed.get(folder), apps);
      return change ? [[id, { change }]] : [];
    }),
  );
}
