import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { hermesRoot, type HermesInstall } from "./install";

// An API host runs in its own process group, so stopping it also stops what it started. A server
// killed outright (SIGKILL, an out-of-memory kill, a supervisor stopping its group) never stops its
// host, and the host lives on with nobody to call it. Each host is recorded with the server that
// started it; a server that starts stops the hosts whose server is gone.

const recordSchema = z.object({ owner: z.number().int() });

const folder = (install: Pick<HermesInstall, "home">) =>
  join(hermesRoot(install), "novogent", "api-hosts");

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

/** Whether `pid` is still a `hermes serve` this package started, not a process that reused the id. */
function isApiHost(pid: number): boolean {
  try {
    const command =
      process.platform === "linux"
        ? readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").join(" ")
        : execFileSync("ps", ["-p", String(pid), "-o", "command="], { encoding: "utf8" });
    return / serve --isolated /.test(` ${command} `);
  } catch {
    return false;
  }
}

/** Notes that this server started the API host `pid`. */
export function recordHost(install: Pick<HermesInstall, "home">, pid: number): void {
  try {
    mkdirSync(folder(install), { recursive: true });
    writeFileSync(join(folder(install), `${pid}.json`), JSON.stringify({ owner: process.pid }));
  } catch {
    // Without the record a later start cannot stop this host if this server is killed outright.
  }
}

export function forgetHost(install: Pick<HermesInstall, "home">, pid: number): void {
  rmSync(join(folder(install), `${pid}.json`), { force: true });
}

/** Stops the API hosts of servers that no longer run, and forgets every host that is gone. */
export function stopOrphanedHosts(install: Pick<HermesInstall, "home">): void {
  let names: string[];
  try {
    names = readdirSync(folder(install));
  } catch {
    return;
  }
  for (const name of names) {
    const pid = Number(/^(\d+)\.json$/.exec(name)?.[1]);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    let owner = 0;
    try {
      const record = recordSchema.safeParse(
        JSON.parse(readFileSync(join(folder(install), name), "utf8")),
      );
      if (record.success) owner = record.data.owner;
    } catch {
      // An unreadable record has no owner to wait for.
    }
    if (owner > 0 && alive(owner)) continue;
    if (alive(pid) && isApiHost(pid)) {
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        // The group is already gone.
      }
    }
    forgetHost(install, pid);
  }
}
