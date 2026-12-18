import { extensionOf, fileCategory } from "@novogent/api/schemas/file-kinds";
import type { FolderEntry } from "@novogent/api/schemas/files";
import { fileSize, TEXT_EDITABLE, viewerOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import {
  Button,
  buttonVariants,
  IconButton,
  iconButtonVariants,
} from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  FolderInput,
  History,
  Link2,
  Maximize2,
  PencilLine,
  SquareArrowOutUpRight,
  Trash2,
  X,
} from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useCopy } from "@/components/chat/use-copy";
import { Page } from "@/components/page";
import { browserStorage } from "@/components/shell/browser";
import { EdgeResizer } from "@/components/shell/edge-resizer";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { openOnComputer } from "@/lib/desktop";
import { client, orpc } from "@/utils/orpc";

import { FileTile, type Editing } from "./entries";
import {
  ActionPill,
  FileActions,
  OpenOnComputerItems,
  opensInTab,
  useOpenOnComputer,
} from "./file-actions";
import {
  botAbove,
  errorCode,
  fileUrl,
  nameOf,
  parentOf,
  sortEntries,
  useCollator,
  useDownload,
  useFileBots,
  useFileTime,
  useFolderLabel,
} from "./shared";
import { Reader } from "./viewers";

/** The most a file may hold to open in the editor: what Hermes's text read returns whole. */
const EDIT_LIMIT = 512 * 1024;

/**
 * A text file in a plain editor. A save replaces the file without asking and offers Undo, which
 * writes the old text back; a file changed since it opened is refused rather than overwritten.
 */
function TextEditor({ path, onDone }: { path: string; onDone: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const name = nameOf(path);
  const file = useQuery({
    ...orpc.files.readText.queryOptions({ input: { path } }),
    staleTime: 0,
    gcTime: 0,
    meta: { ownErrorState: true },
  });
  // What the person typed; null shows the file as read, so loading it again starts over.
  const [draft, setDraft] = useState<string | null>(null);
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
      onDone();
      toast.success(t("files.view.saved", { name }), {
        action: {
          label: t("files.view.undo"),
          onClick: () =>
            void client.files
              .writeText({ path, text: before, version: saved })
              .then(() => {
                refresh();
                toast.success(t("files.view.undone"));
              })
              .catch(() => toast.error(t("files.view.saveError"))),
        },
      });
    },
  });
  const changed = save.isError && errorCode(save.error) === "CONFLICT";

  if (file.isPending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (file.isError)
    return (
      <LoadError
        message={t("files.view.loadError")}
        retry={t("common.retry")}
        onRetry={() => void file.refetch()}
      />
    );
  if (!file.data.editable) return <EmptyState>{t("files.view.notEditable")}</EmptyState>;
  const loaded = file.data;
  const text = draft ?? loaded.text;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ text, version: loaded.version });
      }}
    >
      <label htmlFor="file-editor" className="sr-only">
        {t("files.view.editorLabel", { name })}
      </label>
      <textarea
        id="file-editor"
        value={text}
        onChange={(event) => setDraft(event.target.value)}
        spellCheck={false}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the person pressed Edit to type here
        autoFocus
        className={cn(fieldClass, "min-h-[60dvh] resize-y py-3 font-mono text-footnote")}
      />
      {save.isError ? (
        <p role="alert" className="text-footnote text-danger">
          {changed ? t("files.view.changed") : t("files.view.saveError")}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          data-action="save"
          variant="primary"
          disabled={text === loaded.text}
          busy={save.isPending}
        >
          {save.isPending ? t("files.view.saving") : t("files.view.save")}
        </Button>
        <Button data-action="cancel-edit" onClick={onDone}>
          {t("files.view.cancelEdit")}
        </Button>
        {changed ? (
          <Button
            data-action="reload"
            onClick={() => {
              save.reset();
              setDraft(null);
              void file.refetch();
            }}
          >
            {t("files.view.reload")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function FileHistory({ path }: { path: string }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const history = useQuery({
    ...orpc.files.history.queryOptions({ input: { path } }),
    meta: { ownErrorState: true },
  });
  return (
    <section id="file-history" aria-labelledby="file-history-title">
      <h2 id="file-history-title" className="mb-2 px-4 text-footnote font-semibold text-ink-2">
        {t("files.view.history")}
      </h2>
      {history.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : history.isError ? (
        <LoadError
          message={t("files.view.historyError")}
          retry={t("common.retry")}
          onRetry={() => void history.refetch()}
        />
      ) : !history.data.repository ? (
        <EmptyState>{t("files.view.noRepository")}</EmptyState>
      ) : history.data.commits.length === 0 ? (
        <EmptyState>{t("files.view.historyEmpty")}</EmptyState>
      ) : (
        <ol className="card overflow-hidden">
          {history.data.commits.map((commit) => (
            <li
              key={commit.hash}
              data-commit={commit.hash}
              className="px-4 py-2.5 not-first:separator-t"
            >
              <p className="text-body text-pretty">{commit.subject}</p>
              <p className="text-footnote text-ink-2">
                {t("files.view.commit", {
                  author: commit.author,
                  when: words.time(commit.at, Date.now()),
                })}
                <span className="ml-2 font-mono text-ink-3 select-text">
                  {commit.hash.slice(0, 7)}
                </span>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The file's entry and, in the order its folder lists by name, the files before and after it. */
function useFileEntry(path: string) {
  const collator = useCollator();
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: parentOf(path) } }),
    meta: { ownErrorState: true },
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

/** The file's entry from its folder's listing, or the listing's loading, error and missing states. */
function WithEntry({
  path,
  children,
}: {
  path: string;
  children: (entry: FolderEntry) => ReactNode;
}) {
  const { t } = useTranslation();
  const { listing, entry, code } = useFileEntry(path);
  if (listing.isPending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (listing.isError && code !== "NOT_FOUND")
    return (
      <LoadError
        message={code === "SERVICE_UNAVAILABLE" ? t("files.noFolder") : t("files.view.loadError")}
        retry={t("common.retry")}
        onRetry={() => void listing.refetch()}
      />
    );
  if (!entry)
    return (
      <EmptyState
        action={
          <Link to="/files" search={{}} className={buttonVariants()}>
            {t("files.title")}
          </Link>
        }
      >
        {t("files.view.missing")}
      </EmptyState>
    );
  return children(entry);
}

/** A working-folder file's reader alone, for the side panel beside a chat. */
export function FileReader({ path }: { path: string }) {
  return <WithEntry path={path}>{(entry) => <Reader key={path} file={entry} />}</WithEntry>;
}

/** Size, last change and folder of a file, the folder a link to it. */
function FileFacts({ entry }: { entry: FolderEntry }) {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const folderLabel = useFolderLabel();
  const parent = parentOf(entry.path);
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-footnote text-ink-2">
      {entry.size !== null ? <span>{fileSize(entry.size, i18n.language)}</span> : null}
      {entry.at !== null ? (
        <span>· {t("files.changed", { when: words.time(entry.at, Date.now()) })}</span>
      ) : null}
      <span>
        ·{" "}
        <Link
          to="/files"
          search={parent ? { path: parent } : {}}
          data-file-folder
          className="rounded-md font-medium text-accent hover:underline"
        >
          {t("files.view.inFolder", { folder: folderLabel(parent) })}
        </Link>
      </span>
    </p>
  );
}

/** The preview's narrowest, widest and usual width; the list beside it keeps 22rem whatever it is. */
const PREVIEW_WIDTH = { min: 320, max: 1400, usual: 380 } as const;
const PREVIEW_KEY = "novogent.files.previewWidth";

/** The preview's width as the person last set it, kept on this device as the list or grid is. */
function usePreviewWidth(): [number, (width: number | null) => void] {
  const [width, setWidth] = useState(() => {
    const kept = Number(browserStorage.getItem(PREVIEW_KEY));
    return kept >= PREVIEW_WIDTH.min && kept <= PREVIEW_WIDTH.max ? kept : PREVIEW_WIDTH.usual;
  });
  return [
    width,
    (next) => {
      const kept = next ?? PREVIEW_WIDTH.usual;
      browserStorage.setItem(PREVIEW_KEY, String(kept));
      setWidth(kept);
    },
  ];
}

/** Two letters for a history author who is not one of the Bots. */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toLocaleUpperCase())
    .join("");

/**
 * The preview's history: who changed the file and when, newest first, a Bot by its face and a
 * person by their initials. Shown only for a file kept in git with changes on record.
 */
function PaneHistory({ path }: { path: string }) {
  const { t } = useTranslation();
  const fileTime = useFileTime();
  const bots = useFileBots();
  const history = useQuery({
    ...orpc.files.history.queryOptions({ input: { path } }),
    meta: { ownErrorState: true },
  });
  const heading = useId();
  const commits = history.data?.repository ? history.data.commits : [];
  if (commits.length === 0) return null;
  const botNamed = (author: string) =>
    [...bots.values()].find((bot) => bot.name.toLocaleLowerCase() === author.toLocaleLowerCase());
  return (
    <section aria-labelledby={heading}>
      <h3 id={heading} className={paneHeading}>
        {t("files.view.history")}
      </h3>
      <ol>
        {commits.map((commit) => {
          const bot = botNamed(commit.author);
          return (
            <li
              key={commit.hash}
              data-commit={commit.hash}
              title={commit.subject}
              className="flex items-center gap-2.5 py-1.5"
            >
              {bot ? (
                <BotFace botId={bot.id} hue={hueForBot(bot)} size={24} className="flex-none" />
              ) : (
                <span
                  aria-hidden
                  className="grid size-6 flex-none place-items-center rounded-full bg-accent text-tab font-semibold text-accent-ink"
                >
                  {initialsOf(commit.author)}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                {t("files.view.commit", { author: commit.author, when: fileTime(commit.at, true) })}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const paneHeading = "mt-5 mb-2 text-footnote font-semibold text-ink-2 compact:text-subhead";

/**
 * Where the file is, what kind it is, its size, when it changed and, kept in git, who made its last
 * change (the newest commit of the history the preview shows under it), as the preview lists them.
 */
function PaneInfo({ entry }: { entry: FolderEntry }) {
  const { t, i18n } = useTranslation();
  const fileTime = useFileTime();
  const folderLabel = useFolderLabel();
  const heading = useId();
  const history = useQuery({
    ...orpc.files.history.queryOptions({ input: { path: entry.path } }),
    meta: { ownErrorState: true },
  });
  const latest = history.data?.repository ? history.data.commits[0] : undefined;
  const parent = parentOf(entry.path);
  const parts = parent ? parent.split("/") : [];
  const where = parts.length
    ? parts.map((_, index) => folderLabel(parts.slice(0, index + 1).join("/"))).join(" › ")
    : folderLabel("");
  const kind =
    extensionOf(entry.name).toUpperCase() || t(`files.kinds.${fileCategory(entry.name)}`);
  const facts: [string, ReactNode][] = [
    [
      t("files.pane.folder"),
      <Link
        to="/files"
        search={parent ? { path: parent } : {}}
        data-file-folder
        className="rounded-md hover:underline"
      >
        {where}
      </Link>,
    ],
    [t("files.pane.kind"), kind],
    ...(entry.size !== null
      ? [[t("files.pane.size"), fileSize(entry.size, i18n.language)] as [string, ReactNode]]
      : []),
    ...(entry.at !== null
      ? [[t("files.pane.changed"), fileTime(entry.at, true)] as [string, ReactNode]]
      : []),
    ...(latest ? [[t("files.pane.madeBy"), latest.author] as [string, ReactNode]] : []),
  ];
  return (
    <section aria-labelledby={heading}>
      <h3 id={heading} className={paneHeading}>
        {t("files.pane.info")}
      </h3>
      <dl className="rounded-xl bg-fill-1 px-3.5 py-1 text-footnote compact:text-subhead">
        {facts.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-3 py-1.75">
            <dt className="flex-none text-ink-2">{term}</dt>
            <dd className="min-w-0 truncate text-end tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The ways out of the preview a row of buttons has no room for, as one menu. */
function PaneMore({ entry }: { entry: FolderEntry }) {
  const { t } = useTranslation();
  const open = useOpenOnComputer();
  const { copy } = useCopy();
  const viewer = viewerOf(entry.name);
  return (
    <Menu>
      <MenuTrigger
        data-action="more"
        aria-label={t("files.pane.more", { name: entry.name })}
        title={t("files.pane.more", { name: entry.name })}
        className={cn(iconButtonVariants({ variant: "soft" }), paneDisc)}
      >
        <Ellipsis aria-hidden strokeWidth={2} />
      </MenuTrigger>
      <MenuContent align="end">
        {openOnComputer ? (
          <OpenOnComputerItems file={entry} open={open} choose />
        ) : opensInTab(viewer) ? (
          <MenuItem
            data-action="new-tab"
            icon={<SquareArrowOutUpRight aria-hidden />}
            onClick={() => window.open(fileUrl(entry.path), "_blank", "noopener,noreferrer")}
          >
            {t("files.open.newTab")}
          </MenuItem>
        ) : null}
        <MenuItem
          data-action="copy-link"
          icon={<Link2 aria-hidden />}
          onClick={() =>
            void copy(`${window.location.origin}/files/view?path=${encodeURIComponent(entry.path)}`)
          }
        >
          {t("files.open.copyLink")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** The preview's round buttons are 40 px at either density, as drawn. */
const paneDisc = "size-10 compact:size-10";

/**
 * A file beside the Files page's list, from 1280 px: its name and facts over its reader, then
 * download and the writes, its details and who changed it. Its start edge sizes it (double-click:
 * the usual width), and dragged nearly shut it closes. The list keeps the keyboard; Escape closes
 * the preview.
 */
export function FilePane({
  entry,
  onClose,
  onEdit,
  onDelete,
  className,
}: {
  entry: FolderEntry;
  onClose: () => void;
  onEdit: (editing: Editing) => void;
  onDelete: (entry: FolderEntry) => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [width, setWidth] = usePreviewWidth();
  const [closing, setClosing] = useState(false);
  const fileTime = useFileTime();
  const bots = useFileBots();
  const download = useDownload();
  const holderId = botAbove(entry.path);
  const holder = holderId ? bots.get(holderId) : undefined;
  const meta = [
    holder?.name,
    entry.size !== null ? fileSize(entry.size, i18n.language) : null,
    entry.at !== null ? t("files.changed", { when: fileTime(entry.at) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <aside
      id={id}
      aria-label={t("files.pane.label", { name: entry.name })}
      data-preview-pane={entry.path}
      style={{ "--ng-preview-w": `${width}px` } as CSSProperties}
      className={cn(
        "sticky top-[calc(var(--ng-page-top)+0.5rem)] m-2 ms-0 flex max-h-[calc(var(--ng-pane-h,100dvh)-1rem)] w-(--ng-preview-w) max-w-[calc(100%-22rem)] flex-none flex-col rounded-2xl bg-elevated shadow-card transition-[width] duration-200 ease-out [&:has(>[data-dragging])]:transition-none",
        className,
        closing && "w-0 overflow-hidden",
      )}
    >
      <EdgeResizer
        column={id}
        edge="start"
        variable="--ng-preview-w"
        bounds={PREVIEW_WIDTH}
        width={width}
        folded={closing}
        label={t("files.pane.resize")}
        hint={t("files.pane.resizeHint")}
        onResize={setWidth}
        onFold={setClosing}
        onDragEnd={(folded) => {
          if (!folded) return;
          setClosing(false);
          onClose();
        }}
        className="inset-y-0"
      />
      <div className="flex flex-none items-center gap-2.5 pt-3.5 pr-3 pb-3 pl-4">
        <FileTile name={entry.name} folder={false} size="md" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-subhead font-semibold compact:text-title">{entry.name}</h2>
          <p className="truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
            {meta}
          </p>
        </div>
        <Link
          to="/files/view"
          search={{ path: entry.path }}
          data-action="open-page"
          aria-label={t("files.pane.open")}
          title={t("files.pane.open")}
          className={cn(iconButtonVariants(), "size-10 compact:size-10")}
        >
          <Maximize2 aria-hidden strokeWidth={1.8} />
        </Link>
        <IconButton
          data-pane-close
          variant="soft"
          label={t("files.pane.close")}
          onClick={onClose}
          className={paneDisc}
        >
          <X aria-hidden strokeWidth={1.8} />
        </IconButton>
      </div>
      {/* Scrolled to its end, the page scrolls on, so what stands under the pane comes into view. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        <Reader key={entry.path} file={entry} />
        <div className="mt-3.5 flex items-center gap-2">
          <Button
            variant="primary"
            data-action="download"
            busy={download.isPending}
            icon={<ArrowDownToLine aria-hidden strokeWidth={1.8} />}
            onClick={() => download.mutate(entry.path)}
            className="h-10 flex-1 text-body compact:h-10"
          >
            {t("files.download")}
          </Button>
          <IconButton
            variant="soft"
            data-action="rename"
            label={t("files.rename")}
            onClick={() => onEdit({ kind: "rename", entry })}
            className={paneDisc}
          >
            <PencilLine aria-hidden strokeWidth={1.8} />
          </IconButton>
          <IconButton
            variant="soft"
            data-action="move"
            label={t("files.move")}
            onClick={() => onEdit({ kind: "move", entries: [entry] })}
            className={paneDisc}
          >
            <FolderInput aria-hidden strokeWidth={1.8} />
          </IconButton>
          <IconButton
            variant="soft"
            data-action="delete"
            label={t("files.delete")}
            onClick={() => onDelete(entry)}
            className={paneDisc}
          >
            <Trash2 aria-hidden strokeWidth={1.8} />
          </IconButton>
          <PaneMore entry={entry} />
        </div>
        <PaneInfo entry={entry} />
        <PaneHistory path={entry.path} />
      </div>
    </aside>
  );
}

function SiblingLink({ entry, dir }: { entry: FolderEntry | undefined; dir: "previous" | "next" }) {
  const { t } = useTranslation();
  const Icon = dir === "previous" ? ChevronUp : ChevronDown;
  if (!entry)
    return (
      <span
        aria-hidden
        className={cn(iconButtonVariants(), "pointer-events-none text-ink-3 opacity-50")}
      >
        <Icon strokeWidth={2} />
      </span>
    );
  const label = t(dir === "previous" ? "files.view.previousFile" : "files.view.nextFile", {
    name: entry.name,
  });
  return (
    // The next file replaces this one, so Back still leads to where the first file was opened.
    <Link
      to="/files/view"
      search={{ path: entry.path }}
      replace
      data-sibling={dir}
      aria-label={label}
      title={label}
      className={iconButtonVariants({ variant: "raised" })}
    >
      <Icon aria-hidden strokeWidth={2} />
    </Link>
  );
}

/**
 * One file of the working folder: its reader, its facts, the ways to open it elsewhere, an editor
 * for text and, kept in git, its history. The header steps to the folder's previous and next file.
 */
export function FileView({ path }: { path: string }) {
  const { t } = useTranslation();
  const [showHistory, setShowHistory] = useState(false);
  const [editing, setEditing] = useState(false);
  const { previous, next } = useFileEntry(path);
  const parent = parentOf(path);
  const name = nameOf(path);

  return (
    <Page
      title={name}
      back={{ to: "/files", search: parent ? { path: parent } : {} }}
      width="wide"
      actions={
        <nav aria-label={t("files.path")} className="flex items-center">
          <SiblingLink entry={previous} dir="previous" />
          <SiblingLink entry={next} dir="next" />
        </nav>
      }
    >
      <WithEntry path={path}>
        {(entry) => (
          <>
            <div className="space-y-4">
              <div className="flex flex-col gap-3">
                <FileFacts entry={entry} />
                <FileActions file={entry}>
                  {TEXT_EDITABLE.has(viewerOf(name)) &&
                  (entry.size ?? 0) <= EDIT_LIMIT &&
                  !editing ? (
                    <ActionPill
                      data-action="edit"
                      icon={PencilLine}
                      label={t("files.view.edit")}
                      onClick={() => setEditing(true)}
                    />
                  ) : null}
                  <ActionPill
                    data-action="history"
                    aria-expanded={showHistory}
                    aria-controls="file-history"
                    icon={History}
                    label={t("files.view.history")}
                    onClick={() => setShowHistory((open) => !open)}
                    className={
                      showHistory ? "bg-accent-soft text-accent hover:bg-accent-soft" : undefined
                    }
                  />
                </FileActions>
              </div>
              {editing ? (
                <TextEditor path={path} onDone={() => setEditing(false)} />
              ) : (
                <Reader key={path} file={entry} />
              )}
            </div>
            {showHistory ? <FileHistory path={path} /> : null}
          </>
        )}
      </WithEntry>
    </Page>
  );
}
