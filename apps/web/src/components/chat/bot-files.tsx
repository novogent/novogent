import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { botFolder, type FolderEntry } from "@novogent/api/schemas/files";
import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useEffect, useRef } from "react";

import { FILE_ICONS } from "@/components/files/icons";
import { errorCode, sortEntries, useCollator } from "@/components/files/shared";
import { useRosterWords } from "@/components/roster/words";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { openBeside, type PanelFile } from "./panel-file";

const row =
  "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink";

const parentOf = (folder: string) =>
  folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
const lastOf = (folder: string) => folder.slice(folder.lastIndexOf("/") + 1);

/** The subfolder of `folder` on the way down to `deeper`, or null when `deeper` is not under it. */
function stepToward(folder: string, deeper: string): string | null {
  if (deeper === folder || (folder && !deeper.startsWith(`${folder}/`))) return null;
  const step = (folder ? deeper.slice(folder.length + 1) : deeper).split("/")[0];
  return folder ? `${folder}/${step}` : step;
}

function EntryIcon({ entry }: { entry: FolderEntry }) {
  if (entry.folder)
    return <Folder aria-hidden className="size-4.5 flex-none text-accent" strokeWidth={1.85} />;
  const Icon = FILE_ICONS[fileCategory(entry.name)];
  return <Icon aria-hidden className="size-4.5 flex-none" strokeWidth={1.85} />;
}

/**
 * The Bot's own folder of the working folder (`bots/<profile>/`, where it saves what it makes),
 * beside its chat: folders open in place, a file opens in the panel's reader and a modified click
 * on it opens the Files page. `folder` is the subfolder shown, relative to the Bot's folder, kept by
 * the panel so the place survives a file read over it. It reads the folder again after each turn.
 */
export function BotFiles({
  botId,
  name,
  folder,
  onFolder,
  onFile,
  version,
}: {
  botId: string;
  name: string;
  folder: string;
  onFolder: (folder: string) => void;
  onFile: (file: PanelFile) => void;
  /** Grows when a turn ends, when the Bot may have saved something. */
  version: number;
}) {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const collator = useCollator();
  const root = botFolder(botId);
  const path = folder ? `${root}/${folder}` : root;
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    meta: { ownErrorState: true },
    retry: false,
  });
  const { refetch } = listing;
  useEffect(() => {
    if (version > 0) void refetch();
  }, [version, refetch]);

  // Into a folder focus goes to the way back; back out, to the row of the folder it came from,
  // once the listing shows it.
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(folder);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (shown.current !== folder) {
      const up = stepToward(folder, shown.current);
      focusNext.current =
        up === null ? "[data-bot-files-up]" : `[data-bot-folder="${CSS.escape(up)}"]`;
      shown.current = folder;
    }
    if (focusNext.current === null) return;
    const target = box.current?.querySelector<HTMLElement>(focusNext.current);
    if (!target) return;
    focusNext.current = null;
    target.focus();
  }, [folder, listing.data]);

  const code = listing.isError ? errorCode(listing.error) : null;
  const rootLabel = t("chat.botFiles.root", { name });
  const parentLabel = parentOf(folder) ? lastOf(parentOf(folder)) : rootLabel;
  const entries = sortEntries(listing.data?.entries ?? [], "recent", collator);
  const now = Date.now();

  let body;
  if (listing.isPending) body = <ListSkeleton />;
  else if (code === "SERVICE_UNAVAILABLE")
    body = <p className="px-2.5 py-2 text-footnote text-ink-2">{t("files.noFolder")}</p>;
  else if (code === "NOT_FOUND")
    body = (
      <p className="px-2.5 py-2 text-footnote text-ink-2">
        {folder ? t("chat.botFiles.gone") : t("chat.botFiles.empty", { name })}
      </p>
    );
  else if (listing.isError)
    body = (
      <LoadError
        message={t("chat.botFiles.loadError", { name })}
        onRetry={() => void refetch()}
        botId={botId}
      />
    );
  else if (entries.length === 0)
    body = (
      <p className="px-2.5 py-2 text-footnote text-ink-2">
        {folder ? t("chat.botFiles.emptyFolder") : t("chat.botFiles.empty", { name })}
      </p>
    );
  else
    body = (
      <ul className="flex flex-col gap-px">
        {entries.map((entry) => {
          const inner = (
            <>
              <EntryIcon entry={entry} />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-subhead text-ink">
                  {entry.name}
                </span>
                <span className="block truncate text-caption text-ink-3 tabular-nums">
                  {[
                    entry.folder
                      ? t("files.folder")
                      : entry.size !== null
                        ? fileSize(entry.size, i18n.language)
                        : null,
                    entry.at !== null
                      ? t("files.changed", { when: words.time(entry.at, now) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {entry.folder ? (
                <ChevronRight aria-hidden className="size-4 flex-none text-ink-3 rtl:rotate-180" />
              ) : null}
            </>
          );
          const inside = entry.path.slice(root.length + 1);
          return (
            <li key={entry.path}>
              {entry.folder ? (
                <button
                  type="button"
                  data-bot-folder={inside}
                  onClick={() => onFolder(inside)}
                  className={row}
                >
                  {inner}
                </button>
              ) : (
                <Link
                  to="/files/view"
                  search={{ path: entry.path }}
                  onClick={(event) =>
                    openBeside(event, onFile, { kind: "folder", path: entry.path })
                  }
                  data-bot-file={entry.name}
                  className={row}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    );

  return (
    <div ref={box} data-bot-files={folder} className="flex flex-col gap-2 px-2 pt-1">
      <div className="flex min-h-9 items-center gap-1 ps-0.5">
        {folder ? (
          <IconButton
            data-bot-files-up
            onClick={() => onFolder(parentOf(folder))}
            label={t("chat.botFiles.up", { folder: parentLabel })}
            size="sm"
          >
            <ChevronLeft aria-hidden className="rtl:rotate-180" strokeWidth={2} />
          </IconButton>
        ) : null}
        <h3
          dir="auto"
          className="min-w-0 flex-1 truncate px-1 text-footnote font-semibold text-ink-2"
        >
          {folder ? lastOf(folder) : rootLabel}
        </h3>
        <Link
          to="/files"
          search={{ path }}
          data-bot-files-page
          aria-label={t("chat.botFiles.onFilesPage")}
          title={t("chat.botFiles.onFilesPage")}
          className={iconButtonVariants({ size: "sm" })}
        >
          <FolderOpen aria-hidden strokeWidth={1.85} />
        </Link>
      </div>
      {body}
    </div>
  );
}
