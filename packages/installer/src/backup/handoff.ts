import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import { z } from "zod";

import { writeAtomic } from "../state";
import { BackupError } from "./errors";
import { makeBackup, type FindPeer } from "./make";
import { runBackup } from "./run-backup";
import { alive, holdRunning } from "./running";
import { backupProblemSchema, lastBackupSchema, BACKUP_NAME, isIncomplete } from "./schemas";
import { backupFiles } from "./settings";

const command = z.strictObject({
  id: z.uuid(),
  server: z.uuid(),
  pid: z.number().int().positive(),
  undo: z.string().min(1).max(8192).nullable(),
});
const ready = z.strictObject({ server: z.uuid(), pid: z.number().int().positive() });
const response = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("run"), last: lastBackupSchema }),
  z.strictObject({ kind: z.literal("undo"), name: z.string().regex(BACKUP_NAME) }),
  z.strictObject({ kind: z.literal("error"), problem: backupProblemSchema }),
]);

// Only the installed server has the admitted channels. Hand it a fixed action through
// the owner's private folder. No key material, paths or executable arguments cross it.
function mailbox(home: string) {
  const root = join(backupFiles(home).folder, ".commands");
  return {
    root,
    owner: join(root, "owner"),
    inbox: join(root, "request"),
    result: (id: string) => join(root, id + ".result"),
  };
}
function read(path: string): unknown {
  const stat = lstatSync(path);
  if (
    !stat.isFile() ||
    stat.size > 16384 ||
    (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0))
  )
    throw new BackupError("archive", "Invalid backup request");
  return JSON.parse(readFileSync(path, "utf8"));
}

export function listenForBackup(home: string, peer: FindPeer) {
  const { root, owner, inbox, result } = mailbox(home);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const dir = lstatSync(root);
  if (
    !dir.isDirectory() ||
    (process.getuid && (dir.uid !== process.getuid() || (dir.mode & 0o077) !== 0))
  )
    throw new BackupError("archive", "Unsafe backup request folder");
  const server = randomUUID();
  const take = async () => {
    if (!existsSync(inbox)) return;
    const input = command.parse(read(inbox));
    if (input.server !== server || !alive(input.pid)) return;
    const claimed = join(root, input.id + ".active");
    renameSync(inbox, claimed);
    let reply: z.infer<typeof response>;
    try {
      if (input.undo) {
        const made = await makeBackup(home, {
          recipient: input.undo,
          label: "before-restore",
          peer,
        });
        if (isIncomplete(made.manifest.missing))
          throw new BackupError("archive", "The undo point is incomplete");
        reply = { kind: "undo", name: made.name };
      } else {
        const { last } = await runBackup(home, { peer });
        reply = { kind: "run", last };
      }
    } catch (error) {
      const problem = backupProblemSchema.safeParse(error instanceof BackupError && error.problem);
      reply = { kind: "error", problem: problem.success ? problem.data : "archive" };
    } finally {
      rmSync(claimed, { force: true });
    }
    if (alive(input.pid)) writeAtomic(result(input.id), JSON.stringify(reply), 0o600);
  };
  // A file watcher is not enough: macOS drops events while many files change, and the request
  // would then wait for nobody. Looking at one path four times a second costs next to nothing.
  const poll = setInterval(() => void take().catch(() => undefined), 250).unref();
  const stop = () => {
    clearInterval(poll);
    if (existsSync(owner) && ready.parse(read(owner)).server === server) rmSync(owner);
  };
  writeAtomic(owner, JSON.stringify({ server, pid: process.pid }), 0o600);
  return stop;
}

/** The process id of the server that listens in this installation, or null when none runs. */
export function listeningServer(home: string): number | null {
  const { owner } = mailbox(home);
  if (!existsSync(owner)) return null;
  const { pid } = ready.parse(read(owner));
  return alive(pid) ? pid : null;
}

export async function serverBackup(home: string, undo: string | null) {
  const { root, owner, inbox, result } = mailbox(home);
  if (!existsSync(owner)) return null;
  const { server, pid } = ready.parse(read(owner));
  if (!alive(pid)) return null;
  const id = randomUUID();
  const release = holdRunning(join(root, "requester"));
  try {
    // An abandoned request belongs to a dead client. Never replay it after restart.
    rmSync(inbox, { force: true });
    writeAtomic(inbox, JSON.stringify({ server, id, pid: process.pid, undo }), 0o600);
    const started = Date.now();
    while (!existsSync(result(id))) {
      if (
        !existsSync(owner) ||
        !alive(pid) ||
        ready.parse(read(owner)).server !== server ||
        (!existsSync(join(root, id + ".active")) &&
          !existsSync(result(id)) &&
          Date.now() - started > 10_000)
      )
        throw new BackupError("busy", "The server did not acknowledge the backup");
      await wait(100);
    }
    const reply = response.parse(read(result(id)));
    if (reply.kind === "error")
      throw new BackupError(reply.problem, "The server could not create a backup");
    if ((reply.kind === "run") !== (undo === null))
      throw new BackupError("archive", "Unexpected response");
    return reply;
  } finally {
    rmSync(inbox, { force: true });
    rmSync(result(id), { force: true });
    release();
  }
}
