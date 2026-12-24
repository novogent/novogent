import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { NoSuchBot } from "./connection";
import { verifyHome } from "./discovery";
import { loadGatewayClient, type GatewayClient } from "./gateway-module";
import { GATEWAY_CLIENT_PATH } from "./install";
import { HermesHub } from "./hub";
import { profilesListSchema } from "./schemas";

async function setup(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), "novogent-discovery-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const identity = "1".repeat(32);
  await writeFile(join(home, "install_id"), identity);
  const dir = (name: string) => join(home, "profiles", name);
  await mkdir(dir("ada"), { recursive: true });
  const list = (name: string, previous: string[] = []) =>
    profilesListSchema.parse({
      install_id: identity,
      profiles: [
        { name: "default", is_default: true, path: home },
        { name, is_default: false, path: dir(name), previous_names: previous },
      ],
    });
  return { home, dir, list };
}

test("a rename keeps directory proof while a namesake receives different proof", async (t) => {
  const { home, dir, list } = await setup(t);
  const before = await verifyHome({ home }, list("ada"));
  await rename(dir("ada"), dir("bora"));
  const moved = await verifyHome({ home }, list("bora", ["ada"]));
  assert.equal(before.profiles[1]?.proof, moved.profiles[1]?.proof);
  assert.deepEqual(moved.profiles[1]?.previousNames, ["ada"]);
  await mkdir(dir("ada"));
  const replacement = await verifyHome({ home }, list("ada"));
  assert.notEqual(before.profiles[1]?.proof, replacement.profiles[1]?.proof);
});

test("the record Hermes keeps of a renamed profile does not read as an unfinished deletion", async (t) => {
  const { home, dir, list } = await setup(t);
  await mkdir(dir(".deleted"));
  await writeFile(join(dir(".deleted"), "ada"), "incomplete\n");
  await rename(dir("ada"), dir("bora"));
  // The shared gateway answers without the history, which Hermes keeps in the profile's own file.
  const only = list("bora");
  await assert.rejects(
    verifyHome({ home }, { ...only, profiles: only.profiles.slice(0, 1) }, ["ada"]),
    /Unfinished/,
    "the moved directory is not listed yet, so its Bot is not given up",
  );
  await writeFile(join(dir("bora"), "profile.yaml"), "previous_names:\n  - ada\n");
  const after = await verifyHome({ home }, only, ["ada"]);
  assert.deepEqual(after.profiles[1]?.previousNames, ["ada"]);
  await rm(dir("bora"), { recursive: true });
  const gone = await verifyHome({ home }, { ...only, profiles: only.profiles.slice(0, 1) }, [
    "ada",
  ]);
  assert.equal(gone.profiles.length, 1, "deleted under its later name");
});

test("while a Bot is renamed the others stay listed, and it answers under its old name", async (t) => {
  const { home, dir, list } = await setup(t);
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(() => hub.close());
  let listed = list("ada");
  t.mock.method(hub.bot("default"), "call", async () => listed);
  const names = async () => (await hub.listBots()).map(({ name }) => name);
  assert.equal(await hub.settled("ada"), false);
  const old = hub.bot("ada");
  let waited: Promise<boolean> | undefined;
  await hub.rename("ada", "bora", async () => {
    assert.ok(old.retired.aborted);
    waited = hub.settled("ada");
    assert.throws(() => hub.bot("ada"), /being renamed/);
    await rename(dir("ada"), dir("bora"));
    listed = list("bora", ["ada"]);
    assert.deepEqual(await names(), ["default", "ada"]);
  });
  assert.equal(await waited, true);
  assert.deepEqual(await names(), ["default", "bora"]);
});

test("a listing waits for a gateway Hermes restarts, and fails at once for one that is gone", async (t) => {
  const { home, list } = await setup(t);
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(() => hub.close());
  let down = 2;
  t.mock.method(hub.bot("default"), "call", async () => {
    if (down-- > 0) throw new Error("gateway websocket closed");
    return list("ada");
  });
  await assert.rejects(hub.discover(), /websocket closed/);
  assert.equal(down, 1);
  hub.restarting();
  assert.equal((await hub.discover()).profiles.length, 2);
});

test("a replacement retires the old handle even if the gateway never listed the gap", async (t) => {
  const { home, dir, list } = await setup(t);
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(() => hub.close());
  const primary = hub.bot("default");
  t.mock.method(primary, "call", async () => list("ada"));
  await hub.discover();
  const old = hub.bot("ada");
  await hub.discover();
  assert.equal(hub.bot("ada"), old);
  await rename(dir("ada"), dir("old"));
  await mkdir(dir("ada"));
  await assert.rejects(old.openBotChat(), NoSuchBot);
  await hub.discover();
  assert.notEqual(hub.bot("ada"), old);
  await assert.rejects(old.openBotChat(), NoSuchBot);
  assert.equal(hub.bot("default"), primary);
});

test("a plugin read cannot return a late result for a replaced profile", async (t) => {
  const { home, dir } = await setup(t);
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(() => hub.close());
  const bot = hub.bot("ada");
  await assert.rejects(
    bot.readProfile(async () => {
      await rename(dir("ada"), dir("old"));
      await mkdir(dir("ada"));
      return true;
    }),
    NoSuchBot,
  );
  await assert.rejects(
    bot.readProfile(async () => assert.fail("ran on the replacement")),
    NoSuchBot,
  );
});

test("a stale gateway row stays retired until Hermes clears the completed deletion", async (t) => {
  const { home, dir, list } = await setup(t);
  const marker = join(dir(".deleted"), "ada");
  await mkdir(dir(".deleted"));
  await writeFile(marker, "incomplete\n");
  await assert.rejects(verifyHome({ home }, list("ada")), /Unfinished/);
  await rm(dir("ada"), { recursive: true });
  await writeFile(marker, "deleted\n");
  const after = await verifyHome({ home }, list("ada"), ["ada"]);
  assert.deepEqual(
    after.profiles.map((row) => row.profile.name),
    ["default"],
  );
  await mkdir(dir("ada"));
  assert.equal((await verifyHome({ home }, list("ada"))).profiles.length, 1);
  await rm(marker);
  assert.equal((await verifyHome({ home }, list("ada"))).profiles.length, 2);
});

test("a partial list cannot retire a profile still on disk, including on restart", async (t) => {
  const { home, list } = await setup(t);
  const roster = list("ada");
  roster.profiles.pop();
  await assert.rejects(verifyHome({ home }, roster, ["ada"]), /Incomplete/);
});

test("discovery refuses another installation, malformed rows and links", async (t) => {
  const { home, dir, list } = await setup(t);
  const roster = list("ada");
  await assert.rejects(
    verifyHome({ home }, { ...roster, install_id: "2".repeat(32) }),
    /another installation/,
  );
  await assert.rejects(
    verifyHome({ home }, { ...roster, profiles: roster.profiles.slice(1) }),
    /Incomplete/,
  );
  assert.throws(() => list("../elsewhere"));
  await symlink(dir("ada"), dir("linked"), "dir");
  await assert.rejects(verifyHome({ home }, list("linked")), /Inconsistent/);
});

test("a manual summary leaves discovery and other Bots free on the shared gateway", async (t) => {
  const { home, list } = await setup(t);
  const path = join(home, GATEWAY_CLIENT_PATH);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    "export class GatewayClient { on() {} start() {} drain() {} kill() {} request() {} }",
  );
  const Client = await loadGatewayClient(home);
  const hub = new HermesHub({ install: { home, bin: "unused", agentDir: home } });
  t.after(() => hub.close());
  const primary = hub.bot("default");
  t.mock.method(primary, "open", async (topic: string | null) => ({ sessionId: topic ?? "main" }));
  const closed = new Set<GatewayClient>();
  t.mock.method(Client.prototype, "kill", function (this: GatewayClient) {
    closed.add(this);
  });
  let started = Promise.withResolvers<GatewayClient>();
  let finish = Promise.withResolvers<void>();
  let count = 0;
  const rosters = new Set<GatewayClient>();
  t.mock.method(
    Client.prototype,
    "request",
    async function (
      this: GatewayClient,
      method: string,
      params: Record<string, unknown>,
      timeout?: number,
    ) {
      assert.ok(!closed.has(this));
      if (method === "profiles.list") {
        rosters.add(this);
        return list("ada");
      }
      if (method === "session.resume") return { revision: 8, execution_generation: 3 };
      if (method === "session.mutate") {
        count++;
        assert.equal(params.operation, "compress");
        assert.equal(params.session_id, "main");
        assert.equal(params.expected_revision, 8);
        assert.equal(params.expected_generation, 3);
        assert.equal(timeout, 660_000);
        started.resolve(this);
        return finish.promise;
      }
      assert.equal(method, "session.list");
      return { sessions: [] };
    },
  );
  await hub.listBots();
  const first = primary.compress();
  const worker = await started.promise;
  const duplicate = primary.compress();
  assert.deepEqual(
    (await hub.listBots()).map((row) => row.name),
    ["default", "ada"],
  );
  assert.equal(rosters.size, 1);
  assert.ok(!rosters.has(worker));
  assert.deepEqual(await hub.bot("ada").listTopics(), []);
  assert.equal(closed.size, 0);
  finish.resolve();
  await Promise.all([first, duplicate]);
  assert.equal(count, 1);
  assert.deepEqual([...closed], [worker]);

  started = Promise.withResolvers<GatewayClient>();
  finish = Promise.withResolvers<void>();
  const failed = primary.compress();
  const retry = await started.promise;
  finish.reject(new Error("summary refused"));
  await assert.rejects(failed, /summary refused/);
  assert.ok(closed.has(retry));
  await hub.listBots();

  started = Promise.withResolvers<GatewayClient>();
  finish = Promise.withResolvers<void>();
  const late = primary.compress();
  const last = await started.promise;
  hub.retire("default");
  assert.ok(closed.has(last));
  finish.resolve();
  await assert.rejects(late, NoSuchBot);
});
