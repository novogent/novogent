import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { call } from "@orpc/server";

import { testAccess, testPerson } from "../access/access.fixtures";
import { seesCard } from "../access/filters";
import { boardRouter } from "../routers/board";
import { CardRefused, CheckRefused } from "./board";
import { checkNote, endCard, LinesDiffer, reportCheck } from "./card-checks";
import { checkOf } from "./checks";
import {
  assignCard,
  companyBoard,
  companyCard,
  createCompanyCard,
  editCard,
  moveCard,
} from "./company-board";
import { joinBody, splitBody } from "./done-when";
import { reviewBoard } from "./review-board.fixtures";

const LINES = ["Every total is there", "The file opens"];

async function checkedCard(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, ada, bora, db } = board;
  const mert = await testPerson(db, "mert", { on: [ada, bora] });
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
  return { ...board, mert, id, end, round };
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

test("a released card goes to the maker after a failed check, and back to a check that had not finished", async (t) => {
  const { source, ada, bora, id, end, round, work, detail } = await checkedCard(t);
  const release = () => moveCard(source, { id, to: "ready" }, "Mert", "mert");
  await round(false);
  await end(bora, "changes");
  work.sendBack(id, "The file is empty");
  work.start(id);
  await end(ada, "review", "bora");
  work.handToReview(id, "bora", "Again");
  work.start(id);
  work.block(id, "I cannot open the file");
  assert.deepEqual([(await release()).botId, detail(id).task.status], [bora, "review"]);

  work.start(id);
  await reportCheck(source, bora, {
    id,
    lines: LINES.map(() => ({ met: false, proof: "Missing" })),
  });
  work.block(id, "Two points are open");
  assert.deepEqual([(await release()).botId, detail(id).task.status], [ada, "ready"]);
});

test("the Bot at work on a checked card cannot finish it on the board instead", async (t) => {
  const { source, ada, mert, id, work, detail } = await checkedCard(t);
  const bot = { profile: ada, person: mert.user };
  const context = { ...source, session: null, bot, trustedOrigins: [] };
  work.start(id);
  await assert.rejects(call(boardRouter.move, { id, to: "done" }, { context }), {
    code: "CARD_REFUSED",
  });
  assert.equal(detail(id).task.status, "running");
});

test("the Bot at work on a card changes neither its check nor its lines, nor through a Bot it asked", async (t) => {
  const { source, ada, bora, mert, id, end, work, db } = await checkedCard(t);
  const context = (profile: string, line?: string[]) => ({
    ...source,
    session: null,
    bot: { profile, person: null, work: { userId: "mert" }, ...(line ? { line } : {}) },
    trustedOrigins: [],
  });
  const less = { id, doneWhen: LINES.slice(1) };
  const none = { id, checkedBy: null };
  const own = { code: "CHECK_OWN" };
  for (const by of [context(ada), context(bora, [ada])]) {
    await assert.rejects(call(boardRouter.edit, none, { context: by }), own);
    await assert.rejects(call(boardRouter.changeTask, less, { context: by }), own);
    const body = joinBody("Add them up", less.doneWhen);
    await assert.rejects(call(boardRouter.edit, { id, body }, { context: by }), own);
  }
  // Laid down, the card is still the work it had.
  await call(boardRouter.assign, { id, botId: null }, { context: context(ada) });
  await assert.rejects(call(boardRouter.edit, none, { context: context(ada) }), own);
  await call(boardRouter.assign, { id, botId: ada }, { context: context(ada) });
  work.start(id);
  await end(ada, "review", "bora");
  work.handToReview(id, "bora", "Totals are in totals.csv");
  await assert.rejects(call(boardRouter.edit, none, { context: context(ada) }), own);
  await assert.rejects(call(boardRouter.edit, less, { context: context(bora) }), own);
  const kept = await companyCard(source, id);
  assert.deepEqual([kept.check?.botId, kept.doneWhen], [bora, LINES]);

  const person = { ...source, session: mert, trustedOrigins: [] };
  assert.equal((await call(boardRouter.edit, none, { context: person })).check, null);
  assert.equal(await checkOf(db, id), null);
});

test("a Bot that gives its card away stays bound by the check, and cannot undo a return past it", async (t) => {
  const { source, ada, bora, mert, id, end, round, work } = await checkedCard(t);
  const context = {
    ...source,
    session: null,
    bot: { profile: ada, person: null, work: { userId: "mert" } },
    trustedOrigins: [],
  };
  const person = { context: { ...source, session: mert, trustedOrigins: [] } };
  await round(true);
  assert.deepEqual(await end(bora, "complete"), { allowed: true });
  work.finish(id, "Looks fine");
  await call(boardRouter.sendBack, { id, reason: "A total is wrong" }, person);
  const refused = { code: "CARD_REFUSED" };
  await assert.rejects(call(boardRouter.undoSendBack, { id }, { context }), refused);

  await call(boardRouter.edit, { id, checkedBy: null }, person);
  await call(boardRouter.assign, { id, botId: bora }, { context });
  assert.equal((await companyCard(source, id)).botId, bora);
  const less = { id, doneWhen: LINES.slice(1) };
  await assert.rejects(call(boardRouter.edit, less, { context }), { code: "CHECK_OWN" });
  assert.deepEqual((await companyCard(source, id)).doneWhen, LINES);
});

test("a Bot changes the check of a card it does not work on, and rewords its own", async (t) => {
  const { source, ada, bora, id } = await checkedCard(t);
  const as = (profile: string) => ({
    context: {
      ...source,
      session: null,
      bot: { profile, person: null, work: { userId: "mert" } },
      trustedOrigins: [],
    },
  });
  const reworded = await call(boardRouter.edit, { id, body: "Add up the week" }, as(ada));
  assert.deepEqual([reworded.body, reworded.doneWhen], ["Add up the week", LINES]);
  const lines = ["Every total is there"];
  const changed = await call(boardRouter.edit, { id, doneWhen: lines, checkedBy: null }, as(bora));
  assert.deepEqual([changed.check, changed.doneWhen], [null, lines]);
});

test("the Bot that takes the work over cannot check it, though it checked an earlier attempt", async (t) => {
  const { source, bora, id, end, round, work } = await checkedCard(t);
  assert.equal((await end(bora, "review", "Not A Profile")).allowed, false);
  await round(false);
  await end(bora, "changes");
  work.sendBack(id, "The file is empty");
  const taken = await assignCard(source, { id, botId: bora }, "mert");
  assert.deepEqual([taken.botId, taken.maker, taken.check?.able], [bora, undefined, false]);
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
  assert.deepEqual(splitBody(kept), {
    body: "Add them up",
    doneWhen: LINES,
    handling: "handle",
  });
  assert.deepEqual(splitBody(joinBody("", LINES)), {
    body: "",
    doneWhen: LINES,
    handling: "handle",
  });
  const words = "It is done when:\n- I say so\nand not before";
  assert.deepEqual(splitBody(words), { body: words, doneWhen: [], handling: "handle" });
});
