import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { boardRoute, workLink } from "@novogent/db/schema/goals";
import { HermesApiError, type HermesHub, type kanban } from "@novogent/hermes";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { CardRefused } from "./board";
import { assignCard, commentCard, companyBoard, companyCard, workerCardId } from "./company-board";
import { enrollmentFixture } from "./enrollment.fixtures";

const create = z.strictObject({
  title: z.string(),
  body: z.string(),
  goal_mode: z.boolean(),
  priority: z.number(),
  idempotency_key: z.string().min(1),
});

async function setup(t: TestContext) {
  const { db, installations, connect, roster, primary, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const destination = await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const source = { db, installations, hermes: installations.resolve };
  const at = Math.ceil(Date.now() / 1000);
  const detail = (task: kanban.BoardCard): kanban.CardDetail => ({
    task: { ...task, created_at: at },
    comments: [],
    events: [{ id: 1, kind: "created", created_at: at }],
    links: { parents: [], children: [] },
    link_tasks: [],
    attachments: [],
  });
  const id = "t-1";
  const original = detail({
    id,
    title: "Check totals",
    body: "Include returns",
    goal_mode: true,
    priority: 3,
    status: "ready",
    assignee: a.profileName,
  });
  const namesake = detail({ id, title: "Other work", status: "done", assignee: b.profileName });
  const remote = [namesake];
  const attempts: string[] = [];
  const writes: string[] = [];
  const lost = new Set(["create", "assign"]);
  const runnable = () =>
    [original, ...remote]
      .filter(({ task }) => task.assignee && (task.status === "ready" || task.status === "running"))
      .map(({ task }) => task.id);
  const snapshots: string[][] = [];

  function install(hub: HermesHub, cards: kanban.CardDetail[]) {
    hub.api.request = async (method, path, input) => {
      if (method !== "GET") writes.push(method + " " + path);
      if (path.endsWith("/board")) {
        const tasks = cards.map(({ task }) => task).filter((task) => task.status !== "archived");
        return input.schema.parse({ columns: [{ name: "all", tasks }] });
      }
      if (path.endsWith("/dispatch")) return input.schema.parse({ spawned: 1 });
      if (method === "POST" && path.endsWith("/tasks")) {
        const body = create.parse(input.body);
        attempts.push(body.idempotency_key);
        let copy = cards.find(({ task }) => task.idempotency_key === body.idempotency_key);
        if (!copy) {
          copy = detail({
            ...body,
            id: "t-" + (cards.length + 1),
            status: "ready",
            assignee: null,
          });
          cards.push(copy);
        }
        snapshots.push(runnable());
        if (lost.delete("create")) throw new Error("Lost create response");
        return input.schema.parse(copy);
      }
      if (path.endsWith("/unfollow")) return input.schema.parse({ ended: 0 });
      const cardId = /\/tasks\/([\w-]+)/.exec(path)?.[1];
      const row = cards.find(({ task }) => task.id === cardId);
      if (!row) throw new HermesApiError("Missing card", 404);
      if (path.endsWith("/comments")) {
        const fields = z.object({ body: z.string(), author: z.string() }).parse(input.body);
        row.comments.push({ ...fields, created_at: at, id: row.comments.length + 1 });
        return input.schema.parse({ ok: true });
      }
      if (method === "PATCH") {
        const patch = z
          .object({ status: z.string().optional(), assignee: z.string().optional() })
          .parse(input.body);
        if (patch.status) row.task.status = patch.status;
        if (patch.assignee !== undefined) row.task.assignee = patch.assignee || null;
        row.events.push({
          id: row.events.length + 1,
          kind: patch.status ?? "assigned",
          payload: patch,
          created_at: at,
        });
        snapshots.push(runnable());
        if (patch.assignee && lost.delete("assign")) throw new Error("Lost assignment response");
      }
      return input.schema.parse(row);
    };
  }
  install(first, [original]);
  install(second, remote);
  const route = async () => {
    const [row] = await db.select().from(boardRoute).where(eq(boardRoute.id, id));
    assert.ok(row);
    return row;
  };
  const list = async () => {
    const board = await companyBoard(source);
    assert.deepEqual(board.offline, []);
    return board.columns.flatMap((column) => column.cards);
  };
  const move = () => assignCard(source, { id, botId: b.id }, null);
  return {
    source,
    original,
    namesake,
    remote,
    id,
    a,
    b,
    primary,
    destination,
    attempts,
    writes,
    snapshots,
    runnable,
    route,
    list,
    move,
  };
}

test("lost create and assignment replies recover the same card with one runnable copy", async (t) => {
  const {
    source,
    original,
    namesake,
    remote,
    id,
    a,
    b,
    primary,
    destination,
    attempts,
    writes,
    snapshots,
    runnable,
    route,
    list,
    move,
  } = await setup(t);
  const other = (await list()).find((card) => card.title === namesake.task.title);
  assert.ok(other && other.id !== id && other.botId === b.id);
  assert.equal(await workerCardId(source, b.id, id), other.id);
  assert.equal(await workerCardId(source, a.id, id), id);
  await assert.rejects(workerCardId(source, b.id, other.id));
  const [link] = await source.db
    .insert(workLink)
    .values({
      cardId: id,
      goalId: "goal",
      projectId: "project",
      title: original.task.title,
      assignee: a.id,
      assignedBy: a.id,
    })
    .returning();
  assert.ok(link);
  await commentCard(source, { id, text: "Before transfer" }, "Owner", "owner");
  assert.deepEqual(runnable(), [id]);

  await Promise.all([
    assert.rejects(move(), { code: "SERVICE_UNAVAILABLE" }),
    assert.rejects(assignCard(source, { id, botId: a.id }, null), CardRefused),
  ]);
  const parked = await route();
  assert.ok(parked.handoff && parked.handoff.stagedId === null);
  assert.equal(parked.installationId, primary.id);
  const copy = remote[1]?.task;
  assert.ok(copy && copy.idempotency_key === parked.handoff.operation);
  assert.deepEqual([original.task.status, original.task.assignee], ["scheduled", null]);
  assert.deepEqual([copy.status, copy.assignee], ["ready", null]);
  assert.deepEqual(runnable(), []);
  const interrupted = await list();
  assert.deepEqual(interrupted.map((card) => card.id).sort(), [id, other.id].sort());

  await assert.rejects(move(), { code: "SERVICE_UNAVAILABLE" });
  assert.equal((await route()).handoff?.stagedId, copy.id);
  const retry = (await list()).find((card) => card.id === id);
  assert.equal(retry?.transferTo, b.id);
  assert.equal(retry?.status, "scheduled");
  assert.equal((await companyCard(source, id)).transferTo, b.id);
  assert.equal(original.task.status, "archived");
  assert.deepEqual(runnable(), [copy.id]);
  assert.deepEqual(await source.db.select().from(workLink), [link]);
  assert.deepEqual(
    (await list()).find((row) => row.id === other.id),
    other,
  );

  const moved = await move();
  assert.deepEqual(
    [moved.id, moved.botId, moved.status, moved.goalMode],
    [id, b.id, "ready", true],
  );
  assert.equal(copy.priority, original.task.priority);
  assert.equal(remote.length, 2);
  assert.deepEqual(attempts, [parked.handoff.operation, parked.handoff.operation]);
  assert.equal(
    writes.filter((write) => write === "PATCH /api/plugins/kanban/tasks/" + copy.id).length,
    1,
  );
  assert.ok(snapshots.every((state) => state.length <= 1));
  assert.deepEqual(runnable(), [copy.id]);
  const saved = await route();
  assert.deepEqual(
    [saved.installationId, saved.cardId, saved.handoff],
    [destination, copy.id, null],
  );
  assert.deepEqual(saved.previous, [{ installationId: primary.id, cardId: id }]);
  assert.deepEqual(await source.db.select().from(workLink), [{ ...link, assignee: b.id }]);
  const view = await commentCard(source, { id, text: "After transfer" }, "Owner", "owner");
  assert.deepEqual(
    view.comments.map((comment) => comment.text),
    ["Before transfer", "After transfer"],
  );
  assert.ok(view.history.some((event) => event.kind === "archived"));
  assert.equal((await companyCard(source, other.id)).title, namesake.task.title);
  const cards = await list();
  assert.deepEqual(cards.map((card) => card.id).sort(), [id, other.id].sort());
  assert.equal(cards.find((card) => card.id === id)?.botId, b.id);
});

test("a running worker or either dependency direction prevents any handoff write", async (t) => {
  const { original, move, route, writes } = await setup(t);
  original.task.status = "running";
  await assert.rejects(move(), CardRefused);
  original.task.status = "ready";
  original.links.parents.push("t-parent");
  await assert.rejects(move(), CardRefused);
  original.links.parents.pop();
  original.links.children.push("t-child");
  await assert.rejects(move(), CardRefused);
  assert.equal((await route()).handoff, null);
  assert.deepEqual(writes, []);
});
