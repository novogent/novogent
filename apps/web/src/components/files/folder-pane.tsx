import type { Bot } from "@novogent/api/schemas/bots";
import { BOTS_FOLDER, botFolder } from "@novogent/api/schemas/files";
import { type FilesSearch, placeOf } from "@novogent/core";
import { type BotPlaces, useCollator } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Clock, Folder, Inbox, type LucideIcon } from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { CountPill } from "@/components/shell/chats-badge";
import { orpc } from "@/utils/orpc";

import { useFolderDrop } from "./drag";

const row =
  "flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-full px-2.5 text-body outline-none focus-visible:z-1 focus-visible:ring-2 focus-visible:ring-focus-ring pointer-coarse:h-11";
const rowState = (current: boolean, over: boolean) =>
  over
    ? "bg-accent-soft text-ink ring-2 ring-focus-ring ring-inset"
    : current
      ? "bg-elevated font-medium text-ink"
      : "text-ink-2 hover:bg-fill-1 hover:text-ink";

function PaneIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden className="size-4.5 flex-none" strokeWidth={1.8} />;
}

/** A row of the column that opens a folder and takes what is dropped on it. */
function FolderRow({
  folder,
  current,
  place,
  className,
  style,
  children,
}: {
  folder: string;
  current: boolean;
  place: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const drop = useFolderDrop(folder);
  return (
    <Link
      to="/files"
      search={folder ? { path: folder } : {}}
      data-pane-place={place}
      aria-current={current ? "page" : undefined}
      className={cn(row, rowState(current, drop.over), className)}
      style={style}
      {...drop.handlers}
    >
      {children}
    </Link>
  );
}

function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="mx-2.5 mt-4 mb-1.5 text-caption font-semibold text-ink-3 compact:text-footnote"
    >
      {children}
    </h2>
  );
}

/** Where a folder's row starts its name, 18 px further in for each level. */
const indent = (depth: number) => 1.375 + depth * 1.125;

/**
 * A folder of the tree: its row, and its own folders under it once opened. A top folder shows its
 * icon; the folders under it are their names alone. They are read when a folder first opens; the
 * toggle goes once a folder turns out to hold none.
 */
function TreeNode({
  path,
  name,
  open: shown,
  depth,
}: {
  path: string;
  name: string;
  open: string;
  depth: number;
}) {
  const { t } = useTranslation();
  const collator = useCollator();
  const [open, setOpen] = useState(() => shown.startsWith(`${path}/`));
  const children = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  const folders = (children.data?.entries ?? [])
    .filter((entry) => entry.folder)
    .sort((a, b) => collator.compare(a.name, b.name));
  const leaf = children.isSuccess && folders.length === 0;
  const start = indent(depth);
  return (
    <li className="flex flex-col gap-0.5">
      <div className="relative flex">
        <FolderRow
          folder={path}
          current={shown === path}
          place={path}
          style={{ paddingInlineStart: `${start}rem` }}
        >
          {depth === 0 ? <PaneIcon icon={Folder} /> : null}
          <span className="min-w-0 truncate">{name}</span>
        </FolderRow>
        {leaf ? null : (
          <button
            type="button"
            data-tree-toggle={path}
            aria-expanded={open}
            aria-label={t(open ? "files.places.hideFolders" : "files.places.showFolders", {
              name,
            })}
            onClick={() => setOpen((was) => !was)}
            style={{ insetInlineStart: `${start - 1.375}rem` }}
            className="absolute top-1/2 grid size-[24px] -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-fill-1 hover:text-ink"
          >
            <ChevronRight
              aria-hidden
              className={cn("size-3.5 transition-transform", open && "rotate-90 rtl:-rotate-90")}
              strokeWidth={2}
            />
          </button>
        )}
      </div>
      {open && folders.length ? (
        <ul className="flex flex-col gap-0.5">
          {folders.map((folder) => (
            <TreeNode
              key={folder.path}
              path={folder.path}
              name={folder.name}
              open={shown}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function BotRow({ bot, current }: { bot: Bot; current: boolean }) {
  return (
    <li className="flex">
      <FolderRow
        folder={botFolder(bot.id)}
        current={current}
        place={`${BOTS_FOLDER}/${bot.id}`}
        className="ps-1.75"
      >
        <BotFace botId={bot.id} hue={hueForBot(bot)} size={24} />
        <span className="min-w-0 flex-1 truncate">{bot.name}</span>
      </FolderRow>
    </li>
  );
}

/**
 * The places column of a wide page: every file, the newest ones and what Bots handed over, then
 * each Bot's own folder (the rest folded under "Other Bots" in a large company) and the working
 * folder's own folders as a tree. Every folder in it opens on a press and takes files dropped on
 * it and entries moved onto it.
 */
export function FolderPane({
  search,
  bots,
  className,
}: {
  search: FilesSearch;
  bots: BotPlaces;
  className?: string;
}) {
  const { t } = useTranslation();
  const collator = useCollator();
  const ids = { bots: useId(), folders: useId(), more: useId() };
  const { home, recent, inBot } = placeOf(search);
  const path = search.path ?? "";
  const folded = bots.more.some((bot) => bot.id === inBot);
  const [moreOpen, setMoreOpen] = useState(folded);
  const root = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: "" } }),
    meta: { ownErrorState: true },
  });
  const handed = useQuery({
    ...orpc.files.handedOver.queryOptions(),
    meta: { ownErrorState: true },
  });
  const handedCount = handed.data?.files.length ?? 0;
  const folders = (root.data?.entries ?? [])
    .filter((entry) => entry.folder && entry.path !== BOTS_FOLDER)
    .sort((a, b) => collator.compare(a.name, b.name));
  const openMore = moreOpen || folded;
  return (
    <nav
      aria-label={t("files.places.label")}
      data-folder-pane
      className={cn(
        "sticky top-(--ng-page-top) z-10 max-h-[var(--ng-pane-h,100dvh)] w-57 flex-none overflow-y-auto pt-9 pe-1.5 pb-6 ps-4 [scrollbar-width:thin]",
        className,
      )}
    >
      <ul className="flex flex-col gap-0.5">
        <li className="flex">
          <FolderRow folder="" current={home} place="all">
            <PaneIcon icon={Folder} />
            {t("files.places.all")}
          </FolderRow>
        </li>
        <li className="flex">
          <Link
            to="/files"
            search={{ all: true }}
            data-pane-place="recent"
            aria-current={recent ? "page" : undefined}
            className={cn(row, rowState(recent, false))}
          >
            <PaneIcon icon={Clock} />
            {t("files.places.recent")}
          </Link>
        </li>
        <li className="flex">
          <Link
            to="/files/handed-over"
            data-pane-place="handed-over"
            className={cn(row, rowState(false, false))}
          >
            <PaneIcon icon={Inbox} />
            <span className="min-w-0 flex-1 truncate">{t("files.places.handedOver")}</span>
            {handedCount ? (
              <>
                <CountPill
                  count={handedCount}
                  data-handed-count={handedCount}
                  className="h-5 min-w-5 px-1.5"
                />
                <span className="sr-only">
                  {t("files.places.handedOverCount", { count: handedCount })}
                </span>
              </>
            ) : null}
          </Link>
        </li>
      </ul>
      {bots.first.length || bots.more.length ? (
        <section aria-labelledby={ids.bots}>
          <Heading id={ids.bots}>{t("files.places.bots")}</Heading>
          <ul className="flex flex-col gap-0.5">
            {bots.first.map((bot) => (
              <BotRow key={bot.id} bot={bot} current={inBot === bot.id} />
            ))}
          </ul>
          {bots.more.length ? (
            <>
              <button
                type="button"
                data-pane-place="more-bots"
                aria-expanded={openMore}
                aria-controls={ids.more}
                onClick={() => setMoreOpen(!openMore)}
                className={cn(row, "mt-0.5 w-full", rowState(false, false))}
              >
                <ChevronRight
                  aria-hidden
                  className={cn(
                    "mx-0.75 size-4.5 flex-none transition-transform",
                    openMore && "rotate-90 rtl:-rotate-90",
                  )}
                  strokeWidth={1.8}
                />
                <span className="flex-1 text-start">{t("files.places.otherBots")}</span>
                <span className="text-caption tabular-nums compact:text-footnote">
                  {bots.more.length}
                </span>
              </button>
              {openMore ? (
                <ul id={ids.more} className="mt-0.5 flex flex-col gap-0.5">
                  {bots.more.map((bot) => (
                    <BotRow key={bot.id} bot={bot} current={inBot === bot.id} />
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
      {folders.length ? (
        <section aria-labelledby={ids.folders}>
          <Heading id={ids.folders}>{t("files.places.folders")}</Heading>
          <ul className="flex flex-col gap-0.5">
            {folders.map((folder) => (
              <TreeNode
                key={folder.path}
                path={folder.path}
                name={folder.name}
                open={path}
                depth={0}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </nav>
  );
}
