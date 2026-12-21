import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import { followSetup, memoryHost, type HostSetupInput } from "./host";

test("memory setup progress and the last failure belong to one workspace", async (t) => {
  const workspace = (serverPort: number) => {
    const store = createTestDatabase();
    t.after(() => store.close());
    return { db: store.db, serverPort };
  };
  const first = workspace(5731);
  const second = workspace(5741);
  const run = (context: HostSetupInput["context"]) =>
    Array.fromAsync(
      followSetup(
        { context, turnOn: async () => assert.fail("No installation to connect") },
        undefined,
      ),
    );
  const events = [
    { type: "step", step: "check" },
    { type: "failed", problem: "notInstalled" },
  ];
  assert.deepEqual(await run(first), events);
  assert.deepEqual((await memoryHost(first)).setup, { state: "failed", problem: "notInstalled" });
  assert.deepEqual((await memoryHost(second)).setup, { state: "idle" });
  assert.deepEqual(await Promise.all([run(first), run(second)]), [events, events]);
  assert.deepEqual((await memoryHost(second)).setup, { state: "failed", problem: "notInstalled" });
});
