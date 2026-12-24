import type { FileCategory } from "@novogent/api/schemas/file-kinds";
import {
  FILE_KINDS,
  FILE_SORTS,
  FILE_SPANS,
  type FileSort,
  type FilesSearch,
  type FileSpan,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { FolderPlus, SlidersHorizontal, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { useSession } from "@/lib/session";

export type FilesView = "list" | "grid";
const VIEW_KEY = "novogent.files.view";

/** List or grid, kept with the person's other marks on this phone. */
export function useFilesView(): [FilesView, (view: FilesView) => void] {
  const { storage } = useSession();
  const [view, setView] = useState<FilesView>(() =>
    storage.getItem(VIEW_KEY) === "grid" ? "grid" : "list",
  );
  return [
    view,
    (next) => {
      storage.setItem(VIEW_KEY, next);
      setView(next);
    },
  ];
}

const ANY = "any";
const SPANS = Object.keys(FILE_SPANS) as FileSpan[];

/** A filter that narrows the list, as an ink pill that takes it off when pressed. */
function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityHint={t("files.filter.clear")}
      onPress={onClear}
      hitSlop={4}
      className="min-h-9 flex-row items-center gap-1.5 rounded-full bg-accent px-3.5 py-1"
    >
      <Text size="footnote" tone="accent-ink" strong className="shrink">
        {label}
      </Text>
      <Icon icon={X} size={14} tone="accent-ink" />
    </Pressable>
  );
}

/**
 * The row over a place: the search inside it, a new folder, and the sheet with the filters (a kind
 * and how recently it changed list every file under the folder, newest first), the order and list or
 * grid. The filters in use stand under it. While a search is typed they step aside, as they do not
 * narrow a search.
 */
export function FilesToolbar({
  search,
  sort,
  view,
  searchField,
  searching,
  onView,
  onSearch,
  onNewFolder,
}: {
  search: FilesSearch;
  sort: FileSort;
  view: FilesView;
  searchField: ReactNode;
  searching: boolean;
  onView: (view: FilesView) => void;
  onSearch: (next: FilesSearch) => void;
  onNewFolder: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { kind, when } = search;
  const filtered = Boolean(kind || when || search.sort || search.all);
  const clear = () => onSearch(search.path ? { path: search.path } : {});
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">{searchField}</View>
        <IconButton
          testID="files-options"
          variant="raised"
          icon={SlidersHorizontal}
          label={t("phone.files.options")}
          onPress={() => setOpen(true)}
        />
        <IconButton
          testID="new-folder"
          variant="raised"
          icon={FolderPlus}
          label={t("files.newFolder")}
          onPress={onNewFolder}
        />
      </View>
      {!searching && (kind || when) ? (
        <View className="flex-row flex-wrap items-center gap-2">
          {kind ? (
            <FilterPill
              label={t(`files.kinds.${kind}`)}
              onClear={() => onSearch({ ...search, kind: undefined })}
            />
          ) : null}
          {when ? (
            <FilterPill
              label={t(`files.spans.${when}`)}
              onClear={() => onSearch({ ...search, when: undefined })}
            />
          ) : null}
        </View>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={t("phone.files.options")}>
        <View className="gap-4 px-5 pb-2">
          <Segmented<FilesView>
            look="view"
            legend={t("files.filter.view")}
            value={view}
            options={[
              { value: "list", label: t("files.filter.list") },
              { value: "grid", label: t("files.filter.grid") },
            ]}
            onChange={onView}
          />
          <Select<FileCategory | typeof ANY>
            testID="filter-kind"
            label={t("files.filter.kind")}
            value={kind ?? ANY}
            options={[
              { value: ANY, label: t("files.filter.anyKind") },
              ...FILE_KINDS.map((each) => ({ value: each, label: t(`files.kinds.${each}`) })),
            ]}
            onChange={(next) => onSearch({ ...search, kind: next === ANY ? undefined : next })}
          />
          <Select<FileSpan | typeof ANY>
            testID="filter-when"
            label={t("files.filter.when")}
            value={when ?? ANY}
            options={[
              { value: ANY, label: t("files.filter.anyTime") },
              ...SPANS.map((each) => ({ value: each, label: t(`files.spans.${each}`) })),
            ]}
            onChange={(next) => onSearch({ ...search, when: next === ANY ? undefined : next })}
          />
          <Select<FileSort>
            testID="filter-sort"
            label={t("files.filter.sort")}
            value={sort}
            options={FILE_SORTS.map((each) => ({ value: each, label: t(`files.sorts.${each}`) }))}
            onChange={(next) => onSearch({ ...search, sort: next })}
          />
          {filtered ? (
            <Button testID="clear-filters" icon={X} onPress={clear}>
              {t("files.filter.clear")}
            </Button>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}
