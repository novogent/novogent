import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { HermesHub } from "./hub";
import { ProfileRefused } from "./profiles";
import { begin, completed, finishPlugin } from "./provision";

test("a name a renamed Bot left makes a new Bot, and one still being deleted does not", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "novogent-making-"));
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(async () => {
    await hub.close();
    await rm(home, { recursive: true, force: true });
  });
  const dir = join(home, "profiles", "new-bot");
  const record = join(home, "profiles", ".deleted", "new-bot");
  await mkdir(dir, { recursive: true });
  await mkdir(join(home, "profiles", ".deleted"));
  await writeFile(record, "incomplete\n");
  const key = "1".repeat(64);
  const refuse = async () => assert.fail("a Bot must not be made in a directory still there");
  await assert.rejects(begin(hub, "new-bot", key, refuse), /Unfinished/);
  await rename(dir, join(home, "profiles", "clerk"));
  const made = await begin(hub, "new-bot", key, async () => {
    // Hermes clears the record as it makes the profile.
    await rm(record);
    await mkdir(dir);
  });
  assert.deepEqual(made.done, []);
});

test("the receiving home resumes a matching request only on its original directory", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "novogent-making-"));
  const install = { home, bin: "unused", agentDir: home };
  const first = new HermesHub({ install });
  const resumed = new HermesHub({ install });
  t.after(async () => {
    await Promise.all([first.close(), resumed.close()]);
    await rm(home, { recursive: true, force: true });
  });
  const dir = join(home, "profiles", "clerk");
  await mkdir(join(home, "profiles"));
  const key = "1".repeat(64);
  const created = await begin(first, "clerk", key, () => mkdir(dir));
  const refuse = async () => assert.fail("the existing Bot must not be made again");
  assert.deepEqual(created.done, []);
  let enabled = 0;
  const enable = async () => {
    enabled += 1;
  };
  assert.equal(await finishPlugin(resumed, "clerk", "stale", enable), false);
  assert.equal(await finishPlugin(resumed, "clerk", created.proof, enable), true);
  assert.equal(enabled, 1);
  await assert.rejects(completed(first, "clerk", key, "finish", "saved"), ProfileRefused);
  await completed(first, "clerk", key, "look", "unavailable");
  await assert.rejects(begin(resumed, "clerk", "2".repeat(64), refuse), ProfileRefused);
  assert.deepEqual(await begin(resumed, "clerk", key, refuse), {
    ...created,
    done: ["look"],
    look: "unavailable",
  });
  for (const step of ["model", "company", "finish"] as const)
    await completed(resumed, "clerk", key, step, "saved");
  assert.deepEqual(await readdir(join(home, "novogent")), []);
  await assert.rejects(begin(first, "clerk", key, refuse), ProfileRefused);
  await rename(dir, join(home, "retired"));
  const second = await begin(resumed, "clerk", key, () => mkdir(dir));
  assert.notEqual(created.proof, second.proof);
  assert.equal(await finishPlugin(resumed, "clerk", created.proof, enable), false);
  assert.equal(enabled, 1);
  await rename(dir, join(home, "second"));
  await rename(join(home, "retired"), dir);
  await assert.rejects(begin(first, "clerk", key, refuse), ProfileRefused);
  await assert.rejects(completed(first, "clerk", key, "look", "saved"), ProfileRefused);
  assert.equal(await finishPlugin(resumed, "clerk", second.proof, enable), false);
  assert.equal(await finishPlugin(resumed, "default", second.proof, enable), false);
  assert.equal(enabled, 1);
  await assert.rejects(begin(first, "default", key, refuse), ProfileRefused);
});
