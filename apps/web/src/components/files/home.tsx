import type { Bot } from "@novogent/api/schemas/bots";
import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Folder, FolderPlus } from "lucide-react";
import { useMemo } from "react";

import { BotFace } from "@/components/bot-face";
import { Section } from "@/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { EntryRow, type EntryHandlers } from "./entries";
import { cardRows, HandedRow } from "./handed-over";
import type { BotPlaces } from "./places";
import { botOfFolder, useCollator, useFileTime } from "./shared";

/** How many rows each list of the overview shows before "See all". */
const HANDED_SHOWN = 3;
const RECENT_SHOWN = 4;
/** How many Bots' faces the Bots card stacks before a count of the rest. */
const FACES = 3;

const startOfToday = () => new Date().setHours(0, 0, 0, 0);

/** The words under the Work title on a phone: how many files there are and how many changed today. */
export function useFilesSummary(enabled: boolean): string | null {
  const { t } = useTranslation();
  // Fixed once, so the list is not read again on every render.
  const since = useMemo(startOfToday, []);
  const every = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", sort: "recent", limit: RECENT_SHOWN } }),
    enabled,
    meta: { ownErrorState: true },
  });
  const today = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", since, limit: 1 } }),
    enabled,
    meta: { ownErrorState: true },
  });
  if (!every.data) return null;
  const files = t("files.summary.files", { count: every.data.total });
  return today.data?.total
    ? `${files} · ${t("files.summary.today", { count: today.data.total })}`
    : files;
}

const tile = "flex h-26 w-33 flex-none flex-col justify-between rounded-2xl bg-elevated p-3.5";
const tileName = "truncate font-heading text-subhead leading-5";

/** The Bots' own folders as one tile: the first faces stacked, then how many folders they keep. */
function BotsTile({ bots }: { bots: readonly Bot[] }) {
  const { t } = useTranslation();
  const shown = bots.slice(0, FACES);
  const rest = bots.length - shown.length;
  const name = t("files.places.bots");
  const count = t("files.overview.botFolders", { count: bots.length });
  return (
    <li className="flex-none">
      <Link
        to="/files"
        search={{ path: BOTS_FOLDER }}
        data-place={BOTS_FOLDER}
        className={cn(tile, "pressable shadow-card")}
      >
        <span className="flex items-center">
          {shown.length ? (
            shown.map((bot) => (
              <BotFace
                key={bot.id}
                botId={bot.id}
                hue={hueForBot(bot)}
                size={28}
                className="rounded-full ring-2 ring-elevated not-first:-ms-2"
              />
            ))
          ) : (
            <Folder aria-hidden className="size-6.5" strokeWidth={1.6} />
          )}
          {rest > 0 ? (
            <span className="-ms-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-highlight px-1.5 text-caption font-semibold text-highlight-ink tabular-nums ring-2 ring-elevated">
              +{rest}
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className={tileName}>{name}</span>
          <span className="truncate text-caption text-ink-3">{count}</span>
        </span>
      </Link>
    </li>
  );
}

/** A folder as a tile: how many items it holds, or when it changed where they were not counted. */
function FolderTile({ entry }: { entry: FolderEntry }) {
  const { t } = useTranslation();
  const fileTime = useFileTime();
  const line =
    entry.items !== null
      ? t("files.items", { count: entry.items })
      : entry.at !== null
        ? t("files.changed", { when: fileTime(entry.at) })
        : null;
  return (
    <li data-entry={entry.path} className="flex-none">
      <Link
        to="/files"
        search={{ path: entry.path }}
        data-entry-link
        className={cn(tile, "pressable shadow-card")}
      >
        <Folder aria-hidden className="size-6.5" strokeWidth={1.6} />
        <span className="flex min-w-0 flex-col">
          <span className={tileName}>{entry.name}</span>
          {line ? (
            <span className="truncate text-caption text-ink-3 tabular-nums">{line}</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/**
 * The Files section of the Work tab on a phone, before a folder is open: the folders as a row of
 * tiles (the Bots' own folders first), what Bots handed over lately and the files changed lately.
 */
export function FilesOverview({
  bots,
  places,
  folderLabel,
  handlers,
  onNewFolder,
}: {
  bots: ReadonlyMap<string, Bot>;
  places: BotPlaces;
  folderLabel: (path: string) => string;
  handlers: EntryHandlers;
  onNewFolder: () => void;
}) {
  const { t } = useTranslation();
  const collator = useCollator();
  const root = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: "" } }),
    meta: { ownErrorState: true },
  });
  const botFolders = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: BOTS_FOLDER } }),
    meta: { ownErrorState: true },
  });
  const recent = useQuery({
    ...orpc.files.find.queryOptions({ input: { under: "", sort: "recent", limit: RECENT_SHOWN } }),
    meta: { ownErrorState: true },
  });
  const handed = useQuery({
    ...orpc.files.handedOver.queryOptions(),
    meta: { ownErrorState: true },
  });

  if (root.isError)
    return (
      <LoadError
        message={t("files.loadError")}
        retry={t("common.retry")}
        onRetry={() => void root.refetch()}
      />
    );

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
  const botTiles = [...places.first, ...places.more].filter((bot) => kept.has(bot.id));
  const rows = { ...handlers, picked: null };

  return (
    <div className="flex flex-col gap-4">
      <Section
        title={t("files.places.folders")}
        aside={
          <Link to="/files" search={{ all: true, sort: "name" }} data-place="all">
            {t("files.places.all")}
          </Link>
        }
      >
        {root.isPending ? (
          <ListSkeleton rows={1} />
        ) : (
          <ul className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {bots.size ? <BotsTile bots={botTiles} /> : null}
            {folders.map((entry) => (
              <FolderTile key={entry.path} entry={entry} />
            ))}
            <li className="flex-none">
              <button
                type="button"
                data-action="new-folder"
                onClick={onNewFolder}
                className={cn(tile, "pressable text-start text-ink-2 shadow-card hover:text-ink")}
              >
                <FolderPlus aria-hidden className="size-6.5" strokeWidth={1.6} />
                <span className={tileName}>{t("files.newFolder")}</span>
              </button>
            </li>
          </ul>
        )}
      </Section>
      <Section
        title={t("files.places.handedOver")}
        aside={
          <Link to="/files/handed-over" data-place="handed-over">
            {t("files.seeAll")}
          </Link>
        }
      >
        {handed.isPending ? (
          <ListSkeleton rows={HANDED_SHOWN} />
        ) : handed.isError ? (
          <LoadError
            message={t("files.handedOver.loadError")}
            retry={t("common.retry")}
            onRetry={() => void handed.refetch()}
          />
        ) : handed.data.files.length === 0 ? (
          <EmptyState quiet>{t("files.handedOver.empty")}</EmptyState>
        ) : (
          <ul className={cardRows}>
            {handed.data.files.slice(0, HANDED_SHOWN).map((file) => (
              <HandedRow
                key={`${file.botId}:${file.path}`}
                file={file}
                bot={bots.get(file.botId)}
              />
            ))}
          </ul>
        )}
      </Section>
      <Section
        title={t("files.places.recent")}
        aside={
          <Link to="/files" search={{ all: true }} data-place="recent">
            {t("files.seeAll")}
          </Link>
        }
      >
        {recent.isPending ? (
          <ListSkeleton rows={RECENT_SHOWN} />
        ) : recent.isError ? (
          <LoadError
            message={t("files.loadError")}
            retry={t("common.retry")}
            onRetry={() => void recent.refetch()}
          />
        ) : recent.data.entries.length === 0 ? (
          <EmptyState quiet>{t("files.found.none")}</EmptyState>
        ) : (
          <div className="@container">
            <ul className="card flex flex-col py-1">
              {recent.data.entries.map((entry) => (
                <EntryRow
                  key={entry.path}
                  entry={entry}
                  showFolder
                  bots={bots}
                  folderLabel={folderLabel}
                  handlers={rows}
                />
              ))}
            </ul>
          </div>
        )}
      </Section>
    </div>
  );
}
