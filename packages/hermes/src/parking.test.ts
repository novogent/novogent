import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesHub } from "./hub";
import { parkProfile, unparkProfile } from "./parking";

async function profile(t: TestContext, name: string) {
  const home = await mkdtemp(join(tmpdir(), "novogent-parking-"));
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  Object.assign(hub.api, {
    request: async (_: string, path: string) => {
      // Hermes refuses to start a profile while no shared gateway runs.
      if (path === "/api/gateway/start") throw new Error("no gateway");
      if (path === "/api/config") return {};
      return { profiles: [{ name, path: home, is_default: name === "default" }] };
    },
  });
  t.after(async () => {
    await hub.close();
    await rm(home, { recursive: true, force: true });
  });
  return { hub, files: () => readdir(home) };
}

test("a parked profile keeps its folder and the mark goes when it returns without a gateway", async (t) => {
  const { hub, files } = await profile(t, "ada");
  await parkProfile(hub, "ada");
  assert.ok((await files()).includes("gateway.parked"));
  await unparkProfile(hub, "ada");
  assert.ok(!(await files()).includes("gateway.parked"));
});

test("a parked profile's attach is refused at once, without a Hermes process", async (t) => {
  const home = await realpath(await mkdtemp(join(tmpdir(), "novogent-parking-")));
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  t.after(async () => {
    await hub.close();
    await rm(home, { recursive: true, force: true });
  });
  await mkdir(join(home, "profiles", "ada"), { recursive: true });
  await writeFile(join(home, "profiles", "ada", "gateway.parked"), "");
  const bot = hub.bot("ada");
  const attach: unknown = Reflect.get(bot, "attach");
  assert.ok(typeof attach === "function");
  await assert.rejects(attach.call(bot, true, false), /stopped profile ada/);
});

test("the main Bot's profile is never parked", async (t) => {
  const { hub, files } = await profile(t, "default");
  await assert.rejects(parkProfile(hub, "default"));
  assert.deepEqual(await files(), []);
});
