import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { testAccess } from "../access/access.fixtures";
import { createCompanyCard, companyCard, moveCard } from "./company-board";
import { changeCards, undoCards } from "./many-cards";
import { reviewBoard } from "./review-board.fixtures";

async function several(t: TestContext, waits = false) {
  const board = await reviewBoard(t);
  const { source, ada, bora } = board;
  const ids: string[] = [];
  for (const title of ["First", "Second", "Third"]) {
    const waitsOn = waits ? ids.slice(-1) : [];
    const input = { botId: ada, title, body: "", goalMode: false, waitsOn };
    ids.push((await createCompanyCard(source, input, null)).id);
  }
  const reader = (...on: string[]) => ({ ...source, access: testAccess(on) });
  const asking = { actor: { kind: "person" as const, id: "mert" }, name: "Mert", asker: null };
  const statuses = () => Promise.all(ids.map(async (id) => (await companyCard(source, id)).status));
  return { ...board, ids, reader, asking, statuses, everyone: reader(ada, bora) };
}

test("one undo takes a change of several cards back, and leaves the one that changed since", async (t) => {
  const { source, ids, everyone, asking, statuses } = await several(t);
  const move = { kind: "move" as const, to: "scheduled" as const };
  const { cards, skipped } = await changeCards(everyone, { ids, change: move }, asking);
  assert.deepEqual([cards.length, skipped], [3, 0]);
  assert.deepEqual(await statuses(), ["scheduled", "scheduled", "scheduled"]);

  const second = ids[1] ?? "";
  await moveCard(source, { id: second, to: "triage" }, "Ece", null);
  const back = { kind: "move" as const, to: "ready" as const };
  const undo = cards.map(({ id, mark }) => ({ id, mark, back }));
  assert.deepEqual(await undoCards(everyone, { cards: undo }, asking), { undone: 2, left: 1 });
  assert.deepEqual(await statuses(), ["ready", "triage", "ready"]);
});

test("a card out of sight or finished is skipped and counted, and the others go to the Bot", async (t) => {
  const { source, ids, ada, bora, work, reader, everyone, asking } = await several(t);
  const [first = "", second = "", third = ""] = ids;
  work.finish(first, "Done");
  const give = { kind: "give" as const, botId: bora };
  const { cards, skipped } = await changeCards(
    everyone,
    { ids: [first, second], change: give },
    asking,
  );
  assert.deepEqual([cards.map(({ id }) => id), skipped], [[second], 1]);
  assert.equal((await companyCard(source, second)).botId, bora);

  const away = { kind: "move" as const, to: "archived" as const };
  const hers = await changeCards(reader(ada), { ids: [second, third], change: away }, asking);
  assert.deepEqual([hers.cards.map(({ id }) => id), hers.skipped], [[third], 1]);
  const again = { kind: "move" as const, to: "ready" as const };
  assert.equal((await changeCards(everyone, { ids: [first], change: again }, asking)).skipped, 1);
});

test("a finished card comes back from the archive finished, with the later ones that were done", async (t) => {
  const { ids, everyone, asking, work, statuses } = await several(t, true);
  const [first = "", second = "", third = ""] = ids;
  for (const id of [first, second]) work.finish(id, "Done");
  const away = { kind: "move" as const, to: "archived" as const };
  const { cards } = await changeCards(everyone, { ids: [first], change: away }, asking);
  const back = { kind: "move" as const, to: "done" as const };
  const undo = { cards: cards.map(({ id, mark }) => ({ id, mark, back })) };

  // A Bot at work on a later card keeps its run: the finished one stays in the archive.
  work.start(third);
  assert.deepEqual(await undoCards(everyone, undo, asking), { undone: 0, left: 1 });
  assert.deepEqual(await statuses(), ["archived", "done", "running"]);
  work.finish(third, "Done");
  assert.deepEqual(await undoCards(everyone, undo, asking), { undone: 1, left: 0 });
  assert.deepEqual(await statuses(), ["done", "done", "done"]);
});
