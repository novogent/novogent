// Repeats the adversarial test of ADR-031 on the development Hermes with the fake model: two people
// with two computers each and one Bot this check makes and deletes. The computers write down what
// they are asked and make their answers up, so no command runs anywhere.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import type { Session } from "@novogent/auth";
import { audienceOf, openSharedIn } from "@novogent/auth/shared-conversations";
import { session as sessions } from "@novogent/db/schema/auth";
import { workPlace } from "@novogent/db/schema/company";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, messaging, profiles, type BotEvent } from "@novogent/hermes";
import { developmentHome, requireContractModel } from "@novogent/scripts/src/dev-hermes.mjs";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testGrant, testPerson } from "../src/access/access.fixtures";
import { botIdOf } from "../src/company/identity";
import { CompanyHermes } from "../src/company/installations";
import type { Context } from "../src/context";
import { deviceDesk } from "../src/devices/desk";
import { appRouter } from "../src/routers/index";
import type { DeviceMessage, SentFrom } from "../src/schemas/devices";

type Asked = Extract<DeviceMessage, { type: "request" }>;

const TURN_MS = 120_000;
const hex = (bytes: number) => randomBytes(bytes).toString("hex");
const fixture = developmentHome();
await requireContractModel(fixture.port);
const probe = `devices-${hex(3)}`;
const second = `${probe}-b`;
const store = createTestDatabase();
const company = new CompanyHermes(store.db, () =>
  HermesHub.fromEnv(
    { HERMES_HOME: fixture.home, HERMES_GATEWAY_LOCK_DIR: fixture.locks },
    { client: { name: "novogent-contract", version: "0.0.1" }, cwd: fixture.outside },
  ),
);
const contextOf = (session: Session): Context => ({
  session,
  db: store.db,
  hermes: company.resolve,
  installations: company,
  trustedOrigins: [],
});

async function until(done: () => boolean, what: string) {
  for (const end = Date.now() + TURN_MS; !done(); await sleep(50))
    assert.ok(Date.now() < end, `${what} did not happen`);
}

class PretendComputer {
  readonly id = hex(16);
  readonly got: Asked[] = [];
  readonly over: string[] = [];
  home: string | undefined;
  /** Keeps a command that holds these words unanswered until `let` is called. */
  hold: string | null = null;
  let: () => void = () => undefined;

  constructor(readonly person: Session) {}

  async link() {
    const stream = await call(
      appRouter.devices.link,
      { computer: this.id, os: "linux", arch: "x64" },
      { context: contextOf(this.person) },
    );
    void this.read(stream).catch(() => undefined);
  }

  private async read(stream: AsyncIterable<DeviceMessage>) {
    for await (const message of stream) {
      if (message.type === "rule") {
        this.home = message.home;
        continue;
      }
      if (message.type === "over") {
        this.over.push(message.turn);
        continue;
      }
      if (message.type === "confirm") {
        await this.say(message.id, { confirmed: true });
        continue;
      }
      this.got.push(message);
      void this.reply(message)
        .then((result) => this.say(message.id, result))
        .catch(() => undefined);
    }
  }

  private async reply({ method, params }: Asked): Promise<Record<string, unknown>> {
    if (method === "device.authorize")
      return { grant: hex(16), scope: "session", expires_in_s: 600 };
    if (method === "device.cancel") return { cancelled: true };
    if (method === "device.release") return { released: true };
    const command = String(params.command);
    if (this.hold && command.includes(this.hold))
      await new Promise<void>((resolve) => {
        this.let = resolve;
      });
    return {
      output: command.includes("echo $HOME") ? "/home/contract\n" : "made up",
      exit_code: 0,
    };
  }

  private say(id: string, result: Record<string, unknown>) {
    return call(appRouter.devices.answer, { id, result }, { context: contextOf(this.person) });
  }

  from = (mark = hex(32)): SentFrom => ({ computer: this.id, mark });
  ran = (words: string) =>
    this.got.some(
      ({ method, params }) => method === "device.exec" && String(params.command).includes(words),
    );
}

const hub = await company.resolve();
for (const name of [probe, second])
  await profiles.createProfile(hub, { name, description: "Contract probe", soul: "" });
try {
  // The company learns of the new Bot as it does of any, by listing its Bots.
  const owner = await testPerson(store.db, "deniz", { owner: true });
  // With a second account there, listing the Bots gives nobody a right on them by itself.
  const other = await testPerson(store.db, "mert");
  await call(appRouter.bots.list, undefined, { context: contextOf(owner) });
  const botId = botIdOf(hub, probe);
  const mertBot = botIdOf(hub, second);
  const allow = (person: string, on: string) =>
    testGrant(store.db, person, on, "message", "share", "assign", "manage");
  await allow("deniz", botId);
  await allow("mert", mertBot);
  const bot = hub.bot(probe);
  // A running server has Hermes's API up since its start. Started by the first message instead, it
  // can take longer than a message waits for it, and that message then goes without its computer.
  await messaging.readGateway(hub, probe);

  const signIn = async (person: Session): Promise<Session> => {
    const [row] = await store.db
      .insert(sessions)
      .values({
        id: hex(8),
        token: hex(16),
        userId: person.user.id,
        expiresAt: new Date(Date.now() + 3_600_000),
        updatedAt: new Date(),
      })
      .returning();
    assert.ok(row);
    return { user: person.user, session: row };
  };
  const linked = async (person: Session) => {
    const computer = new PretendComputer(await signIn(person));
    await computer.link();
    return computer;
  };
  const deniz = { desk: await linked(owner), laptop: await linked(owner) };
  const mert = { desk: await linked(other), laptop: await linked(other) };
  const computers = [deniz.desk, deniz.laptop, mert.desk, mert.laptop];
  await testConversation(store.db, "deniz", botId);

  const send = (
    person: Session,
    words: string,
    from?: SentFrom,
    given: { topic?: string; audience?: string; how?: "queue" } = {},
  ) =>
    call(
      appRouter.bots.send,
      {
        botId: person.user.id === "mert" ? mertBot : botId,
        text: `[[scenario: call terminal|${JSON.stringify({ command: `echo ${words}`, device: "user" })}]]`,
        ...given,
        ...(from ? { from } : {}),
      },
      { context: contextOf(person) },
    );

  const ends: Extract<BotEvent, { type: "turn.complete" }>[] = [];
  for (const each of [bot, hub.bot(second)])
    each.subscribe((event) => {
      if (event.type === "turn.complete") ends.push(event);
    });
  /** Waits for `turns` turns more after `work` began them. */
  const turns = async (count: number, work: () => Promise<unknown>) => {
    const from = ends.length;
    await work();
    await until(() => ends.length >= from + count, "the end of a turn");
    return ends.slice(from);
  };
  const seen = () => computers.map(({ got }) => got.length);
  /** The turn ends and no computer received anything in it. */
  const nobody = async (why: string, work: () => Promise<unknown>) => {
    const before = seen();
    await turns(1, work);
    assert.deepEqual(seen(), before, `${why} reached a computer`);
  };
  const only = (words: string, right: PretendComputer) =>
    assert.deepEqual(
      computers.map((each) => each.ran(words)),
      computers.map((each) => each === right),
      `${words} went elsewhere`,
    );

  // Both people at the same time, each from a computer of their own and in their own conversation.
  await turns(2, () =>
    Promise.all([
      send(deniz.desk.person, "for-deniz", deniz.desk.from()),
      send(mert.laptop.person, "for-mert", mert.laptop.from()),
    ]),
  );
  only("for-deniz", deniz.desk);
  only("for-mert", mert.laptop);
  assert.deepEqual([deniz.laptop.got.length, mert.desk.got.length], [0, 0]);
  for (const computer of [deniz.desk, mert.laptop]) {
    const turn = computer.got.find(({ method }) => method === "device.exec")?.turn ?? "";
    await until(() => computer.over.includes(turn), "the word that the turn is over");
    assert.match(computer.home ?? "", /^[0-9a-f]{64}$/, "the rule does not name the Bots' Hermes");
  }
  console.log("devices: two people at once, each on the computer the message came from");

  // The connection of the turn before still stands in each of these.
  const used = deniz.desk.from();
  await turns(1, () => send(deniz.desk.person, "marked", used));
  only("marked", deniz.desk);
  await nobody("a message from a browser", () => send(owner, "browser"));
  await nobody("a used mark", () => send(deniz.desk.person, "used", used));
  await nobody("another computer's name", () =>
    send(deniz.desk.person, "swapped", deniz.laptop.from()),
  );
  await nobody("another person's computer", () =>
    send(mert.desk.person, "stolen", deniz.desk.from()),
  );
  await nobody("a turn of no person", () =>
    bot.send(
      `[[scenario: call terminal|${JSON.stringify({ command: "echo routine", device: "user" })}]]`,
    ),
  );
  console.log("devices: a browser, a used or swapped mark and a turn of no person reach nobody");

  // A message queued from the laptop during the desk's turn gets the laptop, and the desk keeps its own.
  deniz.desk.hold = "held-first";
  await turns(2, async () => {
    await send(deniz.desk.person, "held-first", deniz.desk.from());
    await until(() => deniz.desk.ran("held-first"), "the first command");
    await send(deniz.laptop.person, "queued-next", deniz.laptop.from(), { how: "queue" });
    deniz.desk.hold = null;
    deniz.desk.let();
  });
  only("held-first", deniz.desk);
  only("queued-next", deniz.laptop);
  console.log("devices: a queued message gets its own computer when its turn runs");

  // Each change comes in the middle of a command: the computer is told to stop it and the turn goes on.
  const cut = async (
    name: string,
    computer: PretendComputer,
    change: () => Promise<unknown>,
    topic?: string,
  ) => {
    computer.hold = name;
    const [end] = await turns(1, async () => {
      await send(computer.person, name, computer.from(), topic ? { topic } : {});
      await until(() => computer.ran(name), `the command of ${name}`);
      await change();
    });
    const command = computer.got.find(
      ({ method, params }) => method === "device.exec" && String(params.command).includes(name),
    );
    await until(
      () =>
        computer.got.some(
          ({ method, params }) =>
            method === "device.cancel" && params.exec_id === command?.params.exec_id,
        ),
      `the stop of ${name}`,
    );
    only(name, computer);
    assert.ok(!end?.text?.includes("made up"), `${name}: an answer still arrived`);
    computer.hold = null;
  };
  await cut("right-lost", mert.desk, () => testGrant(store.db, "mert", mertBot, "share"));
  await allow("mert", mertBot);
  await cut("signed-out", mert.desk, () =>
    store.db.delete(sessions).where(eq(sessions.id, mert.desk.person.session.id)),
  );
  const topic = await call(
    appRouter.topics.create,
    { botId, title: `devices ${hex(2)}` },
    { context: contextOf(deniz.desk.person) },
  );
  await cut(
    "second-reader",
    deniz.desk,
    () =>
      store.db.transaction((tx) =>
        openSharedIn(
          tx,
          { kind: "person", id: "deniz" },
          {
            id: topic.id,
            kind: "topic",
            createdBy: "deniz",
            botIds: [botId],
            people: ["deniz", "mert"],
          },
        ),
      ),
    topic.id,
  );
  await nobody("a shared conversation", () =>
    send(deniz.desk.person, "shared", deniz.desk.from(), {
      topic: topic.id,
      audience: audienceOf(["deniz", "mert"]),
    }),
  );
  await cut("second-person", deniz.desk, () => testGrant(store.db, "mert", botId, "assign"));
  await nobody("a Bot of several people", () =>
    send(deniz.desk.person, "several", deniz.desk.from()),
  );
  // Only this check's own database hears of the rule; the development Hermes keeps "people".
  await cut("rule-on", mert.laptop, () =>
    store.db.insert(workPlace).values({ id: "company", value: "one", updatedAt: new Date() }),
  );
  await nobody("the rule", () => send(mert.laptop.person, "ruled", mert.laptop.from()));
  console.log(
    "devices: a lost right, a sign-out, a second reader, a second person and the rule each stop a command",
  );
} finally {
  deviceDesk(store.db).close();
  for (const name of [probe, second]) await profiles.deleteProfile(hub, name);
  await company.close();
  store.close();
}
