import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runStreaming } from "../run.ts";
import { dumpLeavingRoom, KEEP_FREE_BYTES, openArchive, sealArchive } from "./archive.ts";
import { makeRecoveryKey } from "./keys.ts";

async function folders(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "novogent-archive-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const staging = join(root, "staging");
  const workspace = join(root, "workspace");
  mkdirSync(staging);
  mkdirSync(join(workspace, "notes"), { recursive: true });
  writeFileSync(join(staging, "data"), "data");
  const { key, recipient } = await makeRecoveryKey();
  const output = join(root, "backup.age");
  return { root, staging, workspace, key, recipient, output, into: join(root, "opened") };
}

test("links of every kind and a name with leading dots come back as they were", async (t) => {
  const { staging, workspace, key, recipient, output, into } = await folders(t);
  const links = {
    absolute: "/etc/hosts",
    upward: "../../elsewhere",
    "to-notes": "notes",
    "to-link": "to-notes",
  };
  for (const [name, target] of Object.entries(links)) symlinkSync(target, join(workspace, name));
  writeFileSync(join(workspace, "..draft"), "draft");
  await sealArchive({ staging, entries: ["data"], workspace, recipient, output });
  await openArchive(output, key, into);
  for (const [name, target] of Object.entries(links))
    assert.equal(readlinkSync(join(into, "workspace", name)), target);
  assert.equal(readFileSync(join(into, "workspace", "..draft"), "utf8"), "draft");
});

test("a link that would land outside the opened folder is refused", async (t) => {
  const { staging, key, recipient, output, into } = await folders(t);
  for (const path of ["../../outside", "through/outside"]) {
    const list = [
      { path: "through", target: "../.." },
      { path, target: "/etc/hosts" },
    ];
    writeFileSync(join(staging, "workspace-links.json"), JSON.stringify(list));
    mkdirSync(join(staging, "workspace"), { recursive: true });
    const entries = ["data", "workspace-links.json", "workspace"];
    await sealArchive({ staging, entries, workspace: null, recipient, output });
    await assert.rejects(openArchive(output, key, into), /A link in the backup/);
    rmSync(into, { recursive: true });
  }
});

test("a backup stops before it fills the disk it is written to", async (t) => {
  const { staging, key, recipient, output, into } = await folders(t);
  const size = 24 << 20;
  writeFileSync(join(staging, "data"), randomBytes(size));
  const seal = (spare: number) =>
    sealArchive({
      staging,
      entries: ["data"],
      workspace: null,
      recipient,
      output,
      free: () =>
        KEEP_FREE_BYTES + spare - (statSync(output, { throwIfNoEntry: false })?.size ?? 0),
    });
  const noRoom = { name: "BackupError", problem: "archive" };
  await assert.rejects(seal(-1), noRoom);
  assert.equal(existsSync(output), false, "nothing is written on a full disk");
  await assert.rejects(seal(size / 2), noRoom);
  assert.ok(statSync(output).size < size);
  rmSync(output);
  await seal(size * 2);
  await openArchive(output, key, into);
  assert.equal(statSync(join(into, "data")).size, size);
});

test("a dump with room finishes and leaves no timer behind", async (t) => {
  const { root } = await folders(t);
  const file = join(root, "dump");
  const timers = () =>
    process.getActiveResourcesInfo().filter((resource) => resource === "Timeout").length;
  const before = timers();
  let looks = 0;
  const free = () => {
    looks += 1;
    return KEEP_FREE_BYTES;
  };
  const script = "process.stdout.write('dump'); setTimeout(() => {}, 1500)";
  const result = await dumpLeavingRoom(file, free, (signal) =>
    runStreaming(process.execPath, ["-e", script], { output: file }, 30_000, signal),
  );
  assert.equal(result.ok, true);
  assert.equal(readFileSync(file, "utf8"), "dump");
  assert.ok(looks > 0, "the disk is looked at while the dump runs");
  assert.equal(timers(), before);
});

test("a backup that unpacks to more than the computer can hold stops", async (t) => {
  const { staging, key, recipient, output, into } = await folders(t);
  writeFileSync(join(staging, "data"), Buffer.alloc(4 << 20));
  await sealArchive({ staging, entries: ["data"], workspace: null, recipient, output });
  await assert.rejects(openArchive(output, key, into, 1 << 20), /more free space/);
});
