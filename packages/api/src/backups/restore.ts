import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
} from "node:fs";
import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  backupFiles,
  lastRestore,
  restoreWay,
  runningRestore,
  startRestore,
  type RestoreProblem,
  type RestoreRequest,
} from "@novogent/installer/backup";
import { ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { followUpdate } from "../hermes-update";
import type { BackupUpload, RestoreEvent, RestoreStatus } from "../schemas/backups";
import { runningStep } from "./job";

// The restore the owner starts on Settings, Backups or a Bot starts for the owner. It stops this
// server, so it runs apart from it (the installer's `startRestore`) and this server only follows
// the record that process keeps in the installation, before the restart and after it.

/** How often the record is read: often enough to see a short restore begin before it stops this server. */
const POLL_MS = 250;

/** How a restore is started and followed; the defaults are the server's. */
export interface RestoreOptions {
  pollMs?: number;
  /** Starts the restore apart from this server; false when it could not. */
  launch?: (home: string, request: RestoreRequest) => boolean;
}

/** Whether this server restores from the app, the stage of a restore running, and how the last ended. */
export function restoreStatus(home: string): RestoreStatus {
  const running = runningRestore(home);
  return {
    way: restoreWay(home) === "here" ? "here" : "noService",
    running: running?.stage ?? null,
    last: running ? null : lastRestore(home),
  };
}

const refused = (problem: RestoreProblem): RestoreEvent => ({
  type: "ended",
  end: {
    outcome: "failed",
    at: new Date().toISOString(),
    problem,
    backupProblem: null,
    changed: false,
    undo: null,
    detail: null,
  },
});

const pause = (ms: number, signal: AbortSignal | undefined) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

/**
 * Follows the restore running in the installation until it ends, each change of its stage once,
 * then says how it ended; with none running it says how the last one ended, if any did. A person
 * who leaves stops only the following: the restore goes on.
 */
export async function* followRestore(
  home: string,
  signal: AbortSignal | undefined,
  options: RestoreOptions = {},
): AsyncGenerator<RestoreEvent> {
  let shown = "";
  while (!signal?.aborted) {
    const running = runningRestore(home);
    if (!running) {
      const end = lastRestore(home);
      if (end) yield { type: "ended", end };
      return;
    }
    const event: RestoreEvent = { type: "step", step: running.stage, backupAt: running.backupAt };
    const key = JSON.stringify(event);
    if (key !== shown) {
      shown = key;
      yield event;
    }
    await pause(options.pollMs ?? POLL_MS, signal);
  }
}

/** Whether Hermes's update runs: following it without starting one ends at once when none does. */
async function updateRuns(context: Pick<Context, "hermes" | "installation">): Promise<boolean> {
  const update = followUpdate(context, { language: "en", start: false }, undefined);
  const first = await update.next();
  await update.return(undefined);
  return first.done !== true;
}

/**
 * Starts a restore, or follows the one already running instead of starting a second, until the
 * backup is open and the restore under way (`started`): it stops this server next, so the call
 * ends there instead of breaking, and `followRestore` tells the rest. A server nothing starts
 * again, a backup running here or Hermes's update refuses it with that reason before anything is
 * touched, and a restore that ends before it began (a wrong key, a missing file) ends the call.
 */
export async function* startOrFollowRestore(
  context: Pick<Context, "hermes" | "installation">,
  request: RestoreRequest,
  signal: AbortSignal | undefined,
  options: RestoreOptions = {},
): AsyncGenerator<RestoreEvent> {
  const home = context.installation;
  const way = home ? restoreWay(home) : "notInstalled";
  if (!home || way !== "here") {
    yield refused(way === "here" ? "notInstalled" : way);
    return;
  }
  if (!runningRestore(home)) {
    const blocked = runningStep(home) ? "busy" : (await updateRuns(context)) ? "updating" : null;
    if (blocked) {
      yield refused(blocked);
      return;
    }
    // From this check to the mark `launch` leaves nothing awaits, so two calls never both start.
    if (!runningRestore(home) && !(options.launch ?? startRestore)(home, request)) {
      yield refused("failed");
      return;
    }
  }
  for await (const event of followRestore(home, signal, options)) {
    yield event;
    if (event.type === "step" && event.step !== "fetching" && event.step !== "opening") {
      yield { type: "started", backupAt: event.backupAt };
      return;
    }
  }
}

// A backup file a person sends from their device, for a restore on a computer that keeps none:
// in chunks, as an upload to the working folder goes, into the installation's `backups/`.

const UPLOAD_FILE = /^\.upload-[0-9a-f]{24}\.age(\.part)?$/;

/** Each installation accepts one upload at a time. */
const uploads = new Map<string, Pick<BackupUpload, "id" | "size">>();

const partOf = (home: string, id: string) => `${backupFiles(home).upload(id)}.part`;

function held(home: string, id: string): { size: number; part: string } {
  const upload = uploads.get(home);
  if (upload?.id !== id || !existsSync(partOf(home, id)))
    throw new ORPCError("NOT_FOUND", { message: "No such upload." });
  return { size: upload.size, part: partOf(home, id) };
}

/** What an upload leaves free on the disk, so the database and the Bots still write while it lands. */
const KEEP_FREE_BYTES = 1024 ** 3;

/** Starts an upload of `size` bytes; an earlier upload, whole or not, is dropped for it. */
export async function startUpload(home: string, size: number): Promise<BackupUpload> {
  if (runningRestore(home)) throw new ORPCError("CONFLICT", { message: "A restore is running." });
  const { folder } = backupFiles(home);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  uploads.delete(home);
  for (const name of readdirSync(folder))
    if (UPLOAD_FILE.test(name)) rmSync(join(folder, name), { force: true });
  const disk = statfsSync(folder);
  if (size + KEEP_FREE_BYTES > disk.bavail * disk.bsize)
    throw new ORPCError("INSUFFICIENT_STORAGE", {
      status: 507,
      message: "The server's disk has no room for this backup.",
    });
  const id = randomBytes(12).toString("hex");
  await writeFile(partOf(home, id), "", { mode: 0o600, flag: "wx" });
  uploads.set(home, { id, size });
  return { id, size, offset: 0 };
}

/**
 * Adds a chunk at `offset`, which must be where the server stands: a chunk cut off or sent twice
 * is refused with the offset to go on from, as `files.upload.chunk` refuses one.
 */
export async function addToUpload(
  home: string,
  id: string,
  offset: number,
  bytes: Uint8Array,
): Promise<BackupUpload> {
  const { size, part } = held(home, id);
  const at = statSync(part).size;
  if (offset !== at)
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "The upload stands elsewhere.",
      data: { offset: at },
    });
  if (at + bytes.byteLength > size)
    throw new ORPCError("PAYLOAD_TOO_LARGE", { message: "More than the upload's size." });
  await appendFile(part, bytes);
  return { id, size, offset: at + bytes.byteLength };
}

/** Closes a whole upload, which a restore then takes by its id. */
export function finishUpload(home: string, id: string): BackupUpload {
  const { size, part } = held(home, id);
  const at = statSync(part).size;
  if (at !== size)
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "The upload stands elsewhere.",
      data: { offset: at },
    });
  renameSync(part, backupFiles(home).upload(id));
  uploads.delete(home);
  return { id, size, offset: size };
}

/** Drops an upload and what the server holds of it. */
export function cancelUpload(home: string, id: string): void {
  rmSync(partOf(home, id), { force: true });
  rmSync(backupFiles(home).upload(id), { force: true });
  if (uploads.get(home)?.id === id) uploads.delete(home);
}
