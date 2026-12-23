import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  holding,
  holds,
  lockDirectory,
  readOwner,
  release,
  tryAcquire,
} from "../src/heavy-lock.mjs";

const script = resolve(dirname(fileURLToPath(import.meta.url)), "../src/heavy-lock.mjs");

const scratch = [];
const tempLock = () => {
  const dir = mkdtempSync(join(tmpdir(), "heavy-lock-"));
  scratch.push(dir);
  return lockDirectory(dir);
};
afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const owner = (pid) => ({
  pid,
  command: "vitest run",
  cwd: "/checkout/tooling/context",
  startedAt: "2026-10-03T00:00:00.000Z",
});

/** A pid no process holds: past the default pid range of every platform. */
const DEAD_PID = 2 ** 22 + 7;

describe("heavy-check lock", () => {
  it("is held by one owner at a time and reports that owner to a waiter", () => {
    const lock = tempLock();
    deepStrictEqual(tryAcquire(lock, owner(process.pid)), { acquired: true });
    deepStrictEqual(tryAcquire(lock, owner(process.pid + 1)), {
      acquired: false,
      holder: owner(process.pid),
    });
    release(lock, process.pid);
    strictEqual(existsSync(lock), false);
    deepStrictEqual(tryAcquire(lock, owner(process.pid)), { acquired: true });
  });

  it("takes over a lock whose owner process is gone, and never releases another owner's", () => {
    const lock = tempLock();
    tryAcquire(lock, owner(DEAD_PID));
    deepStrictEqual(tryAcquire(lock, owner(process.pid)), { acquired: true });
    strictEqual(readOwner(lock)?.pid, process.pid);
    release(lock, DEAD_PID);
    strictEqual(readOwner(lock)?.pid, process.pid);
  });

  it("takes over a lock directory whose owner file is empty", () => {
    const lock = tempLock();
    mkdirSync(lock, { recursive: true });
    writeFileSync(join(lock, "owner.json"), "");
    deepStrictEqual(tryAcquire(lock, owner(process.pid)), { acquired: true });
    strictEqual(readOwner(lock)?.pid, process.pid);
  });

  it("runs a command already under the lock directly, without waiting for it", async () => {
    const root = mkdtempSync(join(tmpdir(), "heavy-lock-root-"));
    scratch.push(root);
    const copy = join(root, "tooling/scripts/src/heavy-lock.mjs");
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(script, copy);
    tryAcquire(lockDirectory(root), owner(process.pid));
    const child = spawn(process.execPath, [copy, process.execPath, "-e", "process.exit(4)"], {
      env: { ...process.env, HEAVY_LOCK_HELD: "heavy-check" },
      stdio: "ignore",
    });
    strictEqual(await new Promise((done) => child.on("exit", done)), 4);
    strictEqual(readOwner(lockDirectory(root))?.pid, process.pid);
  });

  it("keeps a named lock apart: a smoke run does not hold back the default lock", async () => {
    const root = mkdtempSync(join(tmpdir(), "heavy-lock-root-"));
    scratch.push(root);
    const copy = join(root, "tooling/scripts/src/heavy-lock.mjs");
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(script, copy);
    tryAcquire(lockDirectory(root, "smoke"), owner(process.pid));
    const env = { ...process.env };
    delete env.HEAVY_LOCK_HELD;
    const free = spawn(process.execPath, [copy, process.execPath, "-e", "process.exit(5)"], {
      env,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let waited = "";
    free.stderr.on("data", (chunk) => {
      waited += chunk;
    });
    strictEqual(await new Promise((done) => free.on("close", done)), 5);
    strictEqual(waited.includes("waiting for"), false, "the default lock was free");

    const named = spawn(
      process.execPath,
      [copy, "--lock", "smoke", process.execPath, "-e", "process.exit(6)"],
      { env, stdio: ["ignore", "ignore", "pipe"] },
    );
    let stderr = "";
    named.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    setTimeout(() => release(lockDirectory(root, "smoke"), process.pid), 1_200);
    strictEqual(await new Promise((done) => named.on("close", done)), 6);
    strictEqual(stderr.includes("waiting for"), true, "the same name waits for its holder");
    strictEqual(holds({ HEAVY_LOCK_HELD: "smoke" }), false);
    strictEqual(holds(holding({ HEAVY_LOCK_HELD: "smoke" })), true);
    strictEqual(holds(holding({ HEAVY_LOCK_HELD: "smoke" }), "smoke"), true);
  });

  it("marks its command as a holder in the form a holder's own checks read", async () => {
    const root = mkdtempSync(join(tmpdir(), "heavy-lock-root-"));
    scratch.push(root);
    const copy = join(root, "tooling/scripts/src/heavy-lock.mjs");
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(script, copy);
    const env = { ...process.env };
    delete env.HEAVY_LOCK_HELD;
    const child = spawn(
      process.execPath,
      [copy, process.execPath, "-e", "process.stdout.write(process.env.HEAVY_LOCK_HELD ?? '')"],
      { env, stdio: ["ignore", "pipe", "ignore"] },
    );
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    strictEqual(await new Promise((done) => child.on("exit", done)), 0);
    strictEqual(holds({ HEAVY_LOCK_HELD: stdout }), true);
  });

  it("does not skip the lock for a CI variable, since there is no hosted CI", async () => {
    const root = mkdtempSync(join(tmpdir(), "heavy-lock-root-"));
    scratch.push(root);
    const copy = join(root, "tooling/scripts/src/heavy-lock.mjs");
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(script, copy);
    const lock = lockDirectory(root);
    tryAcquire(lock, owner(process.pid));
    const env = { ...process.env, CI: "1" };
    delete env.HEAVY_LOCK_HELD;
    const child = spawn(process.execPath, [copy, process.execPath, "-e", "process.exit(0)"], {
      env,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    setTimeout(() => release(lock, process.pid), 1_200);
    const started = Date.now();
    strictEqual(await new Promise((done) => child.on("exit", done)), 0);
    strictEqual(Date.now() - started >= 1_000, true);
    strictEqual(stderr.includes("waiting for"), true);
  });

  it("runs the command only once the live holder releases, and frees the lock after", async () => {
    // A copy under a scratch root locks that root, never this checkout.
    const root = mkdtempSync(join(tmpdir(), "heavy-lock-root-"));
    scratch.push(root);
    const copy = join(root, "tooling/scripts/src/heavy-lock.mjs");
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(script, copy);
    const lock = lockDirectory(root);
    tryAcquire(lock, owner(process.pid));
    const started = Date.now();
    const env = { ...process.env };
    delete env.CI;
    delete env.HEAVY_LOCK_HELD;
    const child = spawn(process.execPath, [copy, process.execPath, "-e", "process.exit(3)"], {
      env,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    setTimeout(() => release(lock, process.pid), 1_500);
    const code = await new Promise((done) => child.on("exit", done));
    strictEqual(code, 3);
    strictEqual(Date.now() - started >= 1_500, true);
    strictEqual(stderr.includes(`pid ${process.pid}`), true);
    strictEqual(existsSync(lock), false);
  });
});
