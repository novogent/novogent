import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";
import type { Wakefulness } from "@novogent/installer/keep-awake";

import {
  KeepAwakeDesk,
  keepAwakeDesk,
  keepAwakeState,
  readKeepAwake,
  writeKeepAwake,
} from "./keep-awake";

// The server's hold on its computer against a Hermes whose `/api/status` says whether a turn is in
// flight on the gateway (`gateway_busy`, Hermes 1.0.5), with the operating system's tool replaced
// by a record of what the desk asked for.

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function setup() {
  const status = { busy: false };
  const asked: boolean[] = [];
  let held = false;
  const hold: Wakefulness = {
    set(awake) {
      asked.push(awake);
      held = awake;
    },
    holding: () => held,
  };
  const api = {
    request: async (
      _method: string,
      path: string,
      options: { schema: { parse: (v: unknown) => unknown } },
    ) => {
      assert.equal(path, "/api/status");
      return options.schema.parse({
        version: "1.0.5",
        gateway_running: true,
        gateway_busy: status.busy,
      });
    },
  };
  const hermes = () => Promise.resolve({ api } as unknown as HermesHub);
  return { status, asked, hermes, hold };
}

test("while Bots work the computer is held from a turn in flight until none is, and always or off as chosen", async () => {
  const { status, asked, hermes, hold } = setup();
  assert.equal(
    await readKeepAwake(store.db),
    "working",
    "a new installation keeps it awake while Bots work",
  );
  const desk = keepAwakeDesk(store.db, hermes, { hold, applies: true });
  await desk.start();
  assert.equal(desk.holding(), false);

  status.busy = true;
  await desk.refresh();
  assert.equal(desk.holding(), true);
  status.busy = false;
  await desk.refresh();
  assert.equal(desk.holding(), false);

  await writeKeepAwake(store.db, "always", null);
  await desk.refresh();
  assert.equal(desk.holding(), true, "always holds it with no Bot working");
  await writeKeepAwake(store.db, "off", null);
  status.busy = true;
  await desk.refresh();
  assert.equal(desk.holding(), false, "off never holds it, even while a Bot works");

  desk.stop();
  assert.deepEqual(asked.at(-1), false);
});

test("where keeping awake does not apply, the desk holds nothing whatever the choice", async () => {
  const { status, asked, hermes, hold } = setup();
  status.busy = true;
  await writeKeepAwake(store.db, "always", null);
  const desk = keepAwakeDesk(store.db, hermes, { hold, applies: false });
  await desk.start();
  await desk.refresh();
  assert.deepEqual(asked, []);
  assert.equal(desk.holding(), false);
  assert.deepEqual(await keepAwakeState(store.db, hermes), {
    mode: "always",
    applies: false,
    holding: false,
  });
});

test("a slower mode read cannot reinstate a hold the owner has turned off", async () => {
  const { asked, hermes, hold } = setup();
  const saved = Promise.withResolvers<"always">();
  let reads = 0;
  const desk = new KeepAwakeDesk(async () => (++reads === 1 ? saved.promise : "off"), hermes, {
    hold,
    applies: true,
  });
  const starting = desk.start();
  await desk.refresh();
  saved.resolve("always");
  await starting;
  assert.deepEqual(asked, [false]);
  assert.equal(desk.holding(), false);
  desk.stop();
});
