import assert from "node:assert/strict";
import { test } from "node:test";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import type { Roster } from "../schemas/roster";
import { companyRoster } from "./company-roster";

test(
  "one live roster follows an attached namesake and clears its work on disconnect",
  // Only a hang ends here: the test waits for events, which a loaded machine delivers late.
  { timeout: 60_000 },
  async (t) => {
    const { db, installations, connect, second, primary } = await enrollmentFixture(t);
    const local = await installations.resolve();
    let running = true;
    for (const hub of [local, second]) {
      Object.assign(hub.bot("default"), {
        personChats: async () => [],
        call: async (method: string) => {
          if (method === "profiles.list")
            return { profiles: [{ name: "default", is_default: true }] };
          assert.equal(method, "session.active_list");
          return {
            sessions:
              hub === second && running
                ? [{ id: "main", title: "Bot Chat", status: "working" }]
                : [],
          };
        },
      });
    }
    const roster = companyRoster({ db, installations, hermes: installations.resolve });
    const first = Promise.withResolvers<Roster>();
    const both = Promise.withResolvers<Roster>();
    const offline = Promise.withResolvers<Roster>();
    const recovered = Promise.withResolvers<Roster>();
    let updates = 0;
    const unsubscribe = roster.subscribe((snapshot) => {
      updates++;
      if (snapshot.bots.length === 1 && snapshot.bots[0]?.reachable) first.resolve(snapshot);
      if (snapshot.bots.length !== 2) return;
      const remote = snapshot.bots.find((row) => !row.bot.isDefault);
      if (remote?.live.running) both.resolve(snapshot);
      if (remote?.bot.machine?.state === "offline") offline.resolve(snapshot);
      if (!running && remote?.reachable && !remote.live.running) recovered.resolve(snapshot);
    });
    try {
      const single = await first.promise;
      assert.equal(single.companyId, primary.id);
      assert.equal(single.bots[0]?.bot.machine, undefined);
      const link = connect();
      const delayed = Promise.withResolvers<() => void>();
      const follow = link.followRoster.bind(link);
      link.followRoster = (bots, since, signal, emit) =>
        follow(bots, since, signal, (rows) => {
          if (rows.some((row) => row.live.running)) delayed.resolve(() => emit(rows));
          emit(rows);
        });
      const id = await installations.attachRemote(link);
      const joined = await both.promise;
      const [main, sibling] = joined.bots;
      assert.ok(main && sibling);
      assert.equal(sibling.bot.machine?.id, id);
      assert.notEqual(sibling.bot.id, main.bot.id);
      assert.equal(main.live.running, false);
      assert.equal(sibling.live.running, true);
      await installations.disconnect(id);
      const lost = await offline.promise;
      assert.equal(lost.bots[0]?.reachable, true);
      assert.equal(lost.bots[1]?.reachable, false);
      assert.equal(lost.bots[1]?.live.running, false);
      running = false;
      await installations.attachRemote(connect(), id);
      const next = await recovered.promise;
      assert.deepEqual(
        next.bots.map((row) => row.bot.id),
        [main.bot.id, sibling.bot.id],
      );
      const late = await delayed.promise;
      const before = updates;
      late();
      assert.equal(updates, before, "the retired link cannot issue a stale snapshot");
    } finally {
      unsubscribe();
    }
  },
);
