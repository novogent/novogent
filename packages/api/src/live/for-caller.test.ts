import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import { accessChanged } from "@novogent/auth/bot-access";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { testGrant, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { openShared } from "../company/shared";
import type { LiveEvent } from "../schemas/live";
import { forCaller } from "./for-caller";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

test("a live stream carries only its person's groups, and follows a right given and taken", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await testGrant(store.db, "mert", ada, "share");

  const heard: LiveEvent[] = [];
  const stream = forCaller({ db: store.db }, "mert", (event) => heard.push(event));
  const seat = (botId: string) => ({ botId, handle: botId.slice(2, 8), name: botId });
  stream.receive({ type: "requests", requests: null });
  stream.receive({
    type: "groups",
    groups: {
      status: "ready",
      groups: [
        {
          id: "g-1",
          name: "Launch",
          createdAt: 0,
          members: [seat(ada), seat(bora)],
          at: 0,
          seq: 1,
          working: false,
          waiting: false,
          recent: [],
        },
      ],
    },
  });
  const names = async () => {
    await wait(50);
    assert.ok(heard.every(({ type }) => type === "groups"));
    const last = heard.at(-1);
    return last?.type === "groups" ? last.groups.groups.map(({ name }) => name) : null;
  };
  assert.deepEqual(await names(), []);
  await testGrant(store.db, "mert", bora, "share");
  accessChanged(store.db);
  assert.deepEqual(await names(), [], "the rights alone bring nobody into a group");
  await testGrant(store.db, "owner", ada, "share");
  await testGrant(store.db, "owner", bora, "share");
  await openShared(
    store.db,
    { kind: "person", id: "owner" },
    { id: "g-1", kind: "group", createdBy: "owner", botIds: [ada, bora], people: ["mert"] },
  );
  assert.deepEqual(await names(), ["Launch"]);
  await testGrant(store.db, "mert", ada);
  accessChanged(store.db);
  assert.deepEqual(await names(), []);
  stream.stop();
});
