import assert from "node:assert/strict";
import { test } from "node:test";

import { carryOn } from "@novogent/db/schema/carry-on";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testGrant, testPerson } from "../access/access.fixtures";
import { carryOnDesk } from "../carry-on/start";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { openShared } from "../company/shared";
import { appRouter } from "./index";

test("in a shared topic only whoever's message a stopped reply answers ends its wait", async (t) => {
  const store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(async () => {
    await hub.close();
    store.close();
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const author = await testPerson(store.db, "author");
  const beside = await testPerson(store.db, "beside");
  const outside = await testPerson(store.db, "outside", { on: [ada] });
  for (const id of ["author", "beside"]) await testGrant(store.db, id, ada, "share");
  await openShared(
    store.db,
    { kind: "person", id: "author" },
    {
      id: "shared-1",
      kind: "topic",
      createdBy: "author",
      botIds: [ada],
      people: ["author", "beside"],
    },
  );
  await store.db.insert(carryOn).values({
    chat: `${ada}/shared-1`,
    id: "stopped-1",
    botId: ada,
    topic: "shared-1",
    userId: "author",
    state: "offered",
    reason: "limit",
  });
  const contextOf = (session: typeof author) => ({
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  });
  const desk = carryOnDesk(contextOf(author));
  t.after(() => desk.stop());
  await desk.start();
  const end = (session: typeof author) =>
    call(
      appRouter.carryOn.end,
      { botId: ada, topic: "shared-1", id: "stopped-1" },
      { context: contextOf(session) },
    );
  assert.equal(desk.current({ botId: ada, topic: "shared-1" })?.by, "person:author");
  await assert.rejects(end(outside));
  assert.deepEqual(await end(beside), { ended: false });
  assert.deepEqual(await end(author), { ended: true });
  assert.equal(desk.current({ botId: ada, topic: "shared-1" }), null);
});
