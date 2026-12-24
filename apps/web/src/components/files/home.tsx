import type { Bot } from "@novogent/api/schemas/bots";
import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import {
  type BotPlaces,
  RECENT_SHOWN,
  useFilesOverview,
  useFileTime,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Folder, FolderPlus } from "lucide-react";

import { FaceRow } from "@/components/group/faces";
import { Section } from "@/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

import { EntryRow, type EntryHandlers } from "./entries";
import { cardRows, HandedRow } from "./handed-over";

/** How many files handed over show before "See all". */
const HANDED_SHOWN = 3;
/** How many Bots' faces the Bots card stacks before a count of the rest. */
const FACES = 3;

const tile =
  "flex h-26 w-33 flex-none flex-col justify-between rounded-2xl focus-visible:-outline-offset-2 bg-elevated p-3.5";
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
            <FaceRow size={28} faces={shown.map((bot) => ({ id: bot.id, hue: hueForBot(bot) }))} />
          ) : (
            <Folder aria-hidden className="size-6.5" strokeWidth={1.6} />
          )}
          {rest > 0 ? (
            <span className="ms-1 flex h-7 min-w-7 items-center justify-center rounded-full bg-highlight px-1.5 text-caption font-semibold text-highlight-ink tabular-nums">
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
  const { root, recent, handed, folders, bots: botTiles } = useFilesOverview(places);

  if (root.isError)
    return (
      <LoadError
        message={t("files.loadError")}
        retry={t("common.retry")}
        onRetry={() => void root.refetch()}
      />
    );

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
          <ul className="-mx-4 -mt-1 flex gap-2.5 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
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
