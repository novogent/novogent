import { FILE_CATEGORIES, type FileCategory } from "@novogent/api/schemas/file-kinds";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import {
  ArrowUpDown,
  ChevronDown,
  FolderPlus,
  LayoutGrid,
  List,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { browserStorage } from "@/components/shell/browser";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/shell/menu";

import { FILE_SORTS, FILE_SPANS, type FileSort, type FileSpan, type FilesSearch } from "./search";

export type FilesView = "list" | "grid";
const VIEW_KEY = "novogent.files.view";

/** List or grid, kept on this device. */
export function useFilesView(): [FilesView, (view: FilesView) => void] {
  const [view, setView] = useState<FilesView>(() =>
    browserStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list",
  );
  return [
    view,
    (next) => {
      browserStorage.setItem(VIEW_KEY, next);
      setView(next);
    },
  ];
}

const ANY = "any";
const KINDS: readonly FileCategory[] = [...FILE_CATEGORIES, "other"];
const SPANS = Object.keys(FILE_SPANS) as FileSpan[];

/**
 * A filter as a white pill that names its choice and opens the choices as a menu; once a choice
 * narrows the list the pill turns to the ink, as a chosen filter does.
 */
function FilterMenu<T extends string>({
  id,
  icon: Icon,
  label,
  value,
  options,
  active,
  onChange,
}: {
  id: string;
  icon?: LucideIcon;
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  active: boolean;
  onChange: (value: T) => void;
}) {
  const chosen = options.find((option) => option.value === value) ?? options[0];
  return (
    <Menu>
      <MenuTrigger
        data-filter={id}
        aria-label={`${label}: ${chosen?.label ?? ""}`}
        className={cn(
          "pressable flex h-11 max-w-56 flex-none items-center gap-1.5 rounded-full pe-2.5 ps-3 text-footnote font-medium compact:h-10 compact:text-subhead",
          active
            ? "bg-accent text-accent-ink hover:bg-accent-hover"
            : "bg-elevated text-ink shadow-card hover:bg-elevated-hover data-popup-open:bg-elevated-hover",
        )}
      >
        {Icon ? <Icon aria-hidden className="size-4 flex-none" strokeWidth={1.8} /> : null}
        <span className="truncate">{chosen?.label}</span>
        <ChevronDown
          aria-hidden
          className={cn("size-3.75 flex-none", active ? "opacity-70" : "text-ink-3")}
          strokeWidth={1.8}
        />
      </MenuTrigger>
      <MenuContent align="start">
        <MenuRadioGroup
          value={value}
          onValueChange={(next: unknown) => {
            const option = options.find((each) => each.value === next);
            if (option) onChange(option.value);
          }}
        >
          {options.map((option) => (
            <MenuRadioItem key={option.value} value={option.value} data-option={option.value}>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

/** List or grid as two icons on a round grey track, the one shown raised in white. */
function ViewToggle({ view, onView }: { view: FilesView; onView: (view: FilesView) => void }) {
  const { t } = useTranslation();
  const icon = (Icon: LucideIcon) => <Icon className="size-4.5" strokeWidth={1.8} />;
  return (
    <Segmented
      look="view"
      legend={t("files.filter.view")}
      value={view}
      options={[
        { value: "list", label: icon(List), name: t("files.filter.list") },
        { value: "grid", label: icon(LayoutGrid), name: t("files.filter.grid") },
      ]}
      onChange={onView}
      className="flex-none"
    />
  );
}

/**
 * The row over a place: the search inside it, the filters (a kind and how recently it changed
 * list every file under the folder, newest first; the order applies to whatever shows) and list or
 * grid. While a search is typed, the filters step aside, as they do not narrow a search.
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
  /** A new folder from the row, where the page's title row has no room for the button. */
  onNewFolder: (() => void) | null;
}) {
  const { t } = useTranslation();
  const filtered = Boolean(search.kind || search.when || search.sort || search.all);
  const path = search.path ? { path: search.path } : {};
  return (
    <div className="@container">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="min-w-0 basis-full @min-[28rem]:flex-1 @min-[28rem]:basis-30">
          {searchField}
        </div>
        {searching ? (
          <span className="flex-1 @min-[28rem]:hidden" />
        ) : (
          <div className="scroll-fade-x -my-1 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] @min-[28rem]:flex-none @min-[28rem]:overflow-visible @min-[28rem]:[mask-image:none]">
            <FilterMenu<FileCategory | typeof ANY>
              id="kind"
              label={t("files.filter.kind")}
              value={search.kind ?? ANY}
              active={search.kind !== undefined}
              options={[
                { value: ANY, label: t("files.filter.anyKind") },
                ...KINDS.map((kind) => ({ value: kind, label: t(`files.kinds.${kind}`) })),
              ]}
              onChange={(kind) => onSearch({ ...search, kind: kind === ANY ? undefined : kind })}
            />
            <FilterMenu<FileSpan | typeof ANY>
              id="when"
              label={t("files.filter.when")}
              value={search.when ?? ANY}
              active={search.when !== undefined}
              options={[
                { value: ANY, label: t("files.filter.anyTime") },
                ...SPANS.map((span) => ({ value: span, label: t(`files.spans.${span}`) })),
              ]}
              onChange={(when) => onSearch({ ...search, when: when === ANY ? undefined : when })}
            />
            <FilterMenu<FileSort>
              id="sort"
              icon={ArrowUpDown}
              label={t("files.filter.sort")}
              value={sort}
              active={false}
              options={FILE_SORTS.map((each) => ({ value: each, label: t(`files.sorts.${each}`) }))}
              onChange={(next) => onSearch({ ...search, sort: next })}
            />
            {filtered ? (
              <Button
                variant="accent"
                data-action="clear-filters"
                icon={<X aria-hidden strokeWidth={2} />}
                onClick={() => onSearch(path)}
                className="flex-none"
              >
                {t("files.filter.clear")}
              </Button>
            ) : null}
          </div>
        )}
        <ViewToggle view={view} onView={onView} />
        {onNewFolder ? (
          <IconButton
            variant="raised"
            data-action="new-folder"
            label={t("files.newFolder")}
            onClick={onNewFolder}
          >
            <FolderPlus aria-hidden strokeWidth={1.8} />
          </IconButton>
        ) : null}
      </div>
    </div>
  );
}
