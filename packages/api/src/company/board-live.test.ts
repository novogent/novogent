import assert from "node:assert/strict";
import { test } from "node:test";

import { boardDesk } from "./board";
import { enrollmentFixture } from "./enrollment.fixtures";

test(
  "board listeners share a companion refresh even when the primary socket is down",
  // Only a hang ends here: the test waits for events, which a loaded machine delivers late.
  { timeout: 60_000 },
  async (t) => {
    const { db, installations, connect } = await enrollmentFixture(t);
    const source = { db, installations, hermes: installations.resolve };
    const primary = await installations.resolve();
    const opening = Promise.withResolvers<void>();
    let sockets = 0;
    primary.api.socket = async () => {
      sockets++;
      opening.resolve();
      throw new Error("Primary board socket unavailable");
    };
    t.mock.timers.enable({ apis: ["setInterval"] });
    const desk = boardDesk(source);
    assert.equal(boardDesk({ ...source }), desk);
    let first = 0;
    let second = 0;
    let change = Promise.withResolvers<void>();
    const leave = desk.subscribe(() => first++);
    const finish = desk.subscribe(() => {
      second++;
      change.resolve();
    });
    try {
      await opening.promise;
      assert.equal(sockets, 1);
      t.mock.timers.tick(60_000);
      assert.deepEqual([first, second], [0, 0]);

      const id = await installations.attachRemote(connect());
      await change.promise;
      assert.deepEqual([first, second], [1, 1]);
      t.mock.timers.tick(15_000);
      assert.deepEqual([first, second], [2, 2]);
      leave();
      leave();
      desk.changed();
      assert.deepEqual([first, second], [2, 3]);

      change = Promise.withResolvers<void>();
      await installations.disconnect(id);
      await change.promise;
      t.mock.timers.tick(60_000);
      assert.deepEqual([first, second], [2, 4]);

      change = Promise.withResolvers<void>();
      await installations.attachRemote(connect(), id);
      await change.promise;
      t.mock.timers.tick(15_000);
      assert.deepEqual([first, second], [2, 6]);
      finish();
      const reopen = desk.subscribe(() => second++);
      try {
        // The new connection check has not finished. No timer from the old feed can fire.
        t.mock.timers.tick(30_000);
        assert.equal(second, 6);
      } finally {
        reopen();
      }
    } finally {
      leave();
      finish();
    }
  },
);
