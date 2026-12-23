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

const serviceMark = (home: string) => join(serviceHome(home), ".service-change");

/** A restore, software update or workspace creation changes the shared service. */
export function holdService(home: string) {
  return holdRunning(serviceMark(home));
}

/** Whether a running process holds the mark at `file`. */
export function isHeld(file: string): boolean {
  try {
    return alive(Number(readFileSync(file, "utf8").trim()));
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
    writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch {
    const holder = Number(readFileSync(file, "utf8").trim());
    if (alive(holder))
      throw new BackupError("busy", `A backup or restore runs (process ${holder})`);
    rmSync(file, { force: true });
    writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
  }
  return () => rmSync(file, { force: true });
}
