import { readFileSync, rmSync, writeFileSync } from "node:fs";

import { join } from "node:path";
import { serviceHome } from "../layout";
import { BackupError } from "./errors";

/** Whether a process with this id runs on this computer. */
export const alive = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** When Linux started a process, in the kernel's own ticks; null where there is no `/proc`. */
function startOf(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    // The name before the last bracket can hold spaces; the start is the 20th field after it.
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19] ?? null;
  } catch {
    return null;
  }
}

/**
 * Names a process so that no later one is taken for it. A container gives the same few ids out
 * again at each start, so its id alone would make a mark a dead process left look held for good.
 */
export function processMark(pid = process.pid): string {
  const start = startOf(pid);
  return start ? `${pid}.${start}` : String(pid);
}

/** Whether the process a mark names still runs. */
export function markAlive(mark: string): boolean {
  const [id, start] = mark.trim().split(".");
  const pid = Number(id);
  return alive(pid) && (!start || startOf(pid) === start);
}

const serviceMark = (home: string) => join(serviceHome(home), ".service-change");

/** A restore, software update or workspace creation changes the shared service. */
export function holdService(home: string) {
  return holdRunning(serviceMark(home));
}

/** Whether a running process holds the mark at `file`. */
export function isHeld(file: string): boolean {
  try {
    return markAlive(readFileSync(file, "utf8"));
  } catch {
    return false;
  }
}

/** Whether a restore, a software update or a workspace creation runs. */
export const serviceHeld = (home: string): boolean => isHeld(serviceMark(home));

/**
 * Marks a backup or a restore running in the installation, for the server's scheduled run, a press
 * in Settings and the `novogent` command alike; another one running throws `busy`. A mark whose
 * process ended is taken over. Returns the release.
 */
export function holdRunning(file: string): () => void {
  try {
    writeFileSync(file, processMark(), { flag: "wx", mode: 0o600 });
  } catch {
    const holder = readFileSync(file, "utf8").trim();
    if (markAlive(holder))
      throw new BackupError("busy", `A backup or restore runs (process ${holder})`);
    rmSync(file, { force: true });
    writeFileSync(file, processMark(), { flag: "wx", mode: 0o600 });
  }
  return () => rmSync(file, { force: true });
}
