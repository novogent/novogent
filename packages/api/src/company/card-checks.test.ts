import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { testAccess, testPerson } from "../access/access.fixtures";
import { seesCard } from "../access/filters";
import { CardRefused, CheckRefused } from "./board";
import { checkNote, endCard, LinesDiffer, reportCheck } from "./card-checks";
import { companyBoard, companyCard, createCompanyCard, editCard } from "./company-board";
import { joinBody, splitBody } from "./done-when";
import { reviewBoard } from "./review-board.fixtures";

const LINES = ["Every total is there", "The file opens"];

async function checkedCard(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, ada, bora, db } = board;
  await testPerson(db, "mert", { on: [ada, bora] });
  const { id } = await createCompanyCard(
    source,
    {
      botId: ada,
      title: "Weekly totals",
      body: "Add them up",
      goalMode: false,
      doneWhen: LINES,
      checkedBy: bora,
    },
    "mert",
  );
  const run = { kind: "card", id } as const;
  const end = (botId: string, how: "complete" | "review" | "changes", reviewer?: string) =>
    endCard(source, botId, run, { how, ...(reviewer ? { reviewer } : {}) });
  /** One round: the maker hands over, the checker reports `met` for the second line. */
  const round = async (met: boolean) => {
    board.work.start(id);
    assert.deepEqual(await end(ada, "review", "bora"), { allowed: true });
    board.work.handToReview(id, "bora", "Totals are in totals.csv");
    board.work.start(id);
    return reportCheck(source, bora, {
      id,
      lines: [
        { met: true, proof: "totals.csv" },
        { met, proof: met ? "Opened it" : "It is empty" },
      ],
    });
  };
  return { ...board, id, end, round };
}

test("a missed line sends the card back once, and it passes on the second round with both verdicts shown", async (t) => {
  const { source, ada, bora, id, end, round, work } = await checkedCard(t);
  work.start(id);
  const early = await end(ada, "complete");
  assert.ok(!early.allowed && early.message.includes('reviewer "bora"'), "it cannot end unchecked");
  assert.equal((await end(ada, "review", "default")).allowed, false, "only the checker takes it");
  assert.match(await checkNote(source, id), /1\. Every total is there\n2\. The file opens/);

  const first = await round(false);
  assert.deepEqual([first.round, first.passed], [1, false]);
  assert.equal((await end(bora, "complete")).allowed, false, "an open line is not accepted");
  assert.deepEqual(await end(bora, "changes"), { allowed: true });
  work.sendBack(id, "The file is empty");
  assert.match(await checkNote(source, id), /The file opens: It is empty/);

  const second = await round(true);
  assert.deepEqual([second.round, second.passed], [2, true]);
  const listed = (await companyBoard(source)).columns.flatMap((column) => column.cards);
  assert.deepEqual(
    listed.map(({ botId, maker }) => [botId, maker]),
    [[bora, ada]],
  );
  assert.ok(seesCard(testAccess([ada]), listed[0] ?? assert.fail()), "it stays with the maker's");
  assert.deepEqual(await end(bora, "complete"), { allowed: true });
  work.finish(id, "Looks fine");
  const done = await companyCard(source, id);
  assert.equal(done.result, "Totals are in totals.csv", "what came out is the maker's own result");
  assert.deepEqual(done.doneWhen, LINES);
  assert.equal(done.body, "Add them up");
  assert.deepEqual(
    done.check?.verdicts.map(({ round, passed }) => [round, passed]),
    [
      [1, false],
      [2, true],
    ],
  );
});

test("a card that never passes stops after the third check and goes to a person", async (t) => {
  const { id, bora, end, round, work } = await checkedCard(t);
  for (const each of [1, 2]) {
    assert.equal((await round(false)).round, each);
    assert.deepEqual(await end(bora, "changes"), { allowed: true });
    work.sendBack(id, "The file is empty");
  }
  const third = await round(false);
  assert.equal(third.round, 3);
  assert.match(third.next, /kanban_block/);
  assert.equal((await end(bora, "changes")).allowed, false);
});

test("only the checking Bot reports, during its check and for every line", async (t) => {
  const { source, ada, bora, id, work, end } = await checkedCard(t);
  const lines = LINES.map(() => ({ met: true, proof: "Seen" }));
  work.start(id);
  await assert.rejects(reportCheck(source, ada, { id, lines }), CardRefused);
  await end(ada, "review", "bora");
  work.handToReview(id, "bora", "Done");
  work.start(id);
  await assert.rejects(reportCheck(source, ada, { id, lines }), CardRefused);
  await assert.rejects(
    reportCheck(source, bora, { id, lines: lines.slice(1) }),
    LinesDiffer,
    "a line without a verdict is no report",
  );
  assert.equal((await reportCheck(source, bora, { id, lines })).passed, true);
});

test("a Bot checks neither its own work nor a card that says nothing of done, and an ordinary card has no check", async (t) => {
  const { source, ada, bora, work } = await reviewBoard(t);
  const input = { botId: ada, title: "Write", body: "", goalMode: false };
  const refused = (more: object) =>
    assert.rejects(createCompanyCard(source, { ...input, ...more }, null), CheckRefused);
  await refused({ checkedBy: ada, doneWhen: LINES });
  await refused({ checkedBy: bora });

  const { id } = await createCompanyCard(source, input, null);
  work.start(id);
  const run = { kind: "card", id } as const;
  assert.deepEqual(await endCard(source, ada, run, { how: "complete" }), { allowed: true });
  assert.equal(await checkNote(source, id), "");
  await assert.rejects(editCard(source, { id, checkedBy: bora }, null), CheckRefused);
  const changed = await editCard(source, { id, checkedBy: bora, doneWhen: LINES }, null);
  assert.deepEqual([changed.check?.botId, changed.doneWhen], [bora, LINES]);
});

test("what done means stays with the card's words, whoever changes either", () => {
  const kept = joinBody("Add them up", LINES);
  assert.deepEqual(splitBody(kept), { body: "Add them up", doneWhen: LINES });
  assert.deepEqual(splitBody(joinBody("", LINES)), { body: "", doneWhen: LINES });
  const words = "It is done when:\n- I say so\nand not before";
  assert.deepEqual(splitBody(words), { body: words, doneWhen: [] });
});
