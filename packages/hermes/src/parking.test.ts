import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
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

test("the main Bot's profile is never parked", async (t) => {
  const { hub, files } = await profile(t, "default");
  await assert.rejects(parkProfile(hub, "default"));
  assert.deepEqual(await files(), []);
});
