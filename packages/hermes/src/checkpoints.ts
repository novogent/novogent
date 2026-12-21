import { createHash } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { protectedPath } from "./file-roots";
import { writeInOrder } from "./file-writes";
import { z } from "zod";

import type { HermesApi } from "./api";
import type { BotConnection } from "./connection";
import { assertProfileName } from "./profile-name";
import { gatewayErrorCode } from "./vault";

// File snapshots. Before a Bot's file tools or a destructive command change its working folder,
// Hermes takes a checkpoint of that folder (at most one per folder per turn) into the profile's
// shadow store, when the profile's `checkpoints.enabled` is on; a session reads that setting when
// Hermes builds it. The `rollback.*` gateway methods work on a live session's working folder:
//
//   rollback.list     its checkpoints, newest first (`enabled: false` while it takes none)
//   rollback.diff     the stat and unified diff from a checkpoint to the folder now, cut at 4000
//   rollback.restore  one file, or every file a Bot wrote that nobody edited by hand since; Hermes
//                     takes a pre-rollback snapshot first, and a whole restore also takes the newest
//                     exchange out of the chat so the Bot works from the restored files. A whole
//                     restore is refused mid-turn (4009) and while another app holds the chat (4090)

/** One snapshot of a chat's working folder, newest first. */
export interface Checkpoint {
  /** Hermes's hash of it. */
  id: string;
  /** When Hermes took it, in epoch milliseconds (to the second). */
  at: number;
  /** Hermes took it before restoring another one, so it holds the files as they were then. */
  beforeRestore: boolean;
}

const listSchema = z.object({
  enabled: z.boolean(),
  checkpoints: z.array(
    z.object({ hash: z.string(), timestamp: z.string(), message: z.string().nullish() }),
  ),
});

const BEFORE_RESTORE = /^pre-rollback snapshot/;

/** The chat's snapshots; `enabled` false while its session takes none. */
export async function listCheckpoints(
  bot: BotConnection,
  topic: string | null,
): Promise<{ enabled: boolean; checkpoints: Checkpoint[] }> {
  const chat = await bot.open(topic);
  const listed = await bot.call("rollback.list", { session_id: chat.sessionId }, listSchema);
  return {
    enabled: listed.enabled,
    checkpoints: listed.checkpoints.flatMap((row) => {
      const at = Date.parse(row.timestamp);
      return Number.isNaN(at)
        ? []
        : [{ id: row.hash, at, beforeRestore: BEFORE_RESTORE.test(row.message ?? "") }];
    }),
  };
}

/** One line of a file's difference: added since the snapshot, removed since, unchanged or a hunk. */
export interface DiffLine {
  kind: "add" | "remove" | "same" | "hunk";
  text: string;
}

/** One file that differs from the snapshot, by its path inside the working folder. */
export interface FileDiff {
  path: string;
  /** The snapshot does not hold it: a restore of every file removes it, one of it alone cannot. */
  created: boolean;
  added: number;
  removed: number;
  lines: DiffLine[];
}

export interface CheckpointDiff {
  files: FileDiff[];
  /** Hermes cut the difference short, so the last file may show only part of its lines. */
  cut: boolean;
  version: string | null;
}

/** Hermes's cap on the difference it returns. */
const DIFF_CAP = 4000;
const diffSchema = z.object({ stat: z.string().nullish(), diff: z.string().nullish() });

const pathOf = (line: string, side: "a" | "b") => {
  const path = line.slice(4).trim();
  if (path === "/dev/null") return null;
  return path.startsWith(`${side}/`) ? path.slice(2) : path;
};

/** The files of a `git diff` with their lines; the header lines name each file. */
export function readUnifiedDiff(text: string): FileDiff[] {
  const files: FileDiff[] = [];
  let file: FileDiff | null = null;
  let header = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("diff --git ")) {
      file = {
        path: / b\/(.+)$/.exec(line)?.[1] ?? line.slice(11),
        created: false,
        added: 0,
        removed: 0,
        lines: [],
      };
      files.push(file);
      header = true;
      continue;
    }
    if (!file) continue;
    if (header) {
      if (line.startsWith("--- ")) {
        const before = pathOf(line, "a");
        if (before) file.path = before;
        else file.created = true;
      } else if (line.startsWith("+++ ")) file.path = pathOf(line, "b") ?? file.path;
      if (!line.startsWith("@@")) continue;
      header = false;
    }
    if (line.startsWith("@@")) file.lines.push({ kind: "hunk", text: line });
    else if (line.startsWith("+")) {
      file.added += 1;
      file.lines.push({ kind: "add", text: line.slice(1) });
    } else if (line.startsWith("-")) {
      file.removed += 1;
      file.lines.push({ kind: "remove", text: line.slice(1) });
    } else if (line.startsWith(" ")) file.lines.push({ kind: "same", text: line.slice(1) });
  }
  return files;
}

// Hermes passes the selection to Git as a pathspec. Accept only a literal relative filename.
function safeSnapshotPath(path: string) {
  const parts = path.split("/");
  return (
    !protectedPath(parts) &&
    !/[:*?[\]\\\p{Cc}]/u.test(path) &&
    parts.every((part) => part !== "" && part !== ".." && part !== ".")
  );
}

/** How the chat's working folder differs from a snapshot now. */
export async function checkpointDiff(
  bot: BotConnection,
  id: string,
  topic: string | null,
  scope: string,
): Promise<CheckpointDiff> {
  const chat = await bot.open(topic);
  const result = await bot.call(
    "rollback.diff",
    { session_id: chat.sessionId, hash: id },
    diffSchema,
  );
  const diff = result.diff ?? "";
  const files = readUnifiedDiff(diff);
  const cut = diff.length >= DIFF_CAP;
  // A rename or a symlink can affect a path the review card does not show.
  const safe =
    !cut &&
    (diff.length === 0 ? !result.stat : files.length > 0) &&
    !/^(?:rename |copy |Binary files |diff --git "|.*mode 120000)/m.test(diff) &&
    files.every(({ path }) => safeSnapshotPath(path));
  const version = safe
    ? createHash("sha256")
        .update(
          JSON.stringify([
            scope,
            bot.profile,
            bot.workspace,
            chat.sessionId,
            topic,
            id,
            result.stat,
            diff,
          ]),
        )
        .digest("hex")
    : null;
  return { files, cut, version };
}

/**
 * Why Hermes did not restore: the Bot is answering (`busy`, a whole restore only), another app
 * holds the chat (`held`), or Hermes refused with its own words (`refused`).
 */
export class RestoreRefused extends Error {
  override name = "RestoreRefused";
  constructor(
    readonly reason: "busy" | "held" | "refused" | "stale" | "unsafe",
    detail: string,
  ) {
    super(detail);
  }
}

const restoreSchema = z.object({
  success: z.boolean(),
  error: z.string().nullish(),
  skipped_user_edits: z.array(z.string()).nullish(),
  history_removed: z.number().nullish(),
});

export interface Restored {
  /** Files somebody edited by hand since the Bot wrote them, which Hermes left as they are. */
  kept: string[];
  /** Hermes took the newest exchange out of the chat. */
  rewound: boolean;
}

/** Puts one file, or every file the Bot changed since the snapshot, back as the snapshot holds it. */
export async function restoreCheckpoint(
  bot: BotConnection,
  id: string,
  file: string | null,
  topic: string | null,
  review: { scope: string; version: string; signal?: AbortSignal },
): Promise<Restored> {
  const read = async () => {
    const diff = await checkpointDiff(bot, id, topic, review.scope);
    if (!diff.version) throw new RestoreRefused("unsafe", "");
    if (diff.version !== review.version) throw new RestoreRefused("stale", "");
    if (file !== null && !diff.files.some((each) => each.path === file && !each.created))
      throw new RestoreRefused("unsafe", "");
    return diff;
  };
  const diff = await read();
  const root = bot.workspace ? await realpath(bot.workspace) : null;
  const paths = root
    ? [
        ...new Set(
          diff.files
            .filter((each) => file === null || each.path === file)
            .map((each) => join(root, each.path)),
        ),
      ].sort()
    : [];
  const locked = async (index: number): Promise<Restored> => {
    const path = paths[index];
    if (path) return writeInOrder(path, () => locked(index + 1));
    for (const target of paths) {
      // Deleted files can be restored only through a real parent inside this workspace.
      let checked = target;
      for (;;) {
        const info = await lstat(checked).catch((error: unknown) => {
          if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
          throw error;
        });
        if (info) {
          if (
            (checked === target ? !info.isFile() : !info.isDirectory()) ||
            (await realpath(checked)) !== checked
          )
            throw new RestoreRefused("unsafe", "");
          break;
        }
        if (checked === root || dirname(checked) === checked)
          throw new RestoreRefused("unsafe", "");
        checked = dirname(checked);
      }
    }
    await read();
    review.signal?.throwIfAborted();
    return restoreFromGateway(bot, id, file, topic);
  };
  return locked(0);
}

async function restoreFromGateway(
  bot: BotConnection,
  id: string,
  file: string | null,
  topic: string | null,
): Promise<Restored> {
  const chat = await bot.open(topic);
  const result = await bot
    .call(
      "rollback.restore",
      { session_id: chat.sessionId, hash: id, ...(file ? { file_path: file } : {}) },
      restoreSchema,
    )
    .catch((error: unknown) => {
      const code = gatewayErrorCode(error);
      const detail = error instanceof Error ? error.message : String(error);
      if (code === 4009) throw new RestoreRefused("busy", detail);
      if (code === 4090) throw new RestoreRefused("held", detail);
      throw error;
    });
  if (!result.success) throw new RestoreRefused("refused", result.error ?? "");
  return {
    kept: result.skipped_user_edits ?? [],
    rewound: (result.history_removed ?? 0) > 0,
  };
}

const okSchema = z.object({ ok: z.literal(true) });

/**
 * Turns the Bot's file snapshots on or off (`checkpoints.enabled`). Hermes deep-merges the body
 * into the profile's config; a chat follows it once Hermes builds its session again.
 */
export async function setFileSnapshots(
  api: Pick<HermesApi, "request">,
  profile: string,
  on: boolean,
): Promise<void> {
  assertProfileName(profile);
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { checkpoints: { enabled: on } } },
    schema: okSchema,
  });
}
