import type { FileChange, FileChanges } from "@novogent/api/schemas/chat";
import type { Checkpoint } from "@novogent/api/schemas/checkpoints";

import { entryEnd, type TimelineEntry, type TurnGroup } from "./timeline.ts";

/**
 * Every file a turn's edits changed, once per path with the lines summed across its steps, in the
 * order the turn first touched them; null when no step changed a file.
 */
export function turnChanges(groups: TurnGroup[]): FileChanges | null {
  const byPath = new Map<string, FileChange>();
  let more = false;
  for (const group of groups) {
    if (group.kind !== "work") continue;
    for (const step of group.steps) {
      if (!step.changes) continue;
      more ||= step.changes.more;
      for (const file of step.changes.files) {
        const known = byPath.get(file.path);
        byPath.set(
          file.path,
          known
            ? { ...known, added: known.added + file.added, removed: known.removed + file.removed }
            : { ...file },
        );
      }
    }
  }
  return byPath.size ? { files: [...byPath.values()], more } : null;
}

/**
 * The server's path to a Bot's own folder, under whatever name the company's folder has, or to the
 * company's folder by the names an installation gives it: `~/Novogent`, else `workspace`.
 */
const COMPANY_FOLDER = /^(?:.*\/bots\/b~[0-9a-f]+|.*?\/(?:Novogent|workspace))\//;

/**
 * A changed file as a person reads it: its name, and its folder within the Bot's own folder or the
 * company's, whose place on the server says nothing. A file anywhere else keeps its whole folder.
 */
export function changedFileName(path: string): { name: string; folder: string } {
  const own = path.replace(COMPANY_FOLDER, "");
  const cut = own.lastIndexOf("/");
  return { name: own.slice(cut + 1), folder: cut > 0 ? own.slice(0, cut) : "" };
}

/** The tools Hermes takes a file snapshot before: file writes, and terminal commands that delete. */
const SNAPSHOT_TOOLS = new Set(["write_file", "patch", "terminal"]);

/**
 * Whether a turn may have changed files Hermes snapshots: its edits show changes, or it ran a tool
 * Hermes snapshots before. A reply read back from the history carries no changes, only its tools.
 */
export function mayChangeFiles(groups: TurnGroup[]): boolean {
  return groups.some(
    (group) =>
      group.kind === "work" &&
      group.steps.some((step) => step.changes || SNAPSHOT_TOOLS.has(step.tool)),
  );
}

/** Hermes stamps a snapshot to the second, so it may read up to a second before what preceded it. */
const STAMP_MS = 1000;

/**
 * The snapshot each finished reply's changes go back to, by the reply's entry id: the first one
 * Hermes took after the entry before the reply and by the reply's end, which holds the files as they
 * were before it. A snapshot Hermes took before a restore belongs to no reply.
 */
export function replyCheckpoints(
  entries: readonly TimelineEntry[],
  checkpoints: readonly Checkpoint[],
): Map<string, Checkpoint> {
  const taken = checkpoints
    .filter((checkpoint) => !checkpoint.beforeRestore)
    .sort((a, b) => a.at - b.at);
  const out = new Map<string, Checkpoint>();
  let since: number | null = null;
  for (const entry of entries) {
    if (entry.kind === "turn" && !entry.live && entry.endedAt !== null) {
      const from = since ?? entry.startedAt ?? entry.endedAt;
      const end = entry.endedAt;
      const first = taken.find(
        (checkpoint) => checkpoint.at > from - STAMP_MS && checkpoint.at <= end,
      );
      if (first) out.set(entry.id, first);
    }
    const end = entryEnd(entry);
    if (end !== null && entry.kind !== "time") since = Math.max(since ?? end, end);
  }
  return out;
}
