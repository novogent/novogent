import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton, MainAction } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUp, ChevronRight, FolderPlus, Search, Upload } from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { useWorkTitle } from "@/components/board/work-switch";
import { Page } from "@/components/page";
import { useTwoPanes, useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { lineKey } from "@/lib/arrow-keys";
import { inOwnLayer } from "@/lib/use-modal";
import { orpc } from "@/utils/orpc";

import { carriesFiles, FolderDrop, useFolderDrop, type FolderDropActions } from "./drag";
import {
  EntryRow,
  EntryTile,
  ListHead,
  type Editing,
  type EntryHandlers,
  type ListedEntry,
} from "./entries";
import { FilePane } from "./file-view";
import { FolderPane } from "./folder-pane";
import { FilesOverview, useFilesSummary } from "./home";
import { useBotPlaces } from "./places";
import { FILE_SPANS, type FileSort, type FilesSearch } from "./search";
import { SelectionBar } from "./selection";
import {
  botOfFolder,
  errorCode,
  nameOf,
  sortEntries,
  useCollator,
  useFileBots,
  useFolderLabel,
} from "./shared";
import { FilesToolbar, useFilesView, type FilesView } from "./toolbar";
import { sendFiles, UploadsPanel } from "./uploads-panel";
import { EditSheet, notMoved, useFolderWrites } from "./writes";

const DAY = 24 * 60 * 60 * 1000;
/** How many files a filtered list shows; the walk counts the rest. */
const FOUND_SHOWN = 200;

/** A folder above the one open, in the path: it opens it, and takes a drop as a way up. */
function Crumb({ path, children }: { path: string; children: ReactNode }) {
  const drop = useFolderDrop(path);
  return (
    <Link
      to="/files"
      search={path ? { path } : {}}
      data-crumb={path}
      className={cn(
        "truncate rounded-md px-0.5 hover:text-ink hover:underline",
        drop.over && "bg-accent-soft text-ink ring-2 ring-focus-ring",
      )}
      {...drop.handlers}
    >
      {children}
    </Link>
  );
}

/** Where the folder shown is, from the working folder down, then how many entries it holds. */
function Breadcrumbs({
  path,
  label,
  count,
}: {
  path: string;
  label: (path: string) => string;
  count: ReactNode;
}) {
  const { t } = useTranslation();
  const parts = path ? path.split("/") : [];
  return (
    <nav aria-label={t("files.path")} className="min-w-0">
      <ol className="flex min-w-0 flex-wrap items-center gap-0.5">
        {parts.length ? (
          <li className="flex min-w-0 items-center">
            <Crumb path="">{t("files.home")}</Crumb>
          </li>
        ) : null}
        {parts.map((_, index) => {
          const to = parts.slice(0, index + 1).join("/");
          return (
            <li key={to} className="flex min-w-0 items-center">
              <ChevronRight
                aria-hidden
                className="size-3.5 flex-none text-ink-3"
                strokeWidth={1.8}
              />
              {index === parts.length - 1 ? (
                <span
                  aria-current="page"
                  data-crumb={to}
                  className="truncate px-0.5 font-semibold text-ink"
                >
                  {label(to)}
                </span>
              ) : (
                <Crumb path={to}>{label(to)}</Crumb>
              )}
            </li>
          );
        })}
        {count ? (
          <li className={cn("text-ink-3 tabular-nums", parts.length && "ms-2")}>{count}</li>
        ) : null}
      </ol>
    </nav>
  );
}

/**
 * Where files from the computer go into the folder shown: a dashed area to drop them on, with a
 * button that picks them instead. An empty folder shows it whole; under a list it is one line.
 */
function DropZone({
  onPick,
  empty,
  children,
}: {
  onPick: () => void;
  empty: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      id={empty ? "files-empty" : undefined}
      data-drop-zone
      className={cn(
        "flex items-center justify-center gap-x-1 rounded-2xl border-[1.5px] border-dashed border-line-strong text-center text-footnote text-ink-2 compact:text-subhead",
        empty ? "flex-col gap-3 px-5 py-10" : "min-h-13 flex-wrap px-4 py-2 pointer-coarse:hidden",
      )}
    >
      {empty ? <Upload aria-hidden className="size-6 text-ink-3" strokeWidth={1.8} /> : null}
      {children ? <p className="max-w-80 text-pretty">{children}</p> : null}
      <p>
        {t("files.dropZone")}{" "}
        <button
          type="button"
          data-action="pick-files"
          onClick={onPick}
          className="rounded-md font-semibold text-ink underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          {t("files.pick")}
        </button>
      </p>
    </div>
  );
}

function EmptyNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState id="files-empty" action={action}>
      {children}
    </EmptyState>
  );
}

/**
 * The arrow keys walk a list's entries (rows up and down, a grid in all four directions), Home
 * and End jump to its ends; while a preview shows, it follows to the file reached.
 */
function walkEntries(
  event: KeyboardEvent<HTMLUListElement>,
  view: FilesView,
  entries: readonly FolderEntry[],
  follow: ((entry: FolderEntry) => void) | null,
  pickAll: (() => void) | null,
) {
  if (pickAll && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
    event.preventDefault();
    pickAll();
    return;
  }
  const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-entry-link]")];
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (at < 0) return;
  const columns =
    view === "grid"
      ? getComputedStyle(event.currentTarget).gridTemplateColumns.split(" ").length
      : 1;
  const steps: Record<string, number> =
    view === "grid"
      ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }
      : { ArrowUp: -1, ArrowDown: 1 };
  const key = lineKey(event);
  const to =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? links.length - 1
        : key in steps
          ? at + (steps[key] ?? 0)
          : null;
  if (to === null || to < 0 || to >= links.length) return;
  event.preventDefault();
  links[to]?.focus();
  const entry = entries[to];
  if (follow && entry && !entry.folder) follow(entry);
}

/**
 * The working folder as a file manager. On a wide page: the places column (every file, the newest,
 * what Bots handed over, each Bot's folder and the folders' tree), one folder's entries or every
 * file under it by kind and date, a search inside the place, and from 1280 px a preview of the
 * file picked. On a phone the Work tab opens on an overview of the folders, what Bots handed over
 * and what changed lately, and a folder shows its list. Entries are picked to move, download or
 * delete at once; drags move entries onto a folder and drops of files upload into one.
 */
export function FilesScreen({ search }: { search: FilesSearch }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wide = useWide();
  const twoPanes = useTwoPanes();
  const bots = useFileBots();
  const botPlaces = useBotPlaces(bots);
  const folderLabel = useFolderLabel();
  const writes = useFolderWrites();
  const [view, setView] = useFilesView();
  const picker = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  // The bar's search disc: on the overview it brings the field out, in a list it focuses it.
  const [searchAsked, setSearchAsked] = useState(false);
  const [inside, setInside] = useState(false);
  const searched = useDeferredValue(query.trim());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dropping, setDropping] = useState(false);
  const [dropFolder, setDropFolder] = useState<string | null>(null);
  const [previewed, setPreviewed] = useState<FolderEntry | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  const { path = "", kind, when } = search;
  const flat = Boolean(search.all || kind || when);
  // A phone opens the Files section on its overview; a folder, or every file, shows as a list.
  const overview = !wide && path === "" && !flat;
  const title = useWorkTitle(t("files.title"));
  const summary = useFilesSummary(overview);
  const sort: FileSort = search.sort ?? (flat ? "recent" : "name");
  const botId = botOfFolder(path);
  const bot = botId ? bots.get(botId) : undefined;
  const collator = useCollator();
  // Fixed when the filter is picked, so the list is not read again on every render.
  const since = useMemo(() => (when ? Date.now() - FILE_SPANS[when] * DAY : undefined), [when]);

  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    enabled: !flat && !overview,
    meta: { ownErrorState: true },
  });
  const found = useQuery({
    ...orpc.files.find.queryOptions({
      input: { under: path, category: kind, since, sort, limit: FOUND_SHOWN },
    }),
    enabled: flat,
    meta: { ownErrorState: true },
  });
  const searchResult = useQuery({
    ...orpc.files.search.queryOptions({ input: { query: searched, inside, under: path } }),
    enabled: searched.length > 0,
    meta: { ownErrorState: true },
  });
  useEffect(() => {
    setQuery("");
    setSearchAsked(false);
    setPreviewed(null);
  }, [path]);
  useEffect(() => {
    if (searchAsked) searchBox.current?.focus();
  }, [searchAsked]);
  const askSearch = () => {
    setSearchAsked(true);
    searchBox.current?.focus();
  };
  // What is picked belongs to the list it was picked from.
  useEffect(() => setPicked(new Set()), [path, flat, kind, when]);

  const shown = flat ? found : listing;
  // The entries the list shows, in its order: what "all" picks and what a pick refers to.
  const entries = useMemo(
    () =>
      flat ? (found.data?.entries ?? []) : sortEntries(listing.data?.entries ?? [], sort, collator),
    [flat, found.data, listing.data, sort, collator],
  );
  const pickedEntries = entries.filter((entry) => picked.has(entry.path));
  // An entry gone from the list (moved, deleted, renamed) is no longer picked, so a drag of the
  // picked entries never carries one.
  useEffect(
    () =>
      setPicked((was) => {
        const kept = new Set(entries.flatMap((entry) => (was.has(entry.path) ? [entry.path] : [])));
        return kept.size === was.size ? was : kept;
      }),
    [entries],
  );
  // The preview shows the file as the list now has it, and closes once the list no longer has it
  // (renamed, moved, deleted, or filtered out).
  const listed = searched ? searchResult.data?.entries : shown.data?.entries;
  const current =
    previewed && listed ? listed.find((each) => each.path === previewed.path) : previewed;
  const preview = twoPanes ? (current ?? null) : null;
  const code = shown.isError ? errorCode(shown.error) : null;
  const tooBig = (name: string) => toast.error(t("files.uploads.tooBig", { name }));
  const placeLabel = folderLabel(path);
  const update = (next: FilesSearch) => void navigate({ to: "/files", search: next });

  const pick = (paths: readonly string[]) => setPicked(new Set(paths));
  const closePreview = () => {
    const was = previewed?.path;
    setPreviewed(null);
    if (was)
      document
        .querySelector<HTMLAnchorElement>(`[data-entry="${CSS.escape(was)}"] a[data-entry-link]`)
        ?.focus();
  };
  const handlers: EntryHandlers = {
    onPreview: twoPanes ? setPreviewed : null,
    onEdit: setEditing,
    onDelete: (entry) => writes.remove.mutate({ path: entry.path }),
    picked,
    onPick: (entry, on) =>
      setPicked((was) => {
        const next = new Set(was);
        if (on) next.add(entry.path);
        else next.delete(entry.path);
        return next;
      }),
  };
  const dropActions: FolderDropActions = {
    // A folder takes the drop before the page does, so the page's overlay closes here too.
    upload: (files, folder) => {
      setDropping(false);
      sendFiles(files, folder, tooBig);
    },
    move: (paths, folder) =>
      writes.moveMany.mutate(
        { paths, parent: folder },
        {
          onSuccess: () => {
            setPicked(new Set());
            const name = folder ? folderLabel(folder) : t("files.home");
            toast.success(
              paths.length === 1
                ? t("files.moved", { folder: name })
                : t("files.movedMany", { count: paths.length, folder: name }),
            );
          },
          onError: (error) => {
            const stopped = notMoved(error);
            toast.error(
              stopped
                ? t("files.notMoved", { name: nameOf(stopped.path), reason: stopped.reason })
                : t("files.failed"),
            );
          },
        },
      ),
    hover: setDropFolder,
  };

  const entriesView = (list: ListedEntry[], id: string, showFolder: boolean, pickable: boolean) => {
    const listHandlers = pickable ? handlers : { ...handlers, picked: null };
    const walk = (event: KeyboardEvent<HTMLUListElement>) =>
      walkEntries(
        event,
        view,
        list,
        preview ? setPreviewed : null,
        pickable ? () => pick(list.map((entry) => entry.path)) : null,
      );
    const each = (entry: ListedEntry) => {
      const Entry = view === "grid" ? EntryTile : EntryRow;
      return (
        <Entry
          key={entry.path}
          entry={entry}
          showFolder={showFolder}
          bots={bots}
          folderLabel={folderLabel}
          selected={preview?.path === entry.path}
          handlers={listHandlers}
        />
      );
    };
    if (view === "grid")
      return (
        <ul
          id={id}
          data-view={view}
          onKeyDown={walk}
          className="grid grid-cols-[repeat(auto-fill,minmax(9.375rem,1fr))] gap-2.5"
        >
          {list.map(each)}
        </ul>
      );
    // The rows read their card's width, so a narrow column beside the preview stacks them.
    return (
      <div className="@container">
        <div className="card flex flex-col py-1 @min-[34rem]:p-1.5">
          <ListHead showFolder={showFolder} />
          <ul
            id={id}
            data-view={view}
            onKeyDown={walk}
            className="flex flex-col @min-[34rem]:gap-0.5"
          >
            {list.map(each)}
          </ul>
        </div>
      </div>
    );
  };

  const botChat = bot ? (
    <Link to="/bots/$botId" params={{ botId: bot.id }} className={buttonVariants()}>
      {t("files.bot.chat", { bot: bot.name })}
    </Link>
  ) : null;
  const pickFiles = () => picker.current?.click();
  const newFolder = () => setEditing({ kind: "new-folder" });

  /** A place with nothing in it yet: a Bot's folder before it saved a file is not an error. */
  const emptyPlace = (filtered: boolean) =>
    bot ? (
      <EmptyNote action={botChat}>{t("files.bot.empty", { bot: bot.name })}</EmptyNote>
    ) : path === BOTS_FOLDER ? (
      <EmptyNote>{t("files.bot.none")}</EmptyNote>
    ) : flat ? (
      <EmptyNote>{filtered ? t("files.found.empty") : t("files.found.none")}</EmptyNote>
    ) : (
      <DropZone empty onPick={pickFiles}>
        {path ? t("files.empty") : t("files.rootEmpty")}
      </DropZone>
    );

  const content = shown.isPending ? (
    <ListSkeleton label={t("common.loading")} rows={5} />
  ) : shown.isError ? (
    code === "NOT_FOUND" && (bot || path === BOTS_FOLDER) ? (
      emptyPlace(false)
    ) : (
      <LoadError
        message={
          code === "NOT_FOUND"
            ? t("files.missing")
            : code === "SERVICE_UNAVAILABLE"
              ? t("files.noFolder")
              : t("files.loadError")
        }
        retry={code === "NOT_FOUND" ? t("files.home") : t("common.retry")}
        onRetry={() =>
          code === "NOT_FOUND" ? void navigate({ to: "/files", search: {} }) : void shown.refetch()
        }
      />
    )
  ) : flat && found.data ? (
    found.data.entries.length === 0 ? (
      emptyPlace(Boolean(kind || when))
    ) : (
      <div className="flex flex-col gap-2">
        {entriesView(entries, "files-list", true, true)}
        {found.data.entries.length < found.data.total ? (
          <p className="px-4 pt-1 text-footnote text-ink-2">
            {t("files.found.partial", { shown: found.data.entries.length })}
          </p>
        ) : null}
        {found.data.truncated ? (
          <p className="px-4 text-footnote text-ink-2">{t("files.found.truncated")}</p>
        ) : null}
      </div>
    )
  ) : listing.data ? (
    listing.data.entries.length === 0 ? (
      emptyPlace(false)
    ) : (
      <div className="flex flex-col gap-3">
        {entriesView(entries, "files-list", false, true)}
        <DropZone empty={false} onPick={pickFiles} />
      </div>
    )
  ) : null;

  // How much the place holds, after where it is: a folder's entries, or every file found.
  const count =
    flat && found.data ? (
      <span data-found-count={found.data.total}>
        {path
          ? t("files.found.under", { count: found.data.total, place: placeLabel })
          : t("files.found.everywhere", { count: found.data.total })}
      </span>
    ) : listing.data?.entries.length ? (
      t("files.items", { count: listing.data.entries.length })
    ) : null;

  const searchLabel = path ? t("files.searchPlace", { place: placeLabel }) : t("files.search");
  const searchField = (
    <SearchField
      inputRef={searchBox}
      id="files-search"
      label={searchLabel}
      value={query}
      onChange={setQuery}
      onBlur={() => {
        if (!query) setSearchAsked(false);
      }}
      className="w-full"
    />
  );

  const searchSection = searched ? (
    <section
      aria-label={t("files.search")}
      aria-busy={searchResult.isFetching || undefined}
      className="flex flex-col gap-3"
    >
      <Segmented
        legend={t("files.searchIn")}
        value={inside ? "inside" : "names"}
        options={[
          { value: "names", label: t("files.searchNames"), name: t("files.searchNames") },
          { value: "inside", label: t("files.searchInside"), name: t("files.searchInside") },
        ]}
        onChange={(next) => setInside(next === "inside")}
      />
      {searchResult.isPending ? (
        <ListSkeleton label={t("files.searching")} rows={3} />
      ) : searchResult.isError ? (
        <LoadError
          message={t("files.loadError")}
          retry={t("common.retry")}
          onRetry={() => void searchResult.refetch()}
        />
      ) : searchResult.data.entries.length === 0 ? (
        <EmptyState>{inside ? t("files.searchEmptyInside") : t("files.searchEmpty")}</EmptyState>
      ) : (
        <>
          {entriesView(searchResult.data.entries, "files-found", true, false)}
          {searchResult.data.truncated ? (
            <p className="px-4 pt-2 text-footnote text-ink-2">
              {t(inside ? "files.searchMoreInside" : "files.searchMore", {
                count: searchResult.data.entries.length,
              })}
            </p>
          ) : null}
        </>
      )}
    </section>
  ) : null;

  const placeBody = (
    <div className="flex flex-col gap-3.5">
      {pickedEntries.length && !searched ? (
        <SelectionBar
          entries={entries}
          picked={pickedEntries}
          onPick={pick}
          onMove={() => setEditing({ kind: "move", entries: pickedEntries })}
          onDelete={() =>
            writes.removeMany.mutate(
              pickedEntries.map((entry) => entry.path),
              { onSuccess: () => pick([]) },
            )
          }
          deleting={writes.removeMany.isPending}
        />
      ) : (
        <FilesToolbar
          search={search}
          sort={sort}
          view={view}
          searchField={searchField}
          searching={query.trim().length > 0}
          onView={setView}
          onSearch={update}
          onNewFolder={wide ? null : newFolder}
        />
      )}
      <UploadsPanel />
      {searchSection ?? (
        <section aria-label={placeLabel} aria-busy={shown.isFetching || undefined}>
          {content}
        </section>
      )}
    </div>
  );

  // The places column stands beside the list once the island is wide enough for both, and needs
  // more room while a preview shares it.
  const columnShown = preview ? "@min-[72rem]/files:block" : "@min-[52rem]/files:block";
  // Beside the column, the page's own 32 px start would double the drawn 18 px gap.
  const besideColumn = preview ? "@min-[72rem]/files:-ms-5" : "@min-[52rem]/files:-ms-5";

  return (
    <FolderDrop.Provider value={dropActions}>
      <div
        className="@container/files relative"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.defaultPrevented || !inOwnLayer(event)) return;
          if (preview) closePreview();
          else if (picked.size) pick([]);
        }}
        onDragOver={(event) => {
          if (!carriesFiles(event)) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDropping(false);
          setDropFolder(null);
        }}
        onDrop={(event) => {
          setDropping(false);
          setDropFolder(null);
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          sendFiles([...event.dataTransfer.files], path, tooBig);
        }}
      >
        <div className="flex min-h-pane items-start">
          {wide ? (
            <FolderPane search={search} bots={botPlaces} className={cn("hidden", columnShown)} />
          ) : null}
          <div className={cn("min-w-0 flex-1", wide && besideColumn)}>
            <Page
              title={title}
              barTitle={path ? placeLabel : undefined}
              intro={
                overview ? (
                  summary
                ) : path ? (
                  <Breadcrumbs path={path} label={folderLabel} count={count} />
                ) : (
                  count
                )
              }
              width="full"
              search={
                <IconButton
                  variant="raised"
                  data-action="search"
                  label={searchLabel}
                  onClick={askSearch}
                >
                  <Search aria-hidden strokeWidth={1.85} />
                </IconButton>
              }
              actions={
                wide ? null : (
                  <IconButton
                    variant="primary"
                    data-action="upload"
                    label={t("files.upload")}
                    onClick={pickFiles}
                  >
                    <Upload aria-hidden strokeWidth={1.8} />
                  </IconButton>
                )
              }
              aside={
                wide ? (
                  <>
                    <Button
                      data-action="new-folder"
                      icon={<FolderPlus aria-hidden strokeWidth={1.8} />}
                      onClick={newFolder}
                      className="h-11 bg-elevated ps-3 pe-4 text-subhead shadow-card hover:bg-elevated-hover compact:h-11 compact:text-title [&_svg]:size-4.5"
                    >
                      {t("files.newFolder")}
                    </Button>
                    <MainAction
                      data-action="upload"
                      icon={<ArrowUp aria-hidden />}
                      onClick={pickFiles}
                    >
                      {t("files.upload")}
                    </MainAction>
                  </>
                ) : null
              }
            >
              {overview ? (
                <>
                  {searchAsked || query ? searchField : null}
                  <UploadsPanel />
                  {searchSection ?? (
                    <FilesOverview
                      bots={bots}
                      places={botPlaces}
                      folderLabel={folderLabel}
                      handlers={handlers}
                      onNewFolder={newFolder}
                    />
                  )}
                </>
              ) : (
                placeBody
              )}
            </Page>
          </div>
          {preview ? (
            <FilePane
              entry={preview}
              onClose={closePreview}
              onEdit={setEditing}
              onDelete={(entry) => writes.remove.mutate({ path: entry.path })}
            />
          ) : null}
        </div>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          data-upload-input
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])];
            event.target.value = "";
            sendFiles(chosen, path, tooBig);
          }}
        />
        {dropping ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-30 flex justify-center rounded-3xl bg-accent-soft ring-2 ring-focus-ring ring-inset"
          >
            <p className="sticky top-[40%] h-fit rounded-full bg-elevated px-4 py-2 text-subhead font-semibold text-ink shadow-float">
              {dropFolder !== null
                ? t("files.dropInto", {
                    folder: dropFolder ? folderLabel(dropFolder) : t("files.home"),
                  })
                : t("files.dropToUpload")}
            </p>
          </div>
        ) : null}
        <EditSheet
          path={path}
          editing={editing}
          onClose={() => setEditing(null)}
          onMoved={() => pick([])}
        />
      </div>
    </FolderDrop.Provider>
  );
}
