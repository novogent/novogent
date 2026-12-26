import assert from "node:assert/strict";
import { test } from "node:test";

import { call, ORPCError } from "@orpc/server";

import { testAccess } from "../access/access.fixtures";
import { planBoard } from "../company/plan-board.fixtures";
import { returnPart } from "../company/work-plans";
import { appRouter } from "./index";

const PEOPLE = ["default", "ada", "bora", "can"];

test("a piece of work walks four steps with three Bots, and goes one step back", async (t) => {
  const board = await planBoard(t);
  const { rows, bot, finish } = board;
  const mert = await board.person("mert", PEOPLE);
  const step = (name: string, on: string) => ({
    name,
    botId: bot(on),
    instruction: `Do the ${name}.`,
  });
  const { id } = await call(
    appRouter.workKinds.save,
    {
      title: "Blog post",
      steps: [
        step("Draft", "ada"),
        step("Edit", "bora"),
        step("Client check", "can"),
        step("Publish", "ada"),
      ],
    },
    mert,
  );
  const plan = await call(appRouter.workKinds.start, { kindId: id, title: "Spring offer" }, mert);
  assert.equal(plan.kind, "Blog post");
  assert.deepEqual(
    rows.map(({ status, assignee }) => [status, assignee]),
    [
      ["ready", "ada"],
      ["todo", "bora"],
      ["todo", "can"],
      ["todo", "ada"],
    ],
  );
  assert.match(rows[1]?.body ?? "", /Do the Edit\./);
  finish("t-1", "A draft");
  assert.equal(rows[1]?.status, "ready");

  rows[1]!.status = "running";
  const reader = { ...board.source, access: testAccess(PEOPLE.map(bot)) };
  const by = (on: string) => ({
    actor: { kind: "bot", id: bot(on) } as const,
    name: on,
    asker: mert.context.session?.user.id ?? null,
  });
  const back = { id: plan.parts[1]!.cardId, reason: "The price is missing." };
  await assert.rejects(returnPart(reader, back, by("can")), { name: "ReturnRefused" });
  assert.deepEqual(await returnPart(reader, back, by("bora")), { part: 1 });
  assert.equal(rows[0]?.status, "ready");
  assert.equal(board.comments[0]?.body, "The price is missing.");
});

test("a person who may not give one of the Bots work starts nothing", async (t) => {
  const board = await planBoard(t);
  const mert = await board.person("mert", PEOPLE);
  const olga = await board.person("olga", ["ada"]);
  const steps = ["ada", "bora"].map((on) => ({
    name: on,
    botId: board.bot(on),
    instruction: "Do it.",
  }));
  const { id } = await call(appRouter.workKinds.save, { title: "Blog post", steps }, mert);
  const [seen] = await call(appRouter.workKinds.list, undefined, olga);
  assert.deepEqual([seen?.startable, seen?.steps[1]?.botId], [false, null]);
  await assert.rejects(
    call(appRouter.workKinds.start, { kindId: id, title: "Spring offer" }, olga),
    ORPCError,
  );
  assert.equal(board.rows.length, 0);
  assert.equal(seen?.changeable, false);
  const own = ["Write", "Check"].map((name) => ({
    name,
    botId: board.bot("ada"),
    instruction: "Do mine.",
  }));
  await assert.rejects(call(appRouter.workKinds.remove, { id }, olga), { code: "FORBIDDEN" });
  await assert.rejects(call(appRouter.workKinds.save, { id, title: "Mine", steps: own }, olga), {
    code: "FORBIDDEN",
  });
  assert.equal((await call(appRouter.workKinds.list, undefined, mert))[0]?.title, "Blog post");
  assert.deepEqual(await call(appRouter.workKinds.remove, { id }, mert), []);
});
