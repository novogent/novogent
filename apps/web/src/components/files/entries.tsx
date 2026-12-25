import type { Bot } from "@novogent/api/schemas/bots";
import { extensionOf, fileCategory } from "@novogent/api/schemas/file-kinds";
import type { FolderEntry } from "@novogent/api/schemas/files";
import { parentOf, unpacks, viewerOf } from "@novogent/core";
import { type Editing, entryBots, useEntryWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  CircleCheck,
  Ellipsis,
  Folder,
  FolderInput,
  PackageOpen,
  PencilLine,
  Trash2,
} from "lucide-react";
import type { DragEvent, MouseEvent } from "react";

import { BotFace } from "@/components/bot-face";
import { PickMark } from "@/components/pick-mark";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";
import { openOnComputer } from "@/lib/desktop";

import { useFileArchives } from "./archives";
import { pickUp, putDown, useFolderDrop } from "./drag";
import { OpenOnComputerItems, useOpenOnComputer } from "./file-actions";
import { FILE_ICONS } from "./icons";
import { fileUrl, useDownload } from "./shared";

/** An entry as a list shows it: a search inside files adds the line that matched. */
export type ListedEntry = FolderEntry & { match?: { line: number; text: string } };

/** What a list does with its entries: open a file beside it, and the writes of its menu. */
export interface EntryHandlers {
  /** Opens a file in the preview beside the list; null where the page has no room for one. */
  onPreview: ((entry: FolderEntry) => void) | null;
  onEdit: (editing: Editing) => void;
  onDelete: (entry: FolderEntry) => void;
  /** The entries picked; null where a list's entries cannot be picked (search results). */
  picked: ReadonlySet<string> | null;
  onPick: (entry: FolderEntry, on: boolean) => void;
}

const TILE = {
  sm: { box: "size-8.5 rounded-lg gap-px", icon: "size-4", folder: "size-4.5" },
  md: { box: "size-10 rounded-lg gap-px", icon: "size-4.25", folder: "size-5" },
  lg: { box: "size-11 rounded-lg gap-0.5", icon: "size-4.5", folder: "size-5" },
} as const;

/**
 * A file's square: the icon of its kind over its extension, or a folder. A Bot's face at its
 * corner names the Bot whose own folder holds it.
 */
export function FileTile({
  name,
  folder,
  size,
  bot,
  className,
}: {
  name: string;
  folder: boolean;
  size: keyof typeof TILE;
  bot?: Bot;
  className?: string;
}) {
  const tile = TILE[size];
  const Icon = folder ? Folder : FILE_ICONS[fileCategory(name)];
  const ext = folder ? "" : extensionOf(name).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex flex-none flex-col items-center justify-center bg-fill-1 text-ink",
        tile.box,
        className,
      )}
    >
      <Icon className={folder ? tile.folder : tile.icon} strokeWidth={1.8} />
      {ext ? (
        <span className="max-w-full truncate px-0.5 text-tab leading-2.5 font-semibold text-ink-2">
          {ext}
        </span>
      ) : null}
      {bot ? <CornerFace bot={bot} size={size === "lg" ? 22 : 18} /> : null}
    </span>
  );
}

function CornerFace({ bot, size }: { bot: Bot; size: number }) {
  return (
    <BotFace
      botId={bot.id}
      hue={hueForBot(bot)}
      size={size}
      className="absolute -end-1.25 -bottom-1.25"
    />
  );
}

/** What a drag of `entry` carries: every entry picked when it is one of them, else itself. */
const carry = (entry: FolderEntry, picked: ReadonlySet<string> | null) =>
  picked?.has(entry.path) ? [...picked] : [entry.path];

/** An entry's part in drags: it can be picked up, and a folder takes a drop. */
function useEntryDrag(entry: FolderEntry, picked: ReadonlySet<string> | null) {
  const drop = useFolderDrop(entry.folder ? entry.path : null);
  return {
    over: drop.over,
    target: drop.handlers,
    source: {
      onDragStart: (event: DragEvent<HTMLAnchorElement>) => pickUp(event, carry(entry, picked)),
      onDragEnd: putDown,
    },
  };
}

/** Pictures larger than this show their icon in the grid instead of being read whole. */
const THUMB_MAX = 8 * 1024 * 1024;

const linkOf = (entry: FolderEntry) =>
  entry.folder
    ? ({ to: "/files", search: { path: entry.path } } as const)
    : ({ to: "/files/view", search: { path: entry.path } } as const);

/** A plain click opens a file beside the list; a modified click keeps the link's own behaviour. */
function previewClick(
  event: MouseEvent<HTMLAnchorElement>,
  entry: FolderEntry,
  onPreview: EntryHandlers["onPreview"],
) {
  if (!onPreview || entry.folder || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  onPreview(entry);
}

function EntryMenu({
  entry,
  handlers,
  size = "lg",
  className,
}: {
  entry: FolderEntry;
  handlers: EntryHandlers;
  /** `md` beside a row (44 px under a finger, 32 px for a mouse), `lg` on a tile. */
  size?: "md" | "lg";
  className: string;
}) {
  const { t } = useTranslation();
  const download = useDownload();
  const archives = useFileArchives();
  const open = useOpenOnComputer();
  const { picked } = handlers;
  return (
    <Menu>
      <MenuTrigger
        data-entry-menu={entry.path}
        aria-label={t("files.menu", { name: entry.name })}
        className={cn(iconButtonVariants({ size }), className)}
      >
        <Ellipsis aria-hidden strokeWidth={2} />
      </MenuTrigger>
      <MenuContent align="end">
        {picked && !picked.has(entry.path) ? (
          <MenuItem
            data-action="pick"
            icon={<CircleCheck aria-hidden />}
            onClick={() => handlers.onPick(entry, true)}
          >
            {t("files.select.pick")}
          </MenuItem>
        ) : null}
        <MenuItem
          data-action="download"
          icon={<ArrowDownToLine aria-hidden />}
          onClick={() =>
            entry.folder ? archives.download.mutate([entry.path]) : download.mutate(entry.path)
          }
        >
          {t("files.download")}
        </MenuItem>
        {unpacks(entry) ? (
          <MenuItem
            data-action="unpack"
            icon={<PackageOpen aria-hidden />}
            onClick={() => archives.unpack.mutate(entry.path)}
          >
            {t("files.archive.unpack")}
          </MenuItem>
        ) : null}
        {openOnComputer && !entry.folder ? <OpenOnComputerItems file={entry} open={open} /> : null}
        <MenuItem
          data-action="rename"
          icon={<PencilLine aria-hidden />}
          onClick={() => handlers.onEdit({ kind: "rename", entry })}
        >
          {t("files.rename")}
        </MenuItem>
        <MenuItem
          data-action="move"
          icon={<FolderInput aria-hidden />}
          onClick={() => handlers.onEdit({ kind: "move", entries: [entry] })}
        >
          {t("files.move")}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          data-action="delete"
          icon={<Trash2 aria-hidden />}
          danger
          onClick={() => handlers.onDelete(entry)}
        >
          {t("files.delete")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

interface EntryProps {
  entry: ListedEntry;
  /** A flat list (search, filters) says which folder each entry is in. */
  showFolder?: boolean;
  bots: ReadonlyMap<string, Bot>;
  folderLabel: (path: string) => string;
  selected?: boolean;
  handlers: EntryHandlers;
}

/**
 * What a row and a tile both show of an entry: a Bot's own folder as the Bot, the Bot whose folder
 * holds a file at its corner, the words under its name, its pick and its drag.
 */
function useEntry(entry: FolderEntry, bots: ReadonlyMap<string, Bot>, handlers: EntryHandlers) {
  const { picked } = handlers;
  return {
    ...entryBots(entry, bots),
    ...useEntryWords()(entry),
    picked,
    checked: picked?.has(entry.path) ?? false,
    drag: useEntryDrag(entry, picked),
  };
}

/**
 * The columns of a list's rows once its card is wide enough for them: the name, the folder in a
 * flat list, the size and when it changed. Narrower, a row stacks them under the name.
 */
export const listColumns = (showFolder: boolean) =>
  showFolder
    ? "@min-[34rem]:grid-cols-[minmax(0,1fr)_6.25rem_4rem_5.5rem]"
    : "@min-[34rem]:grid-cols-[minmax(0,1fr)_4rem_5.5rem]";

/** The column names over a wide list, as the drawn list labels them; the rows name themselves. */
export function ListHead({ showFolder }: { showFolder: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      aria-hidden
      className={cn(
        "hidden h-8.5 items-center gap-2.5 pe-3 ps-2 text-caption text-ink-3 compact:text-footnote @min-[34rem]:grid",
        listColumns(showFolder),
      )}
    >
      <span className="ps-11">{t("files.columns.name")}</span>
      {showFolder ? <span>{t("files.columns.folder")}</span> : null}
      <span className="text-end">{t("files.columns.size")}</span>
      <span className="text-end">{t("files.columns.changed")}</span>
    </div>
  );
}

/**
 * An entry as a row. In a narrow card it is the phone's row: the tile, the name over its size and
 * change, and its menu. Once the card is wide it is the drawn list's row: one line in columns, the
 * menu taking the change's place under the pointer.
 */
export function EntryRow({ entry, showFolder, bots, folderLabel, selected, handlers }: EntryProps) {
  const { t } = useTranslation();
  const { bot, holder, size, at, meta, picked, checked, drag } = useEntry(entry, bots, handlers);
  const where = showFolder ? folderLabel(parentOf(entry.path)) : null;
  const name = entry.folder ? folderLabel(entry.path) : entry.name;
  return (
    <li
      data-entry={entry.path}
      data-picked={checked || undefined}
      className={cn(
        "group/row relative rounded-xl",
        "not-first:before:absolute not-first:before:start-17.5 not-first:before:end-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line @min-[34rem]:before:hidden",
        drag.over && "bg-accent-soft ring-2 ring-focus-ring ring-inset",
      )}
      {...drag.target}
    >
      {picked ? (
        <PickMark
          label={t("files.select.one", { name })}
          checked={checked}
          onChange={(on) => handlers.onPick(entry, on)}
          className={cn(
            "absolute top-1/2 start-5 z-10 -translate-y-1/2 pointer-coarse:start-3.5 @min-[34rem]:start-2.25 @min-[34rem]:pointer-coarse:start-0.75",
            picked.size === 0 &&
              "opacity-0 group-hover/row:opacity-100 has-focus-visible:opacity-100 pointer-coarse:hidden",
          )}
          data-pick={entry.path}
        />
      ) : null}
      <Link
        {...linkOf(entry)}
        {...drag.source}
        data-entry-link
        aria-current={selected ? "true" : undefined}
        onClick={(event) => previewClick(event, entry, handlers.onPreview)}
        className={cn(
          "flex min-h-16 items-center gap-3 rounded-xl py-2 pe-14 ps-3.5 hover:bg-fill-1 focus-visible:bg-fill-1 focus-visible:-outline-offset-2",
          "@min-[34rem]:grid @min-[34rem]:min-h-13 @min-[34rem]:gap-2.5 @min-[34rem]:py-1.5 @min-[34rem]:pe-3 @min-[34rem]:ps-2 @min-[34rem]:pointer-coarse:pe-14",
          listColumns(Boolean(showFolder)),
          selected && "bg-fill-1 ring-[1.5px] ring-ink ring-inset",
          checked && !selected && "bg-accent-soft hover:bg-accent-soft",
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3 @min-[34rem]:gap-2.5">
          {bot ? (
            <>
              <BotFace
                botId={bot.id}
                hue={hueForBot(bot)}
                size={44}
                className="flex-none @min-[34rem]:hidden"
              />
              <BotFace
                botId={bot.id}
                hue={hueForBot(bot)}
                size={34}
                className="hidden flex-none @min-[34rem]:block"
              />
            </>
          ) : (
            <>
              <FileTile
                name={entry.name}
                folder={entry.folder}
                size="lg"
                bot={holder}
                className="group-hover/row:bg-elevated @min-[34rem]:hidden"
              />
              <FileTile
                name={entry.name}
                folder={entry.folder}
                size="sm"
                className="hidden group-hover/row:bg-elevated @min-[34rem]:flex"
              />
            </>
          )}
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block truncate text-subhead compact:text-body",
                (entry.folder || bot) && "font-medium",
              )}
            >
              {name}
            </span>
            {entry.match ? (
              <span data-match className="block truncate text-footnote text-ink-2">
                {t("files.matchLine", { line: entry.match.line, text: entry.match.text })}
              </span>
            ) : null}
            <span className="block truncate text-caption text-ink-3 tabular-nums compact:text-footnote @min-[34rem]:hidden">
              {meta(where)}
            </span>
          </span>
        </span>
        {showFolder ? (
          <span className="hidden truncate text-footnote text-ink-2 compact:text-subhead @min-[34rem]:block">
            {where}
          </span>
        ) : null}
        <span className="hidden text-end text-footnote text-ink-2 tabular-nums compact:text-subhead @min-[34rem]:block">
          {size}
        </span>
        <span className="hidden text-end text-footnote whitespace-nowrap text-ink-2 tabular-nums compact:text-subhead pointer-fine:group-focus-within/row:opacity-0 pointer-fine:group-hover/row:opacity-0 pointer-fine:group-has-data-popup-open/row:opacity-0 @min-[34rem]:block">
          {at}
        </span>
      </Link>
      <EntryMenu
        entry={entry}
        handlers={handlers}
        size="md"
        className={cn(
          "absolute top-1/2 end-2 -translate-y-1/2",
          "@min-[34rem]:end-2.5 @min-[34rem]:opacity-0 @min-[34rem]:group-focus-within/row:opacity-100 @min-[34rem]:group-hover/row:opacity-100 @min-[34rem]:data-popup-open:opacity-100 @min-[34rem]:pointer-coarse:opacity-100",
        )}
      />
    </li>
  );
}

/** An entry as a tile of the grid: its picture or kind, its name and what changed when. */
export function EntryTile({
  entry,
  showFolder,
  bots,
  folderLabel,
  selected,
  handlers,
}: EntryProps) {
  const { t } = useTranslation();
  const { bot, holder, sized, at, picked, checked, drag } = useEntry(entry, bots, handlers);
  const where = showFolder ? folderLabel(parentOf(entry.path)) : null;
  const name = entry.folder ? folderLabel(entry.path) : entry.name;
  const thumb =
    !entry.folder && viewerOf(entry.name) === "image" && (entry.size ?? 0) <= THUMB_MAX
      ? `${fileUrl(entry.path)}&v=${entry.at ?? 0}`
      : null;
  const Icon = entry.folder ? Folder : FILE_ICONS[fileCategory(entry.name)];
  const ext = entry.folder ? "" : extensionOf(entry.name).toUpperCase();
  return (
    <li
      data-entry={entry.path}
      data-picked={checked || undefined}
      className="group/tile relative flex min-w-0"
      {...drag.target}
    >
      {picked ? (
        <PickMark
          label={t("files.select.one", { name })}
          checked={checked}
          onChange={(on) => handlers.onPick(entry, on)}
          className={cn(
            "absolute top-2.5 start-2.5 z-10",
            picked.size === 0 &&
              "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 pointer-coarse:hidden",
          )}
          data-pick={entry.path}
        />
      ) : null}
      <Link
        {...linkOf(entry)}
        {...drag.source}
        data-entry-link
        aria-current={selected ? "true" : undefined}
        onClick={(event) => previewClick(event, entry, handlers.onPreview)}
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-2 rounded-2xl bg-elevated p-2 pb-3 shadow-card outline-none hover:bg-elevated-hover focus-visible:ring-2 focus-visible:ring-focus-ring",
          selected && "ring-2 ring-ink",
          checked && !selected && "bg-accent-soft ring-2 ring-accent hover:bg-accent-soft",
          drag.over && "bg-accent-soft ring-2 ring-focus-ring",
        )}
      >
        <span className="flex h-24 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl bg-fill-1 text-ink">
          {thumb ? (
            <img
              src={thumb}
              alt=""
              loading="lazy"
              decoding="async"
              data-thumb
              className="size-full object-cover"
            />
          ) : bot ? (
            <BotFace botId={bot.id} hue={hueForBot(bot)} size={48} />
          ) : (
            <>
              <Icon
                aria-hidden
                className={entry.folder ? "size-8.5" : "size-7.5"}
                strokeWidth={1.5}
              />
              {ext ? (
                <span className="max-w-full truncate px-1 text-tab font-semibold text-ink-2">
                  {ext}
                </span>
              ) : null}
            </>
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-0.75 px-1">
          <span
            className={cn(
              "truncate text-footnote compact:text-subhead",
              entry.folder || bot ? "font-semibold" : "font-medium",
            )}
          >
            {name}
          </span>
          <span className="flex min-w-0 items-center gap-1.75 text-caption text-ink-3 compact:text-footnote">
            {holder ? (
              <BotFace botId={holder.id} hue={hueForBot(holder)} size={16} className="flex-none" />
            ) : null}
            <span className="truncate tabular-nums">
              {[where, sized, at].filter(Boolean).join(" · ")}
            </span>
          </span>
        </span>
      </Link>
      <EntryMenu
        entry={entry}
        handlers={handlers}
        className={cn(
          "glass absolute top-2.5 end-2.5",
          "pointer-fine:opacity-0 pointer-fine:group-focus-within/tile:opacity-100 pointer-fine:group-hover/tile:opacity-100 pointer-fine:data-popup-open:opacity-100",
        )}
      />
    </li>
  );
}
