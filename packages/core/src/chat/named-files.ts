import { fileRefKey, readFileRef } from "@novogent/api/schemas/file-ref";
import { isFolderPath } from "@novogent/api/schemas/folder-path";

import type { ChatFileDoor } from "../files/chat-files.ts";
import type { FileMark, SentMark } from "./file-marks.ts";
import type { TimelineEntry } from "./timeline.ts";

/** A file a conversation named, by its signed address and the door it is read through. */
export interface NamedFile {
  door: ChatFileDoor;
  path: string;
  name: string;
  size: number | null;
}

const lastPart = (path: string) => path.split(/[\\/]/).pop() || path;

function namedIn(entry: TimelineEntry): NamedFile[] {
  if (entry.kind === "user")
    return entry.attachments.flatMap((file) =>
      "path" in file && file.kind !== "audio"
        ? [
            {
              door: file.kind === "image" ? "image" : "attachment",
              path: file.path,
              name: file.name,
              size: null,
            },
          ]
        : [],
    );
  if (entry.kind !== "turn") return [];
  return entry.groups.flatMap((group): NamedFile[] => {
    if (group.kind === "work")
      return group.images.map((path) => ({
        door: "image",
        path,
        name: lastPart(readFileRef(path)?.path ?? path),
        size: null,
      }));
    if (group.kind !== "text") return [];
    return (group.files ?? []).map(({ kind, path, name, size }) => ({
      door: kind === "image" ? "image" : "deliverable",
      path,
      name,
      size,
    }));
  });
}

/** The file at `path` on its Bot's computer as the conversation last named it. */
function fileNamed(entries: readonly TimelineEntry[], path: string): NamedFile | null {
  for (let at = entries.length - 1; at >= 0; at--) {
    const entry = entries[at];
    const found = entry && namedIn(entry).findLast((file) => readFileRef(file.path)?.path === path);
    if (found) return found;
  }
  return null;
}

/**
 * The newest address the conversation gives a file it named at `path`: a file its Bot worked on
 * again opens only by one signed since, where several people share the working folder.
 */
export function newestAddress(entries: readonly TimelineEntry[], path: string): string {
  const key = fileRefKey(path);
  let newest = path;
  for (const entry of entries)
    for (const file of namedIn(entry))
      if (
        fileRefKey(file.path) === key &&
        (readFileRef(file.path)?.at ?? 0) > (readFileRef(newest)?.at ?? 0)
      )
        newest = file.path;
  return newest;
}

/**
 * Where a comment of a sent message stands: a page of a reply or an app, a file its conversation
 * named, or a working-folder one.
 * Null when what is drawn of the conversation does not name the file.
 */
export function sentMarkFile(
  entries: readonly TimelineEntry[],
  { path, of, place }: SentMark,
): FileMark | null {
  const version = { at: null, size: null };
  if (of) return { file: of, name: of.kind === "app" ? of.app : lastPart(path), version, place };
  const named = fileNamed(entries, path);
  if (named)
    return {
      file: { kind: "chat", door: named.door, path: named.path },
      name: named.name,
      version,
      place,
    };
  if (!path || !isFolderPath(path) || /^(?:~|[A-Za-z]:)/.test(path)) return null;
  return { file: { kind: "folder", path }, name: lastPart(path), version, place };
}
