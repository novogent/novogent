import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";
import { botOfFolder, errorCode, type FilesSearch, parentOf } from "@novogent/core";
import {
  type Editing,
  useBotPlaces,
  useFileBots,
  useFilesPlace,
  useFilesSummary,
  useFolderLabel,
  useFolderWrites,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, MainAction } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Upload } from "lucide-react-native";
import { Fragment, useDeferredValue, useEffect, useMemo, useState } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";

import { useWorkTitle, WorkSwitch } from "@/components/board/work-switch";
import { useShell } from "@/components/shell/shell-context";
import { TabPage } from "@/components/shell/tab-page";
import { back, backTo, go, type Path, swap } from "@/lib/go";
import { useFileSources, useUploads } from "@/lib/upload";

import { type EntryHandlers, EntryMenu, EntryRow, EntryTile, type ListedEntry } from "./entries";
import { FilesOverview } from "./home";
import { MoreButton, useFirst } from "./long-list";
import { FileSourcesMenu } from "./picked-files";
import { SELECTION_ROOM, SelectionBar } from "./selection";
import { FilesToolbar, type FilesView, useFilesView } from "./toolbar";
import { UploadsPanel } from "./uploads-panel";
import { EditSheet } from "./writes";

/** The address of a place of the Files page, as the web's. */
function placeAddress(search: FilesSearch): Path {
  const query = Object.entries(search)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join("&");
  return query ? `/files?${query}` : "/files";
}

/** The folders above the one open, each a press away. */
function Breadcrumbs({ path, label }: { path: string; label: (path: string) => string }) {
  const { t } = useTranslation();
  const parts = path.split("/");
  const above = ["", ...parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"))];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t("files.path")}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ alignItems: "center" }}
      className="-mt-3"
    >
      {above.map((folder) => (
        <Fragment key={folder}>
          <Pressable
            testID={`crumb-${folder}`}
            accessibilityRole="link"
            onPress={() => backTo(placeAddress(folder ? { path: folder } : {}))}
            className="min-h-11 justify-center px-1 active:opacity-60"
          >
            <Text size="footnote" tone="ink-2">
              {label(folder)}
            </Text>
          </Pressable>
          <Text size="footnote" tone="ink-3" accessible={false}>
            /
          </Text>
        </Fragment>
      ))}
      <Text size="footnote" strong className="px-1">
        {label(path)}
      </Text>
    </ScrollView>
  );
}

/** One list of entries, as rows of a card or as tiles, the first ones until the rest are asked for. */
function Entries({
  list,
  view,
  ...props
}: {
  list: readonly ListedEntry[];
  view: FilesView;
  showFolder: boolean;
  bots: ReturnType<typeof useFileBots>;
  folderLabel: (path: string) => string;
  handlers: EntryHandlers;
}) {
  const { wide } = useShell();
  const [all, setAll] = useState(false);
  const { shown, more } = useFirst(list, all);
  return (
    <View className="gap-3">
      {view === "grid" ? (
        <View className="-mx-1.25 flex-row flex-wrap gap-y-2.5">
          {shown.map((entry) => (
            <View key={entry.path} className={`px-1.25 ${wide ? "w-1/3" : "w-1/2"}`}>
              <EntryTile entry={entry} {...props} />
            </View>
          ))}
        </View>
      ) : (
        <ListGroup>
          {shown.map((entry) => (
            <EntryRow key={entry.path} entry={entry} {...props} />
          ))}
        </ListGroup>
      )}
      {more ? <MoreButton onPress={() => setAll(true)} /> : null}
    </View>
  );
}

function Remark({ children }: { children: string }) {
  return (
    <Text size="footnote" tone="ink-2" className="px-1">
      {children}
    </Text>
  );
}

const NONE: ReadonlySet<string> = new Set();

/**
 * The working folder as a file manager. It opens on an overview of the folders, what Bots handed
 * over and what changed lately; a folder shows its entries, or every file under it by kind and date.
 * The search looks inside the place. A held press picks an entry, and what is picked is moved,
 * shared or deleted at once.
 */
export function FilesScreen({ search }: { search: FilesSearch }) {
  const { t } = useTranslation();
  const { wide } = useShell();
  const bots = useFileBots();
  const botPlaces = useBotPlaces(bots);
  const folderLabel = useFolderLabel();
  const writes = useFolderWrites();
  const [view, setView] = useFilesView();
  const [query, setQuery] = useState("");
  const [inside, setInside] = useState(false);
  const searched = useDeferredValue(query.trim());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [menu, setMenu] = useState<{ entry: FolderEntry; open: boolean } | null>(null);
  const [choosing, setChoosing] = useState(false);

  const { path = "", kind, when } = search;
  const flat = Boolean(search.all || kind || when);
  const overview = path === "" && !flat;
  const title = useWorkTitle(t("files.title"));
  const summary = useFilesSummary(overview);
  const botId = botOfFolder(path);
  const bot = botId ? bots.get(botId) : undefined;
  const {
    sort,
    listing,
    found,
    searched: searchResult,
    entries,
  } = useFilesPlace(search, { overview, query: searched, inside });
  const shown = flat ? found : listing;
  const code = shown.isError ? errorCode(shown.error) : null;
  const placeLabel = folderLabel(path);

  // What is picked belongs to the list it was picked from, and an entry gone from it (moved,
  // deleted, renamed) is no longer picked.
  const place = [path, kind, when, search.all].join("|");
  const [picks, setPicks] = useState<{ place: string; paths: ReadonlySet<string> }>({
    place,
    paths: NONE,
  });
  const asked = picks.place === place ? picks.paths : NONE;
  const pickedEntries = entries.filter((entry) => asked.has(entry.path));
  const picked = useMemo(
    () => new Set(entries.flatMap((entry) => (asked.has(entry.path) ? [entry.path] : []))),
    [entries, asked],
  );
  const pick = (paths: readonly string[]) => setPicks({ place, paths: new Set(paths) });
  const picking = picked.size > 0 && !searched;
  useEffect(() => {
    if (!picking) return;
    const pressed = BackHandler.addEventListener("hardwareBackPress", () => {
      setPicks((was) => ({ ...was, paths: NONE }));
      return true;
    });
    return () => pressed.remove();
  }, [picking]);

  const { sendTo } = useUploads();
  const sources = useFileSources((files) => sendTo(path, files));
  const upload = () => setChoosing(true);
  const newFolder = () => setEditing({ kind: "new-folder" });
  const update = (next: FilesSearch) => swap(placeAddress(next));

  const handlers: EntryHandlers = {
    onEdit: setEditing,
    onDelete: (entry) => writes.remove.mutate({ path: entry.path }),
    onMenu: (entry) => setMenu({ entry, open: true }),
    picked,
    onPick: (entry, on) =>
      pick(on ? [...picked, entry.path] : [...picked].filter((each) => each !== entry.path)),
  };
  const lists = { view, bots, folderLabel };

  /** A place with nothing in it yet: a Bot's folder before it saved a file is not an error. */
  const emptyPlace = (filtered: boolean) =>
    bot ? (
      <EmptyState
        title={t("files.bot.empty", { bot: bot.name })}
        action={
          <Button onPress={() => go(`/bots/${bot.id}`)}>
            {t("files.bot.chat", { bot: bot.name })}
          </Button>
        }
      />
    ) : path === BOTS_FOLDER ? (
      <EmptyState title={t("files.bot.none")} />
    ) : flat ? (
      <EmptyState title={filtered ? t("files.found.empty") : t("files.found.none")} />
    ) : (
      <EmptyState
        title={path ? t("files.empty") : t("files.rootEmpty")}
        action={
          <Button icon={Upload} onPress={upload}>
            {t("files.upload")}
          </Button>
        }
      />
    );

  const content = shown.isPending ? (
    <ListSkeleton rows={5} />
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
              : code === "FORBIDDEN"
                ? t("phone.files.ownerOnly")
                : t("files.loadError")
        }
        retry={code === "NOT_FOUND" ? t("files.home") : undefined}
        onRetry={() => (code === "NOT_FOUND" ? backTo("/files") : void shown.refetch())}
      />
    )
  ) : entries.length === 0 ? (
    emptyPlace(Boolean(kind || when))
  ) : (
    <>
      <Entries key={place} list={entries} showFolder={flat} handlers={handlers} {...lists} />
      {flat && found.data && found.data.entries.length < found.data.total ? (
        <Remark>{t("files.found.partial", { shown: found.data.entries.length })}</Remark>
      ) : null}
      {flat && found.data?.truncated ? <Remark>{t("files.found.truncated")}</Remark> : null}
    </>
  );

  const results = searched ? (
    <>
      <Segmented
        legend={t("files.searchIn")}
        surface="ground"
        value={inside ? "inside" : "names"}
        options={[
          { value: "names", label: t("files.searchNames") },
          { value: "inside", label: t("files.searchInside") },
        ]}
        onChange={(next) => setInside(next === "inside")}
      />
      {searchResult.isPending ? (
        <ListSkeleton rows={3} />
      ) : searchResult.isError ? (
        <LoadError message={t("files.loadError")} onRetry={() => void searchResult.refetch()} />
      ) : searchResult.data.entries.length === 0 ? (
        <EmptyState title={inside ? t("files.searchEmptyInside") : t("files.searchEmpty")} />
      ) : (
        <>
          <Entries
            key={`${searched}|${inside}`}
            list={searchResult.data.entries}
            showFolder
            handlers={{ ...handlers, picked: null }}
            {...lists}
          />
          {searchResult.data.truncated ? (
            <Remark>
              {t(inside ? "files.searchMoreInside" : "files.searchMore", {
                count: searchResult.data.entries.length,
              })}
            </Remark>
          ) : null}
        </>
      )}
    </>
  ) : null;

  // How much the place holds: a folder's entries, or every file found.
  const count =
    flat && found.data
      ? path
        ? t("files.found.under", { count: found.data.total, place: placeLabel })
        : t("files.found.everywhere", { count: found.data.total })
      : listing.data?.entries.length
        ? t("files.items", { count: listing.data.entries.length })
        : undefined;
  const searchField = (
    <SearchField
      testID="files-search"
      surface="ground"
      label={path ? t("files.searchPlace", { place: placeLabel }) : t("files.search")}
      value={query}
      onChange={setQuery}
    />
  );
  const above = parentOf(path);
  const Frame = overview ? TabPage : Page;

  return (
    <View className="flex-1 bg-bg">
      <Frame
        {...(overview ? { pushed: true, search: null } : {})}
        title={path ? placeLabel : title}
        lead={overview && !wide ? <WorkSwitch /> : undefined}
        intro={overview ? (summary ?? undefined) : count}
        onBack={() =>
          back(overview ? "/board" : placeAddress(above && !flat ? { path: above } : {}))
        }
        action={
          <MainAction testID="upload" icon={Upload} onPress={upload}>
            {t("files.upload")}
          </MainAction>
        }
        below={picking ? SELECTION_ROOM : 0}
      >
        {path ? <Breadcrumbs path={path} label={folderLabel} /> : null}
        {overview ? (
          searchField
        ) : (
          <FilesToolbar
            search={search}
            sort={sort}
            view={view}
            searchField={searchField}
            searching={query.trim().length > 0}
            onView={setView}
            onSearch={update}
            onNewFolder={newFolder}
          />
        )}
        <UploadsPanel />
        {results ??
          (overview ? (
            <FilesOverview
              bots={bots}
              places={botPlaces}
              folderLabel={folderLabel}
              handlers={handlers}
              onNewFolder={newFolder}
            />
          ) : (
            content
          ))}
      </Frame>
      {picking ? (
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
      ) : null}
      {menu ? (
        <EntryMenu
          entry={menu.entry}
          open={menu.open}
          onClose={() => setMenu({ ...menu, open: false })}
          handlers={searched || overview ? { ...handlers, picked: null } : handlers}
        />
      ) : null}
      <FileSourcesMenu open={choosing} onClose={() => setChoosing(false)} sources={sources} />
      <EditSheet
        path={path}
        editing={editing}
        onClose={() => setEditing(null)}
        onMoved={() => pick([])}
      />
    </View>
  );
}
