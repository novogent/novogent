import { safeHref } from "./markdown.ts";
import { stepFamily } from "./steps.ts";
import type { TimelineEntry } from "./timeline.ts";

/** A file a Bot changed or handed over in a chat. */
export interface WorkedFile {
  path: string;
  name: string;
  /** Its path inside the company's working folder, where the Files page opens it; null outside. */
  folderPath: string | null;
  changed: boolean;
}

/** What a Bot worked on in a chat: the last web page it opened (a web address) and its files. */
export interface WorkingOn {
  page: string | null;
  files: WorkedFile[];
}

const nameOf = (path: string) => path.split("/").filter(Boolean).pop() ?? path;

/** The way to a chat's messages before the loaded ones, which `workingOn` has not seen. */
export interface OlderMessages {
  busy: boolean;
  load: () => void;
}

/**
 * What a Bot worked on in the chat's loaded turns, newest first: the last web page its browser
 * opened and up to `limit` files it changed or handed over. A changed file's relative path is read
 * from the working folder, where the Bot works.
 */
export function workingOn(entries: TimelineEntry[], limit = 8): WorkingOn {
  let page: string | null = null;
  const files: WorkedFile[] = [];
  const add = (file: WorkedFile) => {
    if (files.length < limit && !files.some((each) => each.path === file.path)) files.push(file);
  };
  for (const entry of [...entries].reverse()) {
    if (entry.kind !== "turn") continue;
    for (const group of [...entry.groups].reverse()) {
      if (group.kind === "text") {
        for (const file of group.files ?? [])
          add({
            path: file.path,
            name: file.name,
            folderPath: file.folderPath ?? null,
            changed: false,
          });
        continue;
      }
      if (group.kind !== "work") continue;
      for (const step of [...group.steps].reverse()) {
        const url = step.args?.url;
        if (page === null && stepFamily(step.tool) === "browser" && typeof url === "string")
          page = safeHref(url.split(",")[0]?.trim() ?? "");
        for (const file of step.changes?.files ?? [])
          add({
            path: file.path,
            name: nameOf(file.path),
            folderPath: file.path.startsWith("/") ? null : file.path,
            changed: true,
          });
      }
    }
  }
  return { page, files };
}
