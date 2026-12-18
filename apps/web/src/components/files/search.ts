import { FILE_CATEGORIES, type FileCategory } from "@novogent/api/schemas/file-kinds";
import { isFolderPath } from "@novogent/api/schemas/folder-path";

// Route definitions load with the shell, so this check imports nothing heavier than the path rule
// and the file groups.

/** How far back the Files page's "Changed" filter reaches. */
export const FILE_SPANS = { day: 1, week: 7, month: 30, year: 365 } as const;
export type FileSpan = keyof typeof FILE_SPANS;
export const FILE_SORTS = ["recent", "name", "size"] as const;
export type FileSort = (typeof FILE_SORTS)[number];
const KINDS: readonly FileCategory[] = [...FILE_CATEGORIES, "other"];

/** What the Files page shows: a folder, and the filters that list every file under it instead. */
export interface FilesSearch {
  path?: string;
  kind?: FileCategory;
  when?: FileSpan;
  sort?: FileSort;
  /** Every file under the folder, at any depth, rather than the folder's own entries. */
  all?: true;
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

/** The `?path=` of a files page: a path inside the working folder, or none for the folder itself. */
export function folderSearch(search: Record<string, unknown>): { path?: string } {
  const path = search.path;
  return { path: typeof path === "string" && path && isFolderPath(path) ? path : undefined };
}

/** The Files page's search: its folder, then each filter it knows; anything else is dropped. */
export function filesSearch(search: Record<string, unknown>): FilesSearch {
  return {
    ...folderSearch(search),
    kind: oneOf(KINDS, search.kind) ? search.kind : undefined,
    when: oneOf(Object.keys(FILE_SPANS) as FileSpan[], search.when) ? search.when : undefined,
    sort: oneOf(FILE_SORTS, search.sort) ? search.sort : undefined,
    all: search.all === true ? true : undefined,
  };
}
