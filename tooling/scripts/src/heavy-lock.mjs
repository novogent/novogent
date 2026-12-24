#!/usr/bin/env node
/**
 * `heavy-lock <command...>` runs a package's `test` or `check-types` command,
 * `pnpm smoke`, or `pnpm run ci`, under the checkout-wide heavy-check lock (AGENTS.md "One
 * heavy check at a time"), so agents sharing this checkout run one at a time
 * instead of slowing each other past their timeouts.
 *
 * The lock is the directory `.cache/heavy-check.lock`, created atomically,
 * holding its owner's pid, command, directory and start time. A waiter polls
 * until it is free; a lock whose owner process no longer exists is taken
 * over, because only a dead owner proves it stale, never its age. A command
 * already under the lock (`HEAVY_LOCK_HELD` names it, set for its children)
 * runs directly, so the gate's nested checks do not wait for the gate itself.
 * There is no hosted CI, so a `CI` variable does not skip the lock.
 *
 * `heavy-lock --lock <name> <command...>` takes a separate lock of that name
 * (`.cache/<name>.lock`) instead. `pnpm smoke` uses `--lock smoke`: its runs
 * must not overlap each other, because their specs talk to the same Bots of
 * the smoke workspaces, but they need not hold back typechecks and unit tests.
 * `pnpm smoke:native` takes it too: simulators beside browsers overload the machine.
 * `HEAVY_LOCK_HELD` lists the locks a process already holds, comma-separated,
 * so a nested command waits only for the others. `holds` and `holding` are the
 * one reader and writer of that list; `ci.mjs` uses them too.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const POLL_MS = 1_000;
const HELD = "HEAVY_LOCK_HELD";

export const DEFAULT_LOCK = "heavy-check";

export const lockDirectory = (root, name = DEFAULT_LOCK) => join(root, ".cache", `${name}.lock`);

const heldLocks = (value) =>
  new Set(
    (value ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
  );

/** Whether a process with this environment already holds the lock `name`. */
export const holds = (env, name = DEFAULT_LOCK) => heldLocks(env[HELD]).has(name);

/** The environment for a command run by a holder of the lock `name`, which holds it too. */
export const holding = (env, name = DEFAULT_LOCK) => ({
  ...env,
  [HELD]: [...new Set([...heldLocks(env[HELD]), name])].join(","),
});

const ownerFile = (lock) => join(lock, "owner.json");

/** The lock's recorded owner, or null when the file is missing or unreadable. */
export const readOwner = (lock) => {
  try {
    return JSON.parse(readFileSync(ownerFile(lock), "utf8"));
  } catch {
    return null;
  }
};

/** True while a process with this pid exists. */
export const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists under another user.
    return error?.code === "EPERM";
  }
};

/**
 * Takes the lock for `owner` once, or reports who holds it. The owner record
 * is written into a private directory that is then renamed to the lock path,
 * so a lock directory always carries a complete owner file; one without it is
 * an orphan and is taken over like a dead owner's.
 */
export const tryAcquire = (lock, owner) => {
  mkdirSync(dirname(lock), { recursive: true });
  const staging = `${lock}.${process.pid}.tmp`;
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging);
  try {
    writeFileSync(ownerFile(staging), JSON.stringify(owner));
    renameSync(staging, lock);
    return { acquired: true };
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    if (!["EEXIST", "ENOTEMPTY", "EPERM"].includes(error?.code)) throw error;
    const holder = readOwner(lock);
    if (!holder || !alive(holder.pid)) {
      rmSync(lock, { recursive: true, force: true });
      return tryAcquire(lock, owner);
    }
    return { acquired: false, holder };
  }
};

/** Releases the lock when `pid` still owns it. */
export const release = (lock, pid) => {
  if (readOwner(lock)?.pid === pid) rmSync(lock, { recursive: true, force: true });
};

const describeHolder = (holder) =>
  holder
    ? `\`${holder.command}\` (pid ${holder.pid}) in ${holder.cwd}, since ${holder.startedAt}`
    : "another check";

const run = (command, args, env) =>
  new Promise((done) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env,
      shell: process.platform === "win32",
    });
    const forward = (signal) => child.kill(signal);
    process.on("SIGINT", forward);
    process.on("SIGTERM", forward);
    child.on("error", (error) => {
      console.error(`heavy-lock: ${error.message}`);
      done(127);
    });
    child.on("exit", (code, signal) => done(code ?? (signal ? 1 : 0)));
  });

const main = async () => {
  let argv = process.argv.slice(2);
  let name = DEFAULT_LOCK;
  if (argv[0] === "--lock") {
    name = argv[1] ?? "";
    argv = argv.slice(2);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
      console.error(`heavy-lock: invalid lock name ${JSON.stringify(name)}`);
      process.exit(2);
    }
  }
  const [command, ...args] = argv;
  if (!command) {
    console.error("usage: heavy-lock [--lock <name>] <command> [args...]");
    process.exit(2);
  }
  if (holds(process.env, name)) {
    process.exit(await run(command, args, process.env));
  }

  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const lock = lockDirectory(root, name);
  const owner = {
    pid: process.pid,
    command: [command, ...args].join(" "),
    cwd: process.cwd(),
    startedAt: new Date().toISOString(),
  };
  let reported = false;
  for (;;) {
    const attempt = tryAcquire(lock, owner);
    if (attempt.acquired) break;
    if (!reported) {
      console.error(`heavy-lock: waiting for ${describeHolder(attempt.holder)}`);
      reported = true;
    }
    await new Promise((wait) => setTimeout(wait, POLL_MS));
  }
  process.on("exit", () => release(lock, process.pid));
  const code = await run(command, args, holding(process.env, name));
  process.exit(code);
};

// pnpm links the bin through a shim, so compare real paths.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  await main();
}
