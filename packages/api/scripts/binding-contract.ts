import assert from "node:assert/strict";

import { createDb, type Database } from "@novogent/db";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import {
  developmentHome,
  requireContractModel,
  type DevelopmentHome,
} from "@novogent/scripts/src/dev-hermes.mjs";

import { call, ORPCError } from "@orpc/server";
import { activeBinding, BindingError, type BoundProfile } from "../src/company/bindings";
import { bindPrimary, bindingOf, directoryOf, verifyTargets } from "../src/company/identity";
import type { Context } from "../src/context";
import { appRouter } from "../src/routers/index";

const first = developmentHome();
const second = developmentHome("second");
assert.equal(first.port, 5734);
assert.equal(second.port, first.port);
await requireContractModel(first.port);

const open = (fixture: DevelopmentHome) =>
  HermesHub.fromEnv(
    { HERMES_HOME: fixture.home, HERMES_GATEWAY_LOCK_DIR: fixture.locks },
    { client: { name: "novogent-contract", version: "0.0.1" }, cwd: fixture.outside },
  );

function ada(bots: BoundProfile[]) {
  const match = bots.find((row) => row.profile.name === "ada");
  assert.ok(match);
  return match.botId;
}

async function check(db: Database, ids?: { primary: string; second: string }) {
  const directory = directoryOf(db);
  const a = await open(first);
  const b = await open(second);
  try {
    const bots = await bindPrimary(db, a);
    const main = bots.find((bot) => bot.main);
    assert.ok(main);
    const left = { installationId: main.installationId, bots };
    const context: Context = {
      db,
      session: null,
      bot: { profile: main.botId, person: null },
      trustedOrigins: [],
      hermes: async (target) => {
        if (target !== undefined) {
          await activeBinding(db, target);
          await verifyTargets(a);
          bindingOf(a, target);
        }
        return a;
      },
    };
    const roster = await call(appRouter.bots.list, undefined, { context });
    const firstBot = roster.find((bot) => bot.profileName === "ada");
    assert.ok(firstBot && firstBot.id === ada(bots));
    await call(appRouter.bots.history, { botId: firstBot.id }, { context });
    await assert.rejects(
      call(appRouter.bots.history, { botId: "ada" }, { context }),
      (error: unknown) => error instanceof ORPCError && error.code === "BAD_REQUEST",
    );
    await assert.rejects(
      call(appRouter.bots.history, { botId: "b~" + "0".repeat(32) }, { context }),
      (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
    );
    const right = ids ? await directory.refresh(ids.second, b) : await directory.enroll(b);
    const homes = new Map([
      [left.installationId, a],
      [right.installationId, b],
    ]);
    const one = ada(left.bots);
    const two = ada(right.bots);
    assert.ok(one !== two);
    assert.equal([...left.bots, ...right.bots].filter((row) => row.main).length, 1);
    const chat = (id: string) =>
      directory.run(
        id,
        async (owner) => homes.get(owner) ?? null,
        async (hub, row) => {
          const { storedSessionId } = await hub.bot(row.profile.name).openBotChat();
          assert.ok(storedSessionId);
          return storedSessionId;
        },
      );
    const chats = await Promise.all([chat(one), chat(two)]);
    await assert.rejects(
      directory.run(
        one,
        async () => b,
        async () => assert.fail("Wrong installation reached"),
      ),
      (error: unknown) => error instanceof BindingError && error.reason === "mismatch",
    );
    return { ids: { primary: left.installationId, second: right.installationId }, one, two, chats };
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
}

const store = createTestDatabase();
try {
  const before = await check(store.db);
  store.db.$client.close();
  const reopened = createDb({ DATABASE_URL: store.url });
  try {
    const after = await check(reopened, before.ids);
    assert.ok(before.one === after.one && before.two === after.two);
    assert.ok(before.ids.primary === after.ids.primary && before.ids.second === after.ids.second);
    assert.ok(before.chats.every((id, index) => id === after.chats[index]));
    console.log(
      "bindings: one main, two namesakes, both Bot Chats reopened and wrong home refused",
    );
  } finally {
    reopened.$client.close();
  }
} finally {
  store.close();
}
