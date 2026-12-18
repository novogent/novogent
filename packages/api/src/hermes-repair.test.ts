import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { HermesHub } from "@novogent/hermes";

import { followRepair, hermesReach } from "./hermes-repair";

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
