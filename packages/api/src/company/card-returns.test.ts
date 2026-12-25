import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { testAccess, testPerson } from "../access/access.fixtures";
import { CardRefused } from "./board";
import { restartsOf, sendBack, undoSendBack } from "./card-returns";
import { verdictsOf } from "./checks";
import { companyCard, createCompanyCard } from "./company-board";
import { reviewBoard } from "./review-board.fixtures";

const BY = { actor: { kind: "person", id: "mert" }, name: "Mert", asker: "mert" } as const;

/** Three cards, each waiting for the one before it: the first two done, the last one up next. */
async function chain(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, ada, bora, work } = board;
  await testPerson(board.db, "mert", { on: [ada, bora] });
  const add = async (title: string, botId: string, waitsOn: string[]) => {
    const input = { title, body: "", botId, goalMode: false, waitsOn };
    return (await createCompanyCard(source, input, "mert")).id;
  };
  const numbers = await add("Numbers", ada, []);
  const proposal = await add("Proposal", ada, [numbers]);
  const invoice = await add("Invoice", bora, [proposal]);
  for (const id of [numbers, proposal]) {
    work.start(id);
    work.finish(id, `Result of ${id}`);
  }
  const statusOf = (id: string) => board.detail(id).task.status;
  return { ...board, numbers, proposal, invoice, statusOf };
}

test("sending back the first of three linked cards names the other two before anything moves", async (t) => {
  const { source, ada, bora, numbers, proposal, invoice, statusOf } = await chain(t);
  const asked = await restartsOf({ ...source, access: testAccess([ada, bora]) }, numbers);
  assert.deepEqual(
    asked.cards.map(({ title, status }) => [title, status]),
    [
      ["Proposal", "done"],
      ["Invoice", "ready"],
    ],
  );
  assert.deepEqual([asked.hidden, asked.sends], [0, 0]);
  assert.deepEqual([numbers, proposal, invoice].map(statusOf), ["done", "done", "ready"]);
  const less = await restartsOf({ ...source, access: testAccess([ada]) }, numbers);
  assert.deepEqual([less.cards.map(({ title }) => title), less.hidden], [["Proposal"], 1]);
});

test("the Bot reads what is wrong, and Undo puts the finished cards back with their results", async (t) => {
  const { source, db, ada, numbers, proposal, invoice, statusOf } = await chain(t);
  const back = await sendBack(source, { id: numbers, reason: "A total is wrong" }, BY);
  assert.equal(back.status, "ready");
  assert.deepEqual(
    back.comments.map(({ author, text }) => [author, text]),
    [["Mert", "A total is wrong"]],
  );
  assert.deepEqual([numbers, proposal, invoice].map(statusOf), ["ready", "todo", "todo"]);
  const [kept] = await verdictsOf(db, numbers);
  assert.deepEqual([kept?.makerBotId, kept?.byKind, kept?.round], [ada, "person", 0]);

  const undone = await undoSendBack(source, numbers, "Mert");
  assert.deepEqual([undone.card.status, undone.left], ["done", 0]);
  assert.equal(statusOf(proposal), "done");
  assert.equal((await companyCard(source, proposal)).result, `Result of ${proposal}`);
  await assert.rejects(undoSendBack(source, numbers, "Mert"), CardRefused, "only once");
});

test("later cards that cannot be read hold nothing up, and only finished work is sent back", async (t) => {
  const { source, ada, bora, db, unread, numbers, proposal, invoice, statusOf } = await chain(t);
  unread.add(proposal);
  await assert.rejects(restartsOf({ ...source, access: testAccess([ada, bora]) }, numbers));
  await sendBack(source, { id: numbers, reason: "Again" }, BY);
  assert.equal(statusOf(numbers), "ready");
  assert.equal((await verdictsOf(db, numbers))[0]?.restarted, null);
  const undone = await undoSendBack(source, numbers, "Mert");
  assert.deepEqual(
    [undone.card.status, undone.left],
    ["done", null],
    "nobody knows the later ones",
  );
  await assert.rejects(sendBack(source, { id: invoice, reason: "Again" }, BY), CardRefused);
});
