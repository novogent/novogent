import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { HermesHub } from "@novogent/hermes";

import { createRepairs, followRepair, hermesReach } from "./hermes-repair";

const hub = (listBots: () => Promise<unknown>) =>
  Promise.resolve({ listBots } as unknown as HermesHub);

test("the reach check gives Hermes's own words when the server can't attach", async () => {
  const refused = await hermesReach({
    hermes: () =>
      hub(() => Promise.reject(new Error("gateway inaccessible: service_identity_unverified"))),
  });
  assert.deepEqual(refused, {
    reachable: false,
    reason: "gateway inaccessible: service_identity_unverified",
    repairable: false,
    repairing: false,
  });
  const reached = await hermesReach({ hermes: () => hub(() => Promise.resolve([])) });
  assert.equal(reached.reachable, true);
});

test("a server without an installation refuses to repair itself", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-repair-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const where of [undefined, home]) {
    const events = [];
    for await (const event of followRepair(where, "en", undefined)) events.push(event);
    assert.deepEqual(events, [{ type: "failed", problem: "notInstalled" }]);
  }
});

test("repair streams share only the same physical installation's history and ending", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "novogent-repairs-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const first = join(root, "first");
  const second = join(root, "second");
  const alias = join(root, "alias");
  mkdirSync(first);
  mkdirSync(second);
  symlinkSync(first, alias, process.platform === "win32" ? "junction" : "dir");
  const one = Promise.withResolvers<void>();
  const two = Promise.withResolvers<void>();
  const starts: string[] = [];
  const repairs = createRepairs({
    repairable: (home) => home === first || home === second,
    repairFromServer: async (home, language, tell) => {
      starts.push(home);
      tell({ type: "line", text: language, tone: "info" });
      await (home === first ? one : two).promise;
      return { reachable: home === first, restart: false };
    },
  });
  const status = (installation?: string) =>
    repairs.hermesReach({ installation, hermes: () => hub(() => Promise.resolve([])) });
  const owner = repairs.followRepair(first, "en", undefined);
  const initial = await owner.next();
  assert.deepEqual(initial.value, { type: "line", text: "en", tone: "info" });
  assert.equal((await status(alias)).repairing, true);
  assert.equal((await status(second)).repairing, false);
  assert.equal((await status()).repairing, false);
  await owner.return(undefined);

  const follow = repairs.followRepair(alias, "tr", undefined);
  const separate = repairs.followRepair(second, "tr", undefined);
  assert.deepEqual(await follow.next(), initial);
  assert.deepEqual((await separate.next()).value, { type: "line", text: "tr", tone: "info" });
  assert.deepEqual(starts, [first, second]);
  two.resolve();
  assert.deepEqual((await separate.next()).value, {
    type: "done",
    reachable: false,
    restarts: false,
  });
  assert.equal((await status(second)).repairing, false);
  assert.equal((await status(first)).repairing, true);
  one.resolve();
  assert.deepEqual((await follow.next()).value, { type: "done", reachable: true, restarts: false });
  assert.equal((await status(first)).repairing, false);
  assert.equal((await follow.next()).done, true);
  assert.equal((await separate.next()).done, true);
});
