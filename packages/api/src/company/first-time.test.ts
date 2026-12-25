import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { testAccess, testPerson } from "../access/access.fixtures";
import { undoSendBack, sendBack } from "./card-returns";
import { addVerdict } from "./checks";
import { createCompanyCard } from "./company-board";
import { firstTime } from "./first-time";
import { reviewBoard } from "./review-board.fixtures";

async function finished(t: TestContext, titles: readonly string[]) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora, work } = board;
  await testPerson(db, "mert", { on: [ada, bora] });
  const ids: string[] = [];
  for (const title of titles) {
    const input = { title, body: "", botId: ada, goalMode: false };
    const { id } = await createCompanyCard(source, input, "mert");
    work.start(id);
    work.finish(id, "Done");
    ids.push(id);
  }
  const check = (cardId: string, round: number, passed: boolean) =>
    addVerdict(db, {
      cardId,
      makerBotId: ada,
      byKind: "bot",
      byId: bora,
      round,
      passed,
      lines: [],
    });
  // The stand-in board's clock starts ten minutes back, which may be the month before.
  const read = (now = Date.now() - 600_000) =>
    firstTime({ ...source, access: testAccess([ada, bora]) }, ada, now);
  return { ...board, ids, check, read };
}

test("one returned card in three gives 2 of 3, and names the one that came back", async (t) => {
  const { ids, check, read, bora, source, ada } = await finished(t, [
    "One",
    "Two",
    "Three",
    "Four",
  ]);
  const [one = "", two = "", three = ""] = ids;
  await check(one, 1, true);
  await check(two, 1, false);
  await check(two, 2, true);
  await check(three, 1, true);
  const found = await read();
  assert.deepEqual([found.accepted, found.measured, found.unchecked], [2, 3, 1]);
  assert.deepEqual(found.returned, [{ id: two, title: "Two", status: "done" }]);
  const other = await firstTime({ ...source, access: testAccess([ada, bora]) }, bora);
  assert.equal(other.measured, 0, "the checker's own count stays empty");
});

test("a return taken back is no judgment, and another month counts anew", async (t) => {
  const { ids, check, read, source } = await finished(t, ["One", "Two"]);
  const [one = "", two = ""] = ids;
  await sendBack(
    source,
    { id: one, reason: "Wrong total" },
    { actor: { kind: "person", id: "mert" }, name: "Mert", asker: "mert" },
  );
  assert.deepEqual([(await read()).accepted, (await read()).measured], [0, 1]);
  await undoSendBack(source, one, "Mert");
  assert.equal((await read()).measured, 0);
  await check(two, 1, true);
  assert.equal((await read()).measured, 1);
  assert.equal((await read(Date.now() + 40 * 24 * 60 * 60 * 1000)).measured, 0);
});
