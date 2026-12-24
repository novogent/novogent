import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { BOTS_FOLDER, type FolderEntry } from "@novogent/api/schemas/files";

import type { FileSort, FilesSearch } from "./search.ts";

export const parentOf = (path: string) =>
  path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const joinPath = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

/** The Bot whose own folder `path` is (`bots/<botId>`), or null for any other path. */
export function botOfFolder(path: string): string | null {
  const [top, bot, ...rest] = path.split("/");
  return top === BOTS_FOLDER && bot && COMPANY_BOT_ID.test(bot) && rest.length === 0 ? bot : null;
}

/** The Bot whose folder holds `path`, at any depth, or null outside the Bots' folders. */
export function botAbove(path: string): string | null {
  const [top, bot] = path.split("/");
  return top === BOTS_FOLDER && bot && COMPANY_BOT_ID.test(bot) ? bot : null;
}

/** The subfolder of `folder` on the way down to `deeper`, or null when `deeper` is not under it. */
export function stepToward(folder: string, deeper: string): string | null {
  if (deeper === folder || (folder && !deeper.startsWith(`${folder}/`))) return null;
  const step = (folder ? deeper.slice(folder.length + 1) : deeper).split("/")[0] ?? "";
  return joinPath(folder, step);
}

/** The address of a file's page, for a teammate signed in to the same workspace. */
export const filePageAddress = (origin: string, path: string) =>
  `${origin}/files/view?path=${encodeURIComponent(path)}`;

/** Which place the page shows: the whole folder, the newest files, or a Bot's own folder. */
export function placeOf(search: FilesSearch) {
  const path = search.path ?? "";
  const flat = Boolean(search.all || search.kind || search.when);
  return {
    home: path === "" && !flat,
    recent: path === "" && flat,
    inBot: botAbove(path),
  };
}

/** Folders first, then the order the person chose; names compare as a person reads them. */
export function sortEntries(
  entries: readonly FolderEntry[],
  sort: FileSort,
  collator: Intl.Collator,
) {
  return [...entries].sort((a, b) => {
    if (a.folder !== b.folder) return a.folder ? -1 : 1;
    const byName = collator.compare(a.name, b.name);
    if (sort === "recent") return (b.at ?? 0) - (a.at ?? 0) || byName;
    if (sort === "size") return (b.size ?? 0) - (a.size ?? 0) || byName;
    return byName;
  });
}
