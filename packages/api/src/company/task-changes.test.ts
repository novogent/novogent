import assert from "node:assert/strict";
import { test } from "node:test";

import { changeNote } from "./card-runs";
import { noteSteps } from "./card-steps";
import { addVerdict, setCheck } from "./checks";
import { commentCard, companyCard, createCompanyCard } from "./company-board";
import { reviewBoard } from "./review-board.fixtures";
import { changeTask, RunNotStopped } from "./task-changes";

const ECE = { actor: { kind: "person", id: "ece" }, name: "Ece", asker: null } as const;

async function running(t: Parameters<typeof reviewBoard>[0]) {
  const board = await reviewBoard(t);
  const { id } = await createCompanyCard(
    board.source,
    { botId: board.bora, title: "Hotels in Ankara", body: "Find three", goalMode: false },
    null,
  );
  board.work.start(id);
  return { ...board, id };
}

test("a task changed under its Bot ends the run, goes back up next and keeps both versions", async (t) => {
  const { source, db, detail, work, id } = await running(t);
  const changed = await changeTask(source, { id, title: "Hotels in Izmir" }, ECE);
  assert.deepEqual(
    [changed.status, changed.title, changed.body],
    ["ready", "Hotels in Izmir", "Find three"],
  );
  assert.equal(detail(id).runs?.at(-1)?.outcome, "reclaimed");
  await changeTask(source, { id, title: "Hotels in Bodrum", handling: "plan" }, ECE);
  work.start(id);
  const { changes = [] } = await companyCard(source, id);
  assert.deepEqual(
    changes.map(({ by, before, after }) => [by, before.title, after.title]),
    [
      ["Ece", "Hotels in Ankara", "Hotels in Izmir"],
      ["Ece", "Hotels in Izmir", "Hotels in Bodrum"],
    ],
  );
  assert.match(await changeNote(db, id), /Hotels in Izmir[\s\S]*do not hand over the old result/);
});

test("a check that passed before the task changed does not accept the new one", async (t) => {
  const { source, db, ada, bora, id } = await running(t);
  await setCheck(db, id, ada);
  const verdict = { cardId: id, makerBotId: bora, byKind: "bot", byId: ada, round: 1 } as const;
  await addVerdict(db, { ...verdict, passed: true, lines: [] });
  assert.equal((await companyCard(source, id)).check?.accepted, true);
  await changeTask(source, { id, doneWhen: ["Three hotels in Izmir"] }, ECE);
  assert.equal((await companyCard(source, id)).check?.accepted, false);
});

test("a run that cannot be stopped keeps the new task and starts no second run", async (t) => {
  const { source, detail, unstoppable, id } = await running(t);
  unstoppable.add(id);
  await assert.rejects(changeTask(source, { id, title: "Hotels in Izmir" }, ECE), RunNotStopped);
  const { task, runs, comments } = detail(id);
  assert.deepEqual([task.title, task.status, runs?.length], ["Hotels in Izmir", "running", 1]);
  assert.match(comments.at(-1)?.body ?? "", /follow what it says/);
});

test("a comment reads as read once the run took it or a later one started", async (t) => {
  const { source, work, bora, id } = await running(t);
  const comment = (text: string) => commentCard(source, { id, text }, "Ece", "ece");
  await comment("Not Ankara, Izmir");
  await comment("Near the sea");
  const text = "New note on your kanban task:\n- Ece: Not Ankara, Izmir";
  await noteSteps(source, bora, { actions: [], steps: [], read: [{ card: id, text }] });
  const readOf = async () => (await companyCard(source, id)).comments.map(({ read }) => read);
  assert.deepEqual(await readOf(), [true, undefined]);
  work.block(id, "Which one?");
  work.start(id);
  assert.deepEqual(await readOf(), [true, true]);
});
