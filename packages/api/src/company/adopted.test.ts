import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { testPerson } from "../access/access.fixtures";
import { authorityOf } from "../access/authority";
import { adoptCompany } from "./adopted";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { REVIEWS } from "./reports";

/** A company of Ada and the main Bot, with a routine, a review and two cards on its Hermes home. */
async function transferred(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "novogent-adopted-"));
  const store = createTestDatabase();
  t.after(() => {
    store.close();
    rmSync(root, { recursive: true, force: true });
  });
  const cron = join(root, "profiles", "ada", "cron");
  mkdirSync(cron, { recursive: true });
  const jobs = [
    { id: "daily", prompt: "Send the numbers" },
    { id: "review", prompt: REVIEWS[0]?.prompt },
  ];
  writeFileSync(join(cron, "jobs.json"), JSON.stringify({ jobs }));
  const board = new DatabaseSync(join(root, "kanban.db"));
  board.exec(`
    CREATE TABLE tasks (id TEXT, status TEXT);
    INSERT INTO tasks VALUES ('open', 'ready'), ('old', 'done');
  `);
  board.close();
  const hub = new HermesHub({ install: { home: root, agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  await testPerson(store.db, "owner", { owner: true });
  const botId = botIdOf(hub, "ada");
  const personOf = (routineId: string) =>
    authorityOf(store.db, { kind: "routine", botId, routineId });
  return { db: store.db, root, personOf };
}

test("the only person of a transferred company stands behind its routines and open cards", async (t) => {
  const { db, root, personOf } = await transferred(t);
  assert.deepEqual(await adoptCompany(db, root), { people: 1, unclaimed: 0 });
  assert.equal(await personOf("daily"), "owner");
  assert.equal(await personOf("review"), undefined);
  assert.equal(await authorityOf(db, { kind: "card", cardId: "open" }), "owner");
  assert.equal(await authorityOf(db, { kind: "card", cardId: "old" }), undefined);
});

test("with several accounts nobody is guessed to have set the work", async (t) => {
  const { db, root, personOf } = await transferred(t);
  await testPerson(db, "mert");
  assert.deepEqual(await adoptCompany(db, root), { people: 2, unclaimed: 2 });
  assert.equal(await personOf("daily"), undefined);
});
