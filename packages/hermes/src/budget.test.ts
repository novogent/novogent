import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import {
  companyPause,
  pauseCompany,
  reconcilePause,
  resumeBot,
  resumeCompany,
  stopBot,
} from "./budget";
import { HermesHub } from "./hub";

async function profile(t: TestContext, name = "ada") {
  const home = await mkdtemp(join(tmpdir(), "novogent-budget-"));
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  Object.assign(hub.api, {
    request: async () => ({ profiles: [{ name, path: home, is_default: name === "default" }] }),
  });
  t.after(async () => {
    await hub.close();
    await rm(home, { recursive: true, force: true });
  });
  return { hub, sentinel: join(home, "ESTOP") };
}

test("a budget stop preserves an existing manual pause even after a resume", async (t) => {
  const { hub, sentinel } = await profile(t);
  const original = JSON.stringify({ reason: "manual maintenance" });
  await writeFile(sentinel, original);
  assert.deepEqual(await stopBot(hub, "ada", "limit"), { sentinel: false });
  assert.equal(await readFile(sentinel, "utf8"), original);
  await resumeBot(hub, "ada");
  assert.equal(await readFile(sentinel, "utf8"), original);
});

test("a manual pause replacing a budget stop is still in force after resume", async (t) => {
  const { hub, sentinel } = await profile(t);
  assert.deepEqual(await stopBot(hub, "ada", "limit"), { sentinel: true });
  assert.deepEqual(await stopBot(hub, "ada", "limit"), { sentinel: true });
  const replacement = JSON.stringify({ reason: "investigating novogent-budget: limit" });
  await writeFile(sentinel, replacement);
  await resumeBot(hub, "ada");
  assert.equal(await readFile(sentinel, "utf8"), replacement);
});

test("a company resume cannot clear an independent root stop", async (t) => {
  const { hub, sentinel } = await profile(t, "default");
  assert.equal(await reconcilePause(hub, "first", true), "paused");
  assert.equal(await resumeCompany(hub, "other"), false);
  assert.equal(await reconcilePause(hub, "first", false), "running");
  await writeFile(sentinel, "manual");
  assert.equal(await reconcilePause(hub, "first", true), "independent");
  assert.equal(await reconcilePause(hub, "first", false), "independent");
  assert.equal(await readFile(sentinel, "utf8"), "manual");
});

test("only the first concurrent pause owns the company sentinel", async (t) => {
  const { hub } = await profile(t, "default");
  const authors = ["person:a", "person:b", "person:c"];
  const results = await Promise.all(authors.map((by) => pauseCompany(hub, by, "first")));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal((await companyPause(hub))?.by, authors[results.indexOf(true)]);
});
