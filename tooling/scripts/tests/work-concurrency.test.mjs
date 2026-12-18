import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { once } from "node:events";
import {
  inspectLock,
  openStore,
  publishRecord,
  readStore,
  withWorkLock,
} from "../src/work-store.mjs";
import {
  create,
  edit,
  fixture,
  get,
  installCli,
  readyTask,
  repository,
} from "./helpers/work-fixture.mjs";

const run = (root, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [join(root, "tooling/scripts/src/work-cli.mjs"), ...args],
      { cwd: root, timeout: 15000 },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status, signal) => resolve({ status, signal, stdout, stderr }));
  });

test("two real CLI claimants cannot both acquire the same task", async () => {
  const root = fixture();
  installCli(root);
  const task = readyTask(root);
  const args = [
    "transition",
    "--id",
    task.id,
    "--expect",
    task.hash,
    "--to",
    "in_progress",
    "--json",
  ];
  const results = await Promise.all([
    run(root, [...args, "--actor", "session-a"]),
    run(root, [...args, "--actor", "session-b"]),
  ]);
  assert.equal(results.filter((result) => result.status === 0).length, 1);
  const loser = results.find((result) => result.status !== 0);
  assert.ok(["WORK_LOCKED", "STALE_RECORD"].includes(JSON.parse(loser.stderr).error.code));
  const winner = JSON.parse(results.find((result) => result.status === 0).stdout).data;
  assert.equal(get(root, task).owner, winner.owner);
  assert.equal(get(root, task).history.filter((event) => event.to === "in_progress").length, 1);
});

test("live writers exclude readers and lock inspection reports the actual holder", async () => {
  const root = fixture();
  const storeUrl = pathToFileURL(join(repository, "tooling/scripts/src/work-store.mjs")).href;
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { withWorkLock } from ${JSON.stringify(storeUrl)};
    withWorkLock(${JSON.stringify(root)}, () => { process.stdout.write("locked\\n"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000); });`,
    ],
    { timeout: 15000 },
  );
  const exit = once(child, "close");
  try {
    await once(child.stdout, "data");
    assert.throws(() => readStore(root), { code: "WORK_LOCKED" });
    assert.throws(() => create(root), { code: "WORK_LOCKED" });
    const lock = inspectLock(root);
    assert.equal(lock.held, true);
    assert.equal(JSON.parse(lock.details).pid, child.pid);
  } finally {
    child.kill("SIGKILL");
    await exit;
  }
  assert.equal(inspectLock(root).held, true);
  unlinkSync(join(root, "docs/work/.create-record.lock"));
  assert.deepEqual(readStore(root), []);
});

test("failure before publication preserves the original and cleans the staged file", () => {
  const root = fixture();
  const task = create(root);
  const original = readFileSync(join(root, task.path), "utf8");
  assert.throws(
    () =>
      withWorkLock(root, (store) =>
        publishRecord(store, task.path, "replacement", {
          create: false,
          verify: () => {
            throw new Error("Injected pre-publication failure");
          },
        }),
      ),
    /Injected pre-publication failure/,
  );
  assert.equal(readFileSync(join(root, task.path), "utf8"), original);
  assert.deepEqual(readdirSync(join(root, "docs/work")).sort(), ["plans", "tasks"]);
});

test("exclusive publication cannot overwrite an occupied target", () => {
  const root = fixture();
  const task = create(root);
  const original = readFileSync(join(root, task.path), "utf8");
  assert.throws(
    () =>
      publishRecord(openStore(root), task.path, "replacement", {
        create: true,
        verify: () => {},
      }),
    { code: "EEXIST" },
  );
  assert.equal(readFileSync(join(root, task.path), "utf8"), original);
});

test("SIGKILL during a staged update leaves the original intact and recovery is explicit", () => {
  const root = fixture();
  const task = create(root);
  const original = readFileSync(join(root, task.path), "utf8");
  const storeUrl = pathToFileURL(join(repository, "tooling/scripts/src/work-store.mjs")).href;
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { withWorkLock, publishRecord } from ${JSON.stringify(storeUrl)};
    withWorkLock(${JSON.stringify(root)}, (store) => publishRecord(store, ${JSON.stringify(task.path)}, "complete staged replacement", {
      create: false, verify: () => process.kill(process.pid, "SIGKILL")
    }));`,
    ],
    { encoding: "utf8", timeout: 15000 },
  );
  assert.equal(result.signal, "SIGKILL", result.stderr);
  assert.equal(readFileSync(join(root, task.path), "utf8"), original);
  const lock = inspectLock(root);
  assert.equal(lock.held, true);
  assert.equal(lock.temporaryFiles.length, 1);
  assert.throws(() => edit(root, task, { priority: "high" }), {
    code: "WORK_LOCKED",
  });
  for (const name of lock.temporaryFiles) unlinkSync(join(root, "docs/work", name));
  unlinkSync(join(root, "docs/work/.create-record.lock"));
  assert.equal(edit(root, task, { priority: "high" }).priority, "high");
});

test("a changed lock token prevents publication", () => {
  const root = fixture();
  assert.throws(
    () =>
      withWorkLock(root, (store, assertOwnership) => {
        writeFileSync(store.lockPath, "replaced token\n");
        assertOwnership();
      }),
    { code: "LOCK_CHANGED" },
  );
  assert.equal(
    readFileSync(join(root, "docs/work/.create-record.lock"), "utf8"),
    "replaced token\n",
  );
  assert.deepEqual(readdirSync(join(root, "docs/work/tasks")), []);
});

test("SIGKILL after publication retains the complete new file instead of rolling it back", () => {
  const root = fixture();
  const task = create(root);
  const updated = readFileSync(join(root, task.path), "utf8") + "\nPublished checkpoint.\n";
  const storeUrl = pathToFileURL(join(repository, "tooling/scripts/src/work-store.mjs")).href;
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { withWorkLock, publishRecord } from ${JSON.stringify(storeUrl)};
    withWorkLock(${JSON.stringify(root)}, (store, verify) => {
      publishRecord(store, ${JSON.stringify(task.path)}, ${JSON.stringify(updated)}, { create: false, verify });
      process.kill(process.pid, "SIGKILL");
    });`,
    ],
    { encoding: "utf8", timeout: 15000 },
  );
  assert.equal(result.signal, "SIGKILL", result.stderr);
  assert.equal(readFileSync(join(root, task.path), "utf8"), updated);
  assert.equal(inspectLock(root).held, true);
  unlinkSync(join(root, "docs/work/.create-record.lock"));
  assert.match(get(root, task).body, /Published checkpoint/);
});
