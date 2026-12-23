import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { followNewBots, joinFailed } from "./bots";
import { bindTestProfiles } from "./identity.fixtures";
import { discoverBots } from "./identity";

const LATER_MS = 60_000;

async function link(root: string, name: string) {
  const main = join(root, "plugins", "novogent");
  await mkdir(main, { recursive: true });
  if (name === "default") return;
  await mkdir(join(root, "profiles", name, "plugins"), { recursive: true });
  await symlink(main, join(root, "profiles", name, "plugins", "novogent"));
}

/** A Hermes home whose Bots' plugin settings are `plugins`, by profile. */
async function setup(t: TestContext, plugins: Record<string, object>) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-bots-")));
  await mkdir(join(root, "profiles"));
  const hub = new HermesHub({
    install: { home: root, agentDir: root, bin: "/usr/bin/true" },
  });
  const { db, close } = createTestDatabase();
  for (const [name, choice] of Object.entries(plugins))
    if ("linked" in choice) await link(root, name);
  t.after(async () => {
    await hub.close();
    close();
    await rm(root, { recursive: true, force: true });
  });
  hub.api.request = async (_method, _path, { schema, profile }) =>
    schema.parse({ plugins: plugins[profile ?? "default"] ?? null });
  await bindTestProfiles(db, hub, Object.keys(plugins));
  const clock = { now: 0 };
  const joined: string[] = [];
  const refused = new Set<string>();
  const newBots = followNewBots({ db, hermes: async () => hub }, hub, {
    log: () => {},
    now: () => clock.now,
    join: async (_source, bot) => {
      if (refused.has(bot.profile.name)) throw new Error("Hermes refused");
      joined.push(bot.profile.name);
      return true;
    },
  });
  return { db, hub, clock, joined, refused, newBots, plugins };
}

test("a Bot made outside Novogent is brought in once; one that has the plugin or had it turned off is left alone", async (t) => {
  const s = await setup(t, {
    default: { enabled: ["novogent"], linked: true },
    ada: { enabled: ["google"] },
    bora: { enabled: [], disabled: ["novogent"] },
    dara: { enabled: ["novogent"], linked: true },
    emre: { enabled: ["novogent"] },
  });
  await s.newBots.look();
  assert.deepEqual(s.joined, [], "nothing before the server took the channel");
  await s.newBots.start();
  assert.deepEqual(s.joined, ["ada", "emre"], "a copy that has the setting alone is brought in");

  s.plugins.cem = {};
  await bindTestProfiles(s.db, s.hub, Object.keys(s.plugins));
  await s.newBots.look();
  assert.deepEqual(s.joined, ["ada", "emre"], "not at every check");
  s.clock.now += LATER_MS;
  await s.newBots.look();
  assert.deepEqual(s.joined, ["ada", "emre", "cem"]);
});

test("a Bot that could not be brought in is told as failed and not tried again and again", async (t) => {
  const s = await setup(t, { default: { enabled: ["novogent"], linked: true }, ada: {}, bora: {} });
  s.refused.add("ada");
  await s.newBots.start();
  assert.deepEqual(s.joined, ["bora"], "one failure does not hold the others back");
  const idOf = async (name: string) =>
    (await discoverBots(s.hub)).find(({ profile }) => profile.name === name)?.botId ?? "";
  assert.equal(joinFailed(s.db, await idOf("ada")), true);
  assert.equal(joinFailed(s.db, await idOf("bora")), false);
  s.refused.clear();
  s.clock.now += LATER_MS;
  await s.newBots.look();
  assert.deepEqual(s.joined, ["bora"]);
});
