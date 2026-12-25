import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { goal, goalMeasurement } from "@novogent/db/schema/goals";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type kanban } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { z } from "zod";

import { accessFor } from "../access/access";
import type { SaveDatasetInput } from "../schemas/data";
import { listAudit, undoChange } from "./audit";
import { DatasetNotFound, datasetDesk, followData } from "./data";
import { bindTestProfiles } from "./identity.fixtures";
import { companyBots, CompanyHermes } from "./installations";
import { followOverdue } from "./overdue";

const HOUR = 60 * 60_000;

/** A Hermes with a board, a working folder on disk and a clock that the looks go by. */
async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  const home = mkdtempSync(join(tmpdir(), "novogent-data-"));
  t.after(() => {
    close();
    rmSync(home, { recursive: true, force: true });
  });
  for (const id of ["owner", "guest"])
    await db
      .insert(user)
      .values({ id, name: id, email: `${id}@example.test`, superadmin: id === "owner" });
  const hub = new HermesHub({
    install: { home, bin: "unused", agentDir: "unused", version: HERMES_MIN_VERSION },
    cwd: home,
  });
  const cards: kanban.CardDetail[] = [];
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      if (path === "/api/status") return { version: HERMES_MIN_VERSION, gateway_running: true };
      if (path === "/api/config") return {};
      if (method === "POST" && path.endsWith("/tasks")) {
        const fields = z.looseObject({ title: z.string(), body: z.string() }).parse(input.body);
        const id = `t_${cards.length + 1}`;
        const task = { assignee: null, ...fields, id, status: "ready", created_at: 1 };
        const links = { parents: [], children: [] };
        cards.push({ task, comments: [], events: [], links, link_tasks: [], attachments: [] });
        return cards.at(-1);
      }
      if (path.endsWith("/board")) return { columns: [] };
      return cards.find(({ task }) => path.endsWith(`/tasks/${task.id}`)) ?? {};
    };
    return input.schema.parse(answer());
  };
  const installations = new CompanyHermes(db, async () => hub);
  t.after(() => installations.close());
  await bindTestProfiles(db, hub, ["default", "buyer"]);
  const source = { db, installations, hermes: async () => hub };
  const bots = await companyBots(source);
  const idOf = (profile: string) =>
    bots.find((bot) => bot.profileName === profile)?.id ?? assert.fail(profile);
  const logged: string[] = [];
  const look = followData(source, (line) => logged.push(line));
  let now = Date.now();
  const later = async (hours: number) => {
    now += hours * HOUR;
    await look(now);
    assert.deepEqual(logged, []);
  };
  const touch = (path: string) => {
    writeFileSync(join(home, path), "x");
    utimesSync(join(home, path), now / 1000, now / 1000);
  };
  const finish = () => {
    const last = cards.at(-1) ?? assert.fail("no card");
    Object.assign(last.task, { status: "done" });
  };
  const desk = datasetDesk(source);
  const access = await accessFor(source, "owner");
  const who = { access, asker: "owner", viewer: { userId: "owner", owner: true, shared: false } };
  const save = (values: Partial<SaveDatasetInput>) =>
    desk.save({ kind: "person", id: "owner" }, who, {
      title: "Suppliers",
      about: "Every supplier with its prices",
      file: "suppliers.csv",
      app: null,
      source: "The suppliers' price mails",
      keeper: idOf("buyer"),
      validHours: 24,
      wakes: false,
      ...values,
    });
  mkdirSync(join(home, "inbox"));
  return {
    db,
    source,
    home,
    cards,
    desk,
    access,
    idOf,
    later,
    touch,
    finish,
    save,
    now: () => now,
  };
}

test("data out of date goes to its keeper, then to the Bot above, then only shows", async (t) => {
  const { cards, desk, access, idOf, later, touch, finish, save } = await setup(t);
  touch("suppliers.csv");
  const id = await save({});
  await later(23);
  assert.equal(cards.length, 0);
  await later(2);
  await later(1);
  assert.equal(cards.length, 1, "one card while it is worked on");
  assert.match(cards[0]?.task.body ?? "", /suppliers\.csv[\s\S]*data\.checked/);
  finish();
  await later(1);
  assert.match(cards[1]?.task.body ?? "", /Its keeper .* had a card/);
  assert.equal(cards[1]?.task.assignee, "default");
  finish();
  await later(1);
  assert.equal(cards.length, 2);
  touch("suppliers.csv");
  await later(1);
  await later(25);
  assert.equal(cards.length, 3, "a fresh file starts the count again");
  const [view] = await desk.list(access);
  assert.deepEqual(
    [view?.id, view?.keeper, view?.asked, view?.found],
    [id, idOf("buyer"), true, true],
  );
});

test("a new file wakes the keeper, and its own work on it does not", async (t) => {
  const { cards, later, touch, finish, save } = await setup(t);
  await save({ file: "inbox", validHours: null, wakes: true });
  await later(1);
  assert.equal(cards.length, 0);
  touch("inbox/invoice.pdf");
  await later(1);
  assert.match(cards[0]?.task.body ?? "", /new entries or changes/);
  touch("inbox/invoice.done.pdf");
  finish();
  await later(1);
  await later(1);
  assert.equal(cards.length, 1);
});

test("a dataset is undone like any change and kept from people without its keeper", async (t) => {
  const { db, source, desk, access, save } = await setup(t);
  const id = await save({});
  const guest = await accessFor(source, "guest");
  assert.deepEqual(await desk.list(guest), []);
  await assert.rejects(desk.checked(guest, id), DatasetNotFound);
  await assert.rejects(save({ file: null, app: "unknown" }), DatasetNotFound);
  await desk.remove({ kind: "person", id: "owner" }, access, id);
  assert.deepEqual(await desk.list(access), []);
  const [removal] = (await listAudit(db, { limit: 1 })).entries;
  await undoChange(db, { kind: "person", id: "owner" }, removal?.id ?? "");
  assert.equal((await desk.list(access))[0]?.id, id);
});

test("a goal whose number stopped coming goes back to the Bot that brought it", async (t) => {
  const { db, source, cards, idOf, now } = await setup(t);
  await db.insert(goal).values({ id: "goal-1", title: "Orders", target: 10, unit: "orders" });
  await db.insert(goalMeasurement).values({
    id: "m1",
    goalId: "goal-1",
    value: 3,
    unit: "orders",
    sourceFile: "orders.csv",
    actorKind: "bot",
    actorId: idOf("buyer"),
    at: new Date(now() - 9 * 24 * HOUR),
  });
  const logged: string[] = [];
  const look = followOverdue(source, (line) => logged.push(line));
  await look(now());
  await look(now() + HOUR);
  assert.deepEqual(logged, []);
  assert.equal(cards.length, 1);
  assert.match(cards[0]?.task.body ?? "", /orders\.csv[\s\S]*report_metric/);
});
