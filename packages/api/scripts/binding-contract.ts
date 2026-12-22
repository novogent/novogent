import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { grantSoleOwner, readLinks, writeLinkIn } from "@novogent/auth/bot-access";
import { createDb, type Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, profiles } from "@novogent/hermes";
import { developmentPair, type DevelopmentHome } from "@novogent/scripts/src/dev-hermes.mjs";

import { call, ORPCError } from "@orpc/server";
import { BindingError, type BoundProfile } from "../src/company/bindings";
import { directoryOf, verifyTargets } from "../src/company/identity";
import { CompanyHermes } from "../src/company/installations";
import { messageReach, standingPassedOn } from "../src/company/origin";
import { askTeammate } from "../src/company/teammates";
import type { BotCaller, Context, Person } from "../src/context";
import { appRouter } from "../src/routers/index";
import { checkPeer } from "./peer-contract";

const { first, second } = await developmentPair();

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
  const original = [process.env.HERMES_HOME, process.env.HERMES_GATEWAY_LOCK_DIR];
  const company = new CompanyHermes(db, () => open(first));
  try {
    const person = await owner(db);
    const a = await company.resolve();
    const bots = await verifyTargets(a);
    const main = bots.find((bot) => bot.main);
    assert.ok(main);
    const left = { installationId: main.installationId, bots };
    const context: Context = {
      db,
      session: null,
      bot: { profile: main.botId, person },
      trustedOrigins: [],
      hermes: company.resolve,
      installations: company,
    };
    const b = await open(second);
    const installationId = await company.attach(async () => b, ids?.second);
    const right = { installationId, bots: await verifyTargets(b) };
    await grantSoleOwner(db);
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
    const homes = new Map([
      [left.installationId, a],
      [right.installationId, b],
    ]);
    const one = ada(left.bots);
    const two = ada(right.bots);
    assert.ok(one !== two);
    assert.deepEqual(
      roster.filter((row) => row.profileName === "ada").map((row) => row.id),
      [one, two],
    );
    assert.equal(roster.filter((row) => row.isDefault).length, 1);
    await call(appRouter.bots.history, { botId: two }, { context });
    const checkSetting = async (target: string, home: HermesHub, peer: HermesHub) => {
      const before = await profiles.readBusyInput(home, "ada");
      const unchanged = await profiles.readBusyInput(peer, "ada");
      const mode = before === "queue" ? "steer" : "queue";
      const save = (next: typeof before) =>
        call(appRouter.bots.setBusyInput, { botId: target, mode: next }, { context });
      try {
        await save(mode);
        assert.equal(await profiles.readBusyInput(home, "ada"), mode);
        assert.equal(await profiles.readBusyInput(peer, "ada"), unchanged);
      } finally {
        if ((await profiles.readBusyInput(home, "ada")) === mode) await save(before);
        assert.equal(await profiles.readBusyInput(home, "ada"), before);
      }
    };
    if (!ids) {
      await checkSetting(one, a, b);
      await checkSetting(two, b, a);
    }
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
    if (!ids)
      await checkLinks(
        context,
        person,
        [one, two],
        new Map([
          [one, a],
          [two, b],
        ]),
      );
    await company.disconnect(installationId);
    const offline = await call(appRouter.bots.list, undefined, { context });
    assert.equal(offline.find((bot) => bot.id === two)?.machine?.state, "offline");
    assert.equal(offline.find((bot) => bot.isDefault)?.machine?.state, "online");
    await assert.rejects(
      call(appRouter.bots.history, { botId: two }, { context }),
      (error: unknown) => error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE",
    );
    if (!ids) {
      const peer = await open(second);
      await checkPeer(company, context, peer, installationId, two, () =>
        checkSetting(two, peer, a),
      );
    }
    await call(appRouter.bots.history, { botId: one }, { context });
    assert.ok(
      process.env.HERMES_HOME === original[0] &&
        process.env.HERMES_GATEWAY_LOCK_DIR === original[1],
    );
    return { ids: { primary: left.installationId, second: right.installationId }, one, two, chats };
  } finally {
    await company.close();
  }
}

/** The company's one account, an owner: what the check asks for, it asks in their turns. */
async function owner(db: Database): Promise<Person> {
  const now = new Date();
  await db
    .insert(user)
    .values({
      id: "contract-owner",
      name: "Contract owner",
      email: "owner@example.test",
      superadmin: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  const [row] = await db.select().from(user);
  assert.ok(row);
  return row;
}

/**
 * A message between namesakes on two homes: a link carries it one way, once per turn, with the reply
 * to the Bot that asked; without the link, or without a person, the other home hears nothing.
 */
async function checkLinks(
  context: Context,
  person: Person,
  [one, two]: readonly [string, string],
  peers: ReadonlyMap<string, HermesHub>,
) {
  const { db } = context;
  const source = { ...context, session: null };
  const said = `linked ${randomUUID()}`;
  const heard = async (botId: string) => {
    const hub = peers.get(botId);
    assert.ok(hub);
    const { rows } = await hub.bot("ada").history({ limit: 60 });
    return rows.filter((row) => row.role === "user" && row.text?.includes(said)).length;
  };
  const ask = (from: string, to: string, turn: string, caller: Partial<BotCaller> = {}) =>
    askTeammate(
      source,
      from,
      { teammate: to, message: said },
      {
        session: "contract-topic",
        turn,
        reach: () => messageReach(source, { profile: from, person, ...caller }),
        asker: async () => (caller.person === undefined ? person : caller.person)?.id ?? null,
        standing: () => standingPassedOn(source, { profile: from, person, ...caller }),
        line: [],
      },
    );
  const link = (from: string, to: string, allowed: boolean) =>
    db.transaction((tx) =>
      writeLinkIn(tx, { kind: "person", id: person.id }, { from, to }, allowed),
    );
  for (const { from, to } of await readLinks(db)) await link(from, to, false);
  await link(one, two, true);
  await assert.rejects(ask(two, one, "t0"), /may not write/);
  await assert.rejects(ask(one, two, "t0", { person: null }), /may not write/);
  assert.deepEqual([await heard(one), await heard(two)], [0, 0]);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await ask(one, two, "t1");
    assert.ok(typeof answer.reply === "string" && answer.reply.includes(said));
  }
  assert.deepEqual([await heard(one), await heard(two)], [0, 1]);
  await link(one, two, false);
  await assert.rejects(ask(one, two, "t2"), /may not write/);
  assert.equal(await heard(two), 1);
  console.log("links: one way across homes, delivered once, refused in reverse and once removed");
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
      "bindings: namesakes routed, reversible writes isolated, both chats reopened, wrong and offline homes refused",
    );
  } finally {
    reopened.$client.close();
  }
} finally {
  store.close();
}
