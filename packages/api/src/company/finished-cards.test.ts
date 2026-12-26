import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { testAccess } from "../access/access.fixtures";
import { listAudit, NotUndoable } from "./audit";
import { companyBoard, companyCard, createCompanyCard, editCard } from "./company-board";
import { archivedCards, CARDS_ARCHIVED, followFinished, undoArchived } from "./finished-cards";
import { reviewBoard } from "./review-board.fixtures";

const DAY = 24 * 60 * 60;
const ago = (days: number) => Math.floor(Date.now() / 1000) - days * DAY;
const person = { kind: "person" as const, id: "mert" };

async function boardOf(t: TestContext, titles: readonly string[]) {
  const board = await reviewBoard(t);
  const { source, ada, detail, work } = board;
  const ids: string[] = [];
  for (const title of titles)
    ids.push(
      (await createCompanyCard(source, { botId: ada, title, body: "", goalMode: false }, null)).id,
    );
  const finished = (id: string, days: number) => {
    work.finish(id, "Sent the July numbers");
    Object.assign(detail(id).task, {
      completed_at: ago(days),
      latest_summary: "Sent the July numbers",
    });
  };
  const statusOf = async (id: string) => (await companyCard(source, id)).status;
  const look = followFinished(source, () => undefined);
  const entries = async () =>
    (await listAudit(source.db, { limit: 10, subjects: [CARDS_ARCHIVED] })).entries;
  return { ...board, ids, finished, statusOf, look, entries };
}

test("a card finished 15 days ago goes to the archive, is found there and comes back with undo", async (t) => {
  const { source, ada, bora, ids, finished, statusOf, look, entries } = await boardOf(t, [
    "Old report",
    "New report",
    "Open report",
  ]);
  const [old = "", recent = "", open = ""] = ids;
  finished(old, 15);
  finished(recent, 13);
  await look();
  assert.deepEqual(await Promise.all(ids.map(statusOf)), ["archived", "done", "ready"]);
  const [entry] = await entries();
  assert.ok(entry?.subject === CARDS_ARCHIVED && entry.undoable);
  assert.deepEqual([entry.actor.kind, entry.titles], ["system", ["Old report"]]);

  const reader = { ...source, access: testAccess([ada]) };
  const found = async (query: string) =>
    (await archivedCards(reader, query)).cards.map(({ id }) => id);
  assert.deepEqual(
    [await found(""), await found("OLD july"), await found("march")],
    [[old], [old], []],
  );
  const stranger = { ...source, access: testAccess([bora]) };
  assert.equal((await archivedCards(stranger, "")).total, 0);

  assert.deepEqual(await undoArchived(source, person, entry.id, "Mert"), { left: 0 });
  assert.equal(await statusOf(old), "done");
  await assert.rejects(undoArchived(source, person, entry.id, "Mert"), NotUndoable);
  // It ended anew when it came back, so the next look leaves it.
  await look(Date.now() + 2 * 60 * 60_000);
  assert.equal(await statusOf(old), "done");
  assert.equal(await statusOf(open), "ready");
});

test("undo brings the others back when a card was deleted since", async (t) => {
  const { source, ids, finished, remove, statusOf, look, entries } = await boardOf(t, [
    "Deleted report",
    "Kept report",
  ]);
  const [deleted = "", kept = ""] = ids;
  finished(deleted, 16);
  finished(kept, 15);
  await look();
  const [entry] = await entries();
  assert.ok(entry);
  remove(deleted);
  assert.deepEqual(await undoArchived(source, person, entry.id, "Mert"), { left: 0 });
  assert.equal(await statusOf(kept), "done");
});

test("a finished card stays while open work waits for it", async (t) => {
  const { ids, detail, finished, statusOf, look, entries } = await boardOf(t, ["Data", "Report"]);
  const [data = "", report = ""] = ids;
  finished(data, 30);
  detail(data).link_tasks.push({ id: report, title: "Report", status: "todo" });
  await look();
  assert.equal(await statusOf(data), "done");
  assert.deepEqual(await entries(), []);
});

test("a card up next says when it was last touched three weeks on, until somebody keeps it", async (t) => {
  const { source, ids, detail } = await boardOf(t, ["Left alone", "Talked about"]);
  const [left = "", talked = ""] = ids;
  for (const id of ids) {
    detail(id).task.created_at = ago(40);
    for (const event of detail(id).events) event.created_at = ago(22);
    // Hermes writes a hold on every pass, which is nobody's touch.
    detail(id).events.push({
      id: 99,
      kind: "skipped_nonspawnable",
      payload: null,
      created_at: ago(0),
    });
  }
  detail(talked).comments.push({ id: 1, author: "Mert", body: "Soon", created_at: ago(2) });
  const marked = async () =>
    (await companyBoard(source)).columns.flatMap(({ cards }) =>
      cards.filter(({ untouchedSince }) => untouchedSince !== undefined).map(({ id }) => id),
    );
  assert.deepEqual(await marked(), [left]);
  assert.equal((await companyCard(source, left)).untouchedSince, ago(22) * 1000);
  await editCard(source, { id: left, priority: "normal" }, null);
  assert.deepEqual(await marked(), []);
});
