import { extensionOf } from "@novogent/api/schemas/file-kinds";
import type { FolderEntry } from "@novogent/api/schemas/files";

import { nameOf, parentOf } from "./folder.ts";

/**
 * The name of the zip several picked entries, or one folder, are downloaded as: the folder's own,
 * or that of the folder every picked entry shares; `fallback` for the working folder itself.
 */
export function archiveName(paths: readonly string[], fallback: string): string {
  const [first = "", ...rest] = paths;
  let shared = rest.length ? parentOf(first) : first;
  while (shared && rest.some((path) => !path.startsWith(`${shared}/`))) shared = parentOf(shared);
  return `${nameOf(shared) || fallback}.zip`;
}

/** Whether an entry can be unpacked beside itself. */
export const unpacks = (entry: Pick<FolderEntry, "folder" | "name">): boolean =>
  !entry.folder && extensionOf(entry.name) === "zip";
