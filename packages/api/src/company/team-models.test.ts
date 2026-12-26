import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Actor } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { orgMember } from "@novogent/db/schema/organization";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import type { ModelPick } from "../schemas/models";
import { listAudit, undoChange } from "./audit";
import { ModelForNobody, TeamModels, type ModelHands } from "./team-models";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
  await store.db.insert(orgMember).values([
    { id: `bot:${ADA}`, reportsTo: TEAM },
    { id: `bot:${BORA}`, reportsTo: TEAM },
  ]);
});
afterEach(() => store.close());

const owner: Actor = { kind: "person", id: "u1" };
const TEAM = "person:u1";
const MAIN = `b~${"d".repeat(32)}`;
const ADA = `b~${"a".repeat(32)}`;
const BORA = `b~${"b".repeat(32)}`;
const CEM = `b~${"c".repeat(32)}`;
const model = (name: string): ModelPick => ({ service: "local", model: name });

/** Bora has a model of its own; the others have the workspace's, and Cem is in no team. */
function fakeBots() {
  const models = new Map([
    [MAIN, model("base")],
    [ADA, model("base")],
    [BORA, model("chosen")],
    [CEM, model("base")],
  ]);
  const hands: ModelHands = {
    bots: async () => ({ ids: [...models.keys()], main: MAIN }),
    current: async (botId) => models.get(botId) ?? null,
    give: async (botId, pick, confirmed) => {
      if (pick.model === "absent") return null;
      if (pick.model === "costly" && !confirmed)
        return { outcome: "confirm", warnings: [{ kind: "cost" }] };
      models.set(botId, pick);
      return { outcome: "saved", warnings: [] };
    },
  };
  const names = () => [MAIN, ADA, BORA, CEM].map((id) => models.get(id)?.model);
  const desk = new TeamModels(store.db, hands, (line) => {
    throw new Error(line);
  });
  return { desk, models, names };
}

test("a team's model reaches only its Bots without a choice of their own, and undo takes it back", async () => {
  const { desk, names } = fakeBots();
  assert.equal((await desk.setTeam(owner, TEAM, model("team"), false)).outcome, "saved");
  assert.deepEqual(names(), ["base", "team", "chosen", "base"]);
  assert.deepEqual(await desk.read({ botId: ADA }), {
    own: null,
    team: TEAM,
    pick: model("team"),
  });
  assert.deepEqual((await desk.read({ botId: BORA })).own, model("chosen"));

  const [entry] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(entry?.subject === "teamModel" && entry.model === "team");
  await undoChange(store.db, owner, entry.id);
  await desk.settle();
  assert.deepEqual(names(), ["base", "base", "chosen", "base"]);
});

test("an undo back to what the Bots last settled on still reaches them", async () => {
  const { desk, names } = fakeBots();
  await desk.follow(ADA, false);
  await desk.settle();
  await desk.setTeam(owner, TEAM, model("team"), false);
  assert.deepEqual(names(), ["base", "team", "chosen", "base"]);
  const [entry] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(entry);
  await undoChange(store.db, owner, entry.id);
  await desk.settle();
  assert.deepEqual(names(), ["base", "base", "chosen", "base"]);
});

test("a warning or a model no Bot can use changes nothing", async () => {
  const { desk, names } = fakeBots();
  const asked = await desk.setTeam(owner, TEAM, model("costly"), false);
  assert.deepEqual(asked, { outcome: "confirm", warnings: [{ kind: "cost" }], kept: [] });
  await assert.rejects(desk.setTeam(owner, TEAM, model("absent"), false), ModelForNobody);
  assert.deepEqual(names(), ["base", "base", "chosen", "base"]);
  assert.equal((await listAudit(store.db, { limit: 10 })).entries.length, 0);
});

test("a changed workspace model reaches whoever follows the workspace, not a team with its own", async () => {
  const { desk, models, names } = fakeBots();
  await desk.setTeam(owner, TEAM, model("team"), false);
  const choose = (name: string, byOwner: boolean) =>
    desk.choose(MAIN, model(name), byOwner, async () => {
      models.set(MAIN, model(name));
      return { outcome: "saved", warnings: [] };
    });
  await choose("managers", false);
  await desk.settle();
  assert.deepEqual(names(), ["managers", "team", "chosen", "base"], "only an owner moves others");
  await choose("next", true);
  // The followers take it after the answer; the next call waits for them.
  await desk.settle();
  assert.deepEqual(names(), ["next", "team", "chosen", "next"]);
});

test("a Bot follows its team again, and one that leaves the team takes the workspace's model", async () => {
  const { desk, names } = fakeBots();
  await desk.setTeam(owner, TEAM, model("team"), false);
  await desk.follow(BORA, false);
  assert.deepEqual(names(), ["base", "team", "team", "base"]);
  await desk.settle();
  await store.db
    .update(orgMember)
    .set({ reportsTo: null })
    .where(eq(orgMember.id, `bot:${ADA}`));
  await desk.settle();
  assert.deepEqual(names(), ["base", "base", "team", "base"]);
  await assert.rejects(desk.follow(MAIN, false));
});
