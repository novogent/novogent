import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, mock, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import type { Session } from "@novogent/auth";
import { accessChanged } from "@novogent/auth/bot-access";
import { audienceOf, openSharedIn } from "@novogent/auth/shared-conversations";
import { session as sessions, user } from "@novogent/db/schema/auth";
import { botConversation } from "@novogent/db/schema/conversations";
import { auditEntry, workPlace } from "@novogent/db/schema/company";
import { channelOwner } from "@novogent/db/schema/routines";
import { hermesInstallation } from "@novogent/db/schema/installations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import {
  authoredSubmission,
  DeviceRefused,
  HermesHub,
  type BotEvent,
  type Computer,
  type DeviceRequest,
  type TranscriptRow,
} from "@novogent/hermes";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { KEPT_APART_CONFIG } from "../company/apart.fixtures";
import { listAudit } from "../company/audit";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { turnOnWorkPlace } from "../company/work-place";
import type { Context } from "../context";
import { botLive } from "../live/bot-live";
import { appRouter } from "../routers/index";
import type { DeviceMessage, SentFrom } from "../schemas/devices";
import { deviceDesk } from "./desk";
import { DeviceLink } from "./link";

// The adversarial test of ADR-031: two people with two computers each and a Bot each. The Bots' Hermes
// is made up and asks for whatever a test tells it to, also what a real one never would; each
// computer writes down everything it receives, and only the right one may receive anything.

type Asked = Extract<DeviceMessage, { type: "request" }>;
type Answer = (request: Asked) => Record<string, unknown> | Promise<Record<string, unknown>>;

const hex = (bytes: number) => randomBytes(bytes).toString("hex");
const never = () => new Promise<never>(() => undefined);

let store: TestDatabase;
let home: string;
let ada: string;
let bora: string;
/** The messaging apps Hermes says are on. */
let apps: { id: string; enabled: boolean; configured: boolean; gateway_running: boolean }[];
let hermes: PretendHermes;
let hub: HermesHub;
let computers: PretendComputer[];
let deniz: Record<"desk" | "laptop", PretendComputer>;
let mert: Record<"desk" | "laptop", PretendComputer>;

interface PretendRoute {
  answer: (request: DeviceRequest, signal: AbortSignal) => Promise<unknown>;
  end: AbortController;
}

/** What Hermes does with a chat, and the computer each chat has. */
class PretendHermes {
  readonly chats = new Map<string, { running: string | null; rows: TranscriptRow[] }>();
  readonly queue: { chat: string; submission: string }[] = [];
  readonly opened: (Pick<PretendRoute, "answer"> & {
    computer: Computer;
    chat: string;
    closed: AbortController;
  })[] = [];
  /** What the next turn of a chat gets, and what its running turn was given when it began. */
  private readonly next = new Map<string, PretendRoute>();
  private readonly bound = new Map<string, PretendRoute | undefined>();
  private readonly listeners = new Set<(event: BotEvent) => void>();
  private rows = 0;

  chat(name: string) {
    const known = this.chats.get(name) ?? { running: null, rows: [] };
    this.chats.set(name, known);
    return known;
  }

  /** Starts a turn whose message Hermes stored as `row`, by default under the same submission. */
  start(name: string, submission: string | null, row = submission, { quiet = false } = {}) {
    const chat = this.chat(name);
    chat.running = submission;
    this.bound.set(name, this.next.get(name));
    if (row !== null)
      chat.rows.push({
        role: "user",
        row_id: (this.rows += 1),
        display_metadata: { submission_id: row },
      });
    if (!quiet) this.emit({ type: "turn.start", sessionId: name });
  }

  /** Puts another message into the running turn's row, as a steer does. */
  join(name: string, submission: string) {
    const row = this.chat(name).rows.at(-1);
    const first = this.chat(name).running;
    assert.ok(row && first);
    row.display_metadata = { submission_id: first, submission_ids: [first, submission] };
  }

  finish(name: string) {
    this.chat(name).running = null;
    this.emit({ type: "turn.complete", sessionId: name } as BotEvent);
    const at = this.queue.findIndex((each) => each.chat === name);
    const [next] = at === -1 ? [] : this.queue.splice(at, 1);
    if (next) this.start(name, next.submission);
  }

  emit(event: BotEvent) {
    for (const listener of this.listeners) listener(event);
  }

  /** Sends a request the way Hermes does: to the connection the chat has, if any. */
  ask(name: string, request: DeviceRequest): Promise<unknown> {
    const route = this.bound.get(name);
    if (!route || route.end.signal.aborted) return Promise.reject(new Error("no computer"));
    return route.answer(request, route.end.signal);
  }

  drop(name: string) {
    this.bound.get(name)?.end.abort();
  }

  readonly bot = {
    subscribe: (listener: (event: BotEvent) => void) => {
      this.listeners.add(listener);
      return () => void this.listeners.delete(listener);
    },
    belongsTo: (event: BotEvent, topic: string | null) =>
      "sessionId" in event && event.sessionId === (topic ?? "bot-chat"),
    open: async (topic: string | null) => ({
      sessionId: topic ?? "bot-chat",
      running: this.chat(topic ?? "bot-chat").running !== null,
      pending: { queued: [], started: [], lost: [] },
    }),
    personChat: async () => "mert-main",
    openAsks: () => [],
    chatInfo: async () => ({}),
    readControl: async () => ({ goal: null, loop: null }),
    queueState: async (topic: string | null) => ({
      running: this.chat(topic ?? "bot-chat").running !== null,
      queued: [],
      started: [],
      lost: [],
    }),
    runningAdmission: async () => null,
    runningSubmission: async (id: string) => this.chat(id).running,
    history: async ({ topic }: { topic?: string | null }) => ({
      rows: this.chat(topic ?? "bot-chat").rows,
      nextCursor: null,
    }),
    steer: async (_text: string, topic: string | null, author: { id: string; name: string }) => {
      this.join(topic ?? "bot-chat", authoredSubmission(author));
      return "taken" as const;
    },
    send: async (
      _text: string,
      options: {
        topic?: string | null;
        author?: { id: string; name: string };
        operation?: string;
      },
    ) => {
      const chat = options.topic ?? "bot-chat";
      const submission = authoredSubmission(options.author, options.operation);
      const queued = this.chat(chat).running !== null;
      if (queued) this.queue.push({ chat, submission });
      else this.start(chat, submission);
      return { sessionId: chat, admissionId: queued ? randomUUID() : null, queued };
    },
    openComputer: async (
      computer: Computer,
      topic: string | null,
      answer: (request: DeviceRequest, signal: AbortSignal) => Promise<unknown>,
    ) => {
      const chat = topic ?? "bot-chat";
      const end = new AbortController();
      this.next.set(chat, { answer, end });
      this.opened.push({ computer, chat, answer, closed: end });
      return { closed: end.signal, close: async () => end.abort() };
    },
  };
}

/** A computer that confirms every mark, answers what `reply` says and runs nothing. */
class PretendComputer {
  readonly id = hex(16);
  readonly got: Asked[] = [];
  readonly confirmed: Extract<DeviceMessage, { type: "confirm" }>[] = [];
  readonly rules: string[] = [];
  /** The digests of the marks whose turns the server said are over. */
  readonly over: string[] = [];
  home: string | undefined;
  reply: Answer = plain;
  confirms = true;
  ended: unknown;

  constructor(readonly person: Session) {}

  get context() {
    return contextOf(this.person);
  }

  async link(signal?: AbortSignal): Promise<void> {
    const stream = await call(
      appRouter.devices.link,
      { computer: this.id, os: "macos", arch: "arm64" },
      { context: this.context, signal },
    );
    const first = await stream.next();
    assert.ok(!first.done && first.value.type === "rule", "a link begins with the rule");
    this.rules.push(first.value.value);
    this.home = first.value.home;
    void this.read(stream);
  }

  private async read(stream: AsyncIterable<DeviceMessage>): Promise<void> {
    try {
      for await (const message of stream) {
        if (message.type === "rule") this.rules.push(message.value);
        else if (message.type === "over") this.over.push(message.turn);
        else if (message.type === "confirm") {
          this.confirmed.push(message);
          await this.say({ id: message.id, result: { confirmed: this.confirms } });
        } else {
          this.got.push(message);
          // An answer to a cancel may come once the test, and with it the database, is over.
          void Promise.resolve(this.reply(message))
            .then((result) => this.say({ id: message.id, result }))
            .catch(() => undefined);
        }
      }
      this.ended = true;
    } catch (error) {
      this.ended = error;
    }
  }

  say(answer: { id: string; result: Record<string, unknown> }) {
    return call(appRouter.devices.answer, answer, { context: this.context });
  }

  from = (mark = hex(32)): SentFrom => ({ computer: this.id, mark });

  commands() {
    return this.got.flatMap(({ method, params }) =>
      method === "device.exec" ? [params.command] : [],
    );
  }
}

const grants = { made: 0 };
function plain({ method, params }: Asked): Record<string, unknown> {
  switch (method) {
    case "device.authorize":
      return { grant: `grant-${(grants.made += 1)}`, scope: "session", expires_in_s: 600 };
    case "device.exec":
      return { output: `did ${String(params.command)}`, exit_code: 0 };
    case "device.cancel":
      return { cancelled: true };
    case "device.release":
      return { released: true };
  }
}

const contextOf = (person: Session): Context => ({
  session: person,
  db: store.db,
  hermes: async () => hub,
  trustedOrigins: [],
});

/** The same person signed in once more, as on another device. */
async function signIn(person: Session): Promise<Session> {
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
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "novogent-devices-"));
  store = createTestDatabase();
  hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  Object.assign(hub.api, {
    request: async (_method: string, path: string) =>
      path === "/api/profiles"
        ? { profiles: [{ name: "default", is_default: true, path: home }] }
        : path === "/api/messaging/platforms"
          ? { platforms: apps }
          : KEPT_APART_CONFIG,
  });
  apps = [{ id: "webhook", enabled: true, configured: true, gateway_running: true }];
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  ada = botIdOf(hub, "ada");
  bora = botIdOf(hub, "bora");
  hermes = new PretendHermes();
  for (const name of ["ada", "bora"]) Object.assign(hub.bot(name), hermes.bot);
  const [one, two] = [
    await testPerson(store.db, "deniz", { owner: true, on: [ada] }),
    await testPerson(store.db, "mert", { on: [bora] }),
  ];
  await testConversation(store.db, "deniz", ada);
  await testConversation(store.db, "deniz", ada, "deniz-topic");
  await testConversation(store.db, "mert", bora, "mert-main", true);
  deniz = {
    desk: new PretendComputer(await signIn(one)),
    laptop: new PretendComputer(await signIn(one)),
  };
  mert = {
    desk: new PretendComputer(await signIn(two)),
    laptop: new PretendComputer(await signIn(two)),
  };
  computers = [deniz.desk, deniz.laptop, mert.desk, mert.laptop];
  await Promise.all(computers.map((each) => each.link()));
});
afterEach(async () => {
  deviceDesk(store.db).close();
  mock.timers.reset();
  await hub.close();
  store.close();
  await rm(home, { recursive: true, force: true });
});

/** The Bot that is the person's alone. */
const botOf = (person: Session) => (person.user.id === "mert" ? bora : ada);

const send = (
  person: Session,
  from?: SentFrom,
  given: {
    topic?: string;
    audience?: string;
    text?: string;
    how?: "queue" | "steer";
    hidden?: true;
    voice?: object;
  } = {},
) =>
  call(
    appRouter.bots.send,
    { botId: botOf(person), text: "Do it", ...given, ...(from ? { from } : {}) },
    { context: contextOf(person) },
  );

const permission: DeviceRequest = {
  method: "device.authorize",
  params: { tool: "terminal", summary: "Run a command" },
};
const authorize = (chat: string) => hermes.ask(chat, permission) as Promise<{ grant: string }>;

const execute = (
  chat: string,
  grant: string,
  command = "pwd",
  {
    exec_id = hex(8),
    stdin,
    timeout_s = 180,
  }: { exec_id?: string; stdin?: string; timeout_s?: number } = {},
) =>
  hermes.ask(chat, {
    method: "device.exec",
    params: { exec_id, grant, command, login: false, timeout_s, stdin },
  });

/** A whole tool call: the grant, then the command under it. */
const work = async (chat: string, command?: string) =>
  execute(chat, (await authorize(chat)).grant, command);

const refused = (words?: RegExp) => (error: unknown) =>
  error instanceof DeviceRefused && (words?.test(error.message) ?? true);

/** Every computer but `right` received nothing at all. */
function onlyReached(right: PretendComputer | null, why = "") {
  for (const each of computers)
    if (each !== right) assert.deepEqual(each.got, [], `${why} reached another computer`);
}

async function until(done: () => boolean, what: string) {
  for (const end = Date.now() + 5_000; !done(); await sleep(5))
    assert.ok(Date.now() < end, `${what} did not happen`);
}

/** The turn that runs asks for work, and no computer hears of it. */
async function reachesNobody(chat: string, why: string) {
  await assert.rejects(authorize(chat), why);
  await assert.rejects(execute(chat, "grant-1"), why);
  onlyReached(null, why);
}

test("a message from the app reaches the computer it was sent from, for both people at once", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  await send(mert.laptop.person, mert.laptop.from());
  assert.deepEqual(await work("bot-chat", "for-deniz"), {
    output: "did for-deniz",
    exit_code: 0,
    truncated: false,
  });
  await work("mert-main", "for-mert");
  assert.deepEqual(deniz.desk.commands(), ["for-deniz"]);
  assert.deepEqual(mert.laptop.commands(), ["for-mert"]);
  assert.deepEqual([...deniz.laptop.got, ...mert.desk.got], []);

  // A topic is a conversation of its own, with an ID of its own for the same computer.
  await send(deniz.desk.person, deniz.desk.from(), { topic: "deniz-topic" });
  await work("deniz-topic", "in-topic");
  assert.deepEqual(deniz.desk.commands(), ["for-deniz", "in-topic"]);
  const ids = hermes.opened.map(({ computer }) => computer.id);
  assert.equal(new Set(ids).size, 3);
  assert.ok(!computers.some(({ id }) => ids.includes(id)), "Hermes is told the app's own ID");
  // The app hears its main conversation without the session the server keeps for it.
  assert.deepEqual([mert.laptop.confirmed[0]?.topic, mert.laptop.got[0]?.topic], [null, null]);
});

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const logged = async () =>
  (await listAudit(store.db, { limit: 50, subjects: ["personComputer"] })).entries;

test("the link says which Hermes the Bots live in, only as this computer's own digest", async () => {
  const identity = hex(16);
  await store.db.update(hermesInstallation).set({ identity });
  await Promise.all([deniz.desk.link(), deniz.laptop.link()]);
  assert.equal(deniz.desk.home, sha256(`${deniz.desk.id}:${identity}`));
  assert.equal(deniz.laptop.home, sha256(`${deniz.laptop.id}:${identity}`));
  await store.db.update(hermesInstallation).set({ identity: "not one of Hermes's" });
  await deniz.desk.link();
  assert.equal(deniz.desk.home, undefined);
});

test("a computer hears that a turn is over, also while its person is still asked", async () => {
  const mark = hex(32);
  await send(deniz.desk.person, deniz.desk.from(mark));
  deniz.desk.reply = never;
  const asked = assert.rejects(authorize("bot-chat"));
  await until(() => deniz.desk.got.length === 1, "the question");
  assert.deepEqual(deniz.desk.over, []);
  hermes.finish("bot-chat");
  await until(() => deniz.desk.over.length > 0, "the end of the turn");
  assert.deepEqual([...new Set(deniz.desk.over)], [sha256(mark)]);
  // A sign-out reaches it as well, before the link itself ends.
  const next = hex(32);
  await send(deniz.desk.person, deniz.desk.from(next));
  void authorize("bot-chat").catch(() => undefined);
  await until(() => deniz.desk.got.length === 2, "the next question");
  await ruleOn();
  await until(() => deniz.desk.over.includes(sha256(next)), "the end by the rule");
  deviceDesk(store.db).close();
  await asked;
  onlyReached(deniz.desk);
});

test("an edited message is sent from its own computer, and one taken back leaves none", async () => {
  await send(deniz.desk.person);
  const queued = await send(deniz.laptop.person, deniz.laptop.from(), { how: "queue" });
  assert.ok(queued.id);
  const live = botLive(hub, ada, null);
  assert.ok(live.waiting().some(({ id }) => id === queued.id));
  Object.assign(hub.bot("ada"), {
    cancelQueued: async () => hermes.queue.splice(0).length > 0,
  });
  const again = await call(
    appRouter.bots.editQueued,
    { botId: ada, id: queued.id, text: "Do that", from: deniz.desk.from() },
    { context: deniz.desk.context },
  );
  assert.equal(again.sent?.mode, "queued");
  assert.equal(deniz.laptop.over.length, 1, "the message that was taken back still waits");
  hermes.finish("bot-chat");
  await until(() => hermes.opened.length >= 2, "the edited message's computer");
  await work("bot-chat", "edited");
  assert.deepEqual(deniz.desk.commands(), ["edited"]);
  hermes.finish("bot-chat");

  const { row_id = 0 } = hermes.chat("bot-chat").rows[0] ?? {};
  await call(
    appRouter.bots.resend,
    { botId: ada, rowId: row_id ?? 0, text: "Do it so", from: deniz.laptop.from() },
    { context: deniz.laptop.context },
  );
  await work("bot-chat", "rewound");
  assert.deepEqual(deniz.laptop.commands(), ["rewound"]);
  assert.deepEqual(deniz.desk.commands(), ["edited"]);
});

test("the change log names each turn that used a computer once, and never what ran", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  await authorize("bot-chat");
  assert.deepEqual(await logged(), [], "a question alone used nothing");
  await Promise.all([work("bot-chat", "secret-command"), work("bot-chat", "secret-command")]);
  await work("bot-chat", "secret-command");
  const entries = await logged();
  assert.equal(entries.length, 1);
  const [used] = entries;
  assert.ok(used?.subject === "personComputer" && !used.undoable);
  assert.deepEqual([used.kind, used.botId, used.actor.id], ["used", ada, "deniz"]);
  const rows = await store.db.select().from(auditEntry);
  assert.ok(!JSON.stringify(rows).includes("secret-command"));
});

test("only the computer's own link says that its person allowed a Bot, for that person", async () => {
  const say = (by: PretendComputer, computer: string, allowed = true) =>
    call(
      appRouter.devices.allowed,
      { computer, botId: botOf(by.person), allowed },
      { context: by.context },
    );
  assert.deepEqual(await say(deniz.desk, deniz.desk.id), { recorded: true });
  assert.deepEqual(await say(mert.desk, deniz.desk.id), { recorded: false });
  assert.deepEqual(await say(deniz.desk, deniz.laptop.id), { recorded: false });
  assert.deepEqual(await say(mert.desk, mert.desk.id, false), { recorded: true });
  assert.deepEqual(
    (await logged()).map((each) => [each.actor.id, each.subject === "personComputer" && each.kind]),
    [
      ["mert", "turnedOff"],
      ["deniz", "allowed"],
    ],
  );
  onlyReached(null);
});

test("no turn but one started from the app gets a computer", async () => {
  // The conversation has a computer from here on, so each later turn asks where one could answer.
  await send(deniz.desk.person, deniz.desk.from());
  hermes.finish("bot-chat");
  const own = "person:deniz";
  const turns: [string, () => unknown][] = [
    ["a phone or a browser", () => send(deniz.laptop.person)],
    ["a routine, card, webhook, loop or goal", () => hermes.start("bot-chat", randomUUID(), null)],
    ["a turn without a submission", () => hermes.start("bot-chat", null, null)],
    ["another Bot", () => hermes.start("bot-chat", `relay:${hex(8)}`)],
    ["a messaging app", () => hermes.start("bot-chat", `telegram:${hex(4)}/1`)],
    ["another person", () => hermes.start("bot-chat", `person:mert/${randomUUID()}`)],
    ["the person's message of an earlier turn", () => hermes.start("bot-chat", `${own}/${hex(4)}`)],
  ];
  for (const [what, start] of turns) {
    await start();
    await reachesNobody("bot-chat", what);
    hermes.finish("bot-chat");
  }
  // With a mark, a hidden message and one said on a call still get none.
  await send(deniz.desk.person, deniz.desk.from(), { hidden: true });
  await reachesNobody("bot-chat", "a hidden message");
  hermes.finish("bot-chat");
  await send(deniz.desk.person, deniz.desk.from(), { voice: {} });
  await reachesNobody("bot-chat", "a voice call");
});

test("a conversation other people read gets no computer, whoever wrote", async () => {
  await store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "person", id: "deniz" },
      { id: "shared", kind: "topic", createdBy: "deniz", botIds: [ada], people: ["deniz", "mert"] },
    ),
  );
  await send(deniz.desk.person, deniz.desk.from(), {
    topic: "shared",
    audience: audienceOf(["deniz", "mert"]),
  });
  await reachesNobody("shared", "a shared topic");
  assert.equal(hermes.opened.length, 0);
  assert.equal(deniz.desk.confirmed.length, 0);
});

test("a Bot that answers on a messaging app works on nobody's computer, nor while Hermes is silent", async () => {
  const alone = (by: PretendComputer) =>
    call(appRouter.devices.alone, { botId: ada }, { context: by.context });
  const slack = { id: "slack", enabled: true, configured: true, gateway_running: true };
  assert.deepEqual(await alone(deniz.desk), { alone: true });
  await assert.rejects(alone(mert.desk), /No such Bot/);
  for (const said of [[slack], null]) {
    apps = said as typeof apps;
    assert.deepEqual(await alone(deniz.desk), { alone: false });
    await send(deniz.desk.person, deniz.desk.from());
    await reachesNobody("bot-chat", "a Bot on a messaging app");
    hermes.finish("bot-chat");
  }
  apps = [{ ...slack, enabled: false }];
  assert.deepEqual(await alone(deniz.desk), { alone: true });
  await testGrant(store.db, "mert", ada, "manage");
  assert.deepEqual(await alone(deniz.desk), { alone: false });
});

test("a queued message gets its own computer once its turn runs, and a steer changes nothing", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  await send(deniz.laptop.person, deniz.laptop.from(), { how: "queue" });
  await work("bot-chat", "first");
  assert.deepEqual(deniz.desk.commands(), ["first"]);
  assert.deepEqual(deniz.laptop.got, []);
  hermes.finish("bot-chat");
  await until(() => hermes.opened.length === 2, "the second computer");
  await work("bot-chat", "second");
  assert.deepEqual(deniz.laptop.commands(), ["second"]);
  assert.deepEqual(deniz.desk.commands(), ["first"]);

  // The same person steers from the other computer: the turn keeps the one it began with.
  await send(deniz.desk.person, deniz.desk.from(), { how: "steer" });
  await work("bot-chat", "steered");
  assert.deepEqual(deniz.laptop.commands(), ["second", "steered"]);
  assert.deepEqual(deniz.desk.commands(), ["first"]);
  hermes.finish("bot-chat");

  // A turn from the phone gets none from a steer either.
  const before = deniz.desk.got.length;
  await send(deniz.laptop.person);
  await send(deniz.desk.person, deniz.desk.from(), { how: "steer" });
  await assert.rejects(authorize("bot-chat"));
  assert.equal(deniz.desk.got.length, before);
});

test("two computers on one chat each serve only the turn that was sent from them", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  await send(deniz.laptop.person, deniz.laptop.from(), { how: "queue" });
  await send(deniz.desk.person, deniz.desk.from(), { how: "queue" });
  assert.equal(hermes.opened.length, 2, "the next message's computer is there before its turn");
  const [first, second] = hermes.opened;
  assert.ok(first && second && !first.closed.signal.aborted);
  // Hermes asks the next computer for the running turn, which it never should.
  await assert.rejects(second.answer(permission, second.closed.signal), refused(/did not start/));
  assert.deepEqual(deniz.laptop.got, []);
  await work("bot-chat", "first");

  // The next turn runs and its start has not been heard here, so both are still on the chat.
  const next = hermes.queue.shift();
  assert.ok(next);
  hermes.start("bot-chat", next.submission, next.submission, { quiet: true });
  const got = deniz.desk.got.length;
  await assert.rejects(first.answer(permission, first.closed.signal), refused(/did not start/));
  assert.equal(deniz.desk.got.length, got);
  await work("bot-chat", "second");

  // Once it is heard, the computer of the turn that ended goes and the third message's comes.
  hermes.emit({ type: "turn.start", sessionId: "bot-chat" });
  await until(() => hermes.opened.length === 3, "the third message's computer");
  assert.ok(first.closed.signal.aborted && !second.closed.signal.aborted);
  hermes.emit({ type: "turn.start", sessionId: "bot-chat" });
  await sleep(50);
  await work("bot-chat", "still second");
  hermes.finish("bot-chat");
  await work("bot-chat", "third");
  assert.deepEqual(deniz.desk.commands(), ["first", "third"]);
  assert.deepEqual(deniz.laptop.commands(), ["second", "still second"]);
  await until(() => second.closed.signal.aborted, "the end of the second computer");
});

test("a right lost while messages wait brings no computer to their turns", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  await send(deniz.laptop.person, deniz.laptop.from(), { how: "queue" });
  await send(deniz.desk.person, deniz.desk.from(), { how: "queue" });
  await takeMessage();
  hermes.finish("bot-chat");
  await sleep(50);
  assert.equal(hermes.opened.length, 2);
  await reachesNobody("bot-chat", "a turn after the right was lost");
  await until(() => hermes.opened.every((each) => each.closed.signal.aborted), "their end");
});

test("a message joined by another person's ends the computer's part in the turn", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  hermes.join("bot-chat", `person:mert/${randomUUID()}`);
  await assert.rejects(execute("bot-chat", grant), refused(/did not start/));
  assert.deepEqual(deniz.desk.commands(), []);
  onlyReached(deniz.desk);
});

test("a turn that changes between the grant and the command gets nothing for the old grant", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  hermes.finish("bot-chat");
  await send(deniz.laptop.person);
  await assert.rejects(execute("bot-chat", grant), refused());
  hermes.finish("bot-chat");
  // The next marked turn of the same computer needs a grant of its own.
  await send(deniz.desk.person, deniz.desk.from());
  await assert.rejects(execute("bot-chat", grant), refused(/not allowed this/));
  await assert.rejects(execute("bot-chat", "made-up"), refused(/not allowed this/));
  assert.deepEqual(deniz.desk.commands(), []);
  await work("bot-chat", "asked again");
  assert.deepEqual(deniz.desk.commands(), ["asked again"]);
  onlyReached(deniz.desk);
});

test("a mark counts once, on the link that gave it, for its own sign-in and account", async () => {
  const none = async (what: string, person: Session, from: SentFrom, topic?: string) => {
    await send(person, from, topic ? { topic } : {});
    const chat = topic ?? (person.user.id === "mert" ? "mert-main" : "bot-chat");
    await reachesNobody(chat, what);
    hermes.finish(chat);
  };
  await none("the person's other computer", deniz.desk.person, deniz.laptop.from());
  await none("another person's computer", mert.desk.person, deniz.desk.from());
  await none("an unknown computer", deniz.desk.person, { computer: hex(16), mark: hex(32) });
  assert.ok(computers.every(({ confirmed }) => confirmed.length === 0));

  deniz.desk.confirms = false;
  await none("a mark its computer did not give", deniz.desk.person, deniz.desk.from());
  deniz.desk.confirms = true;

  const mark = hex(32);
  await send(deniz.desk.person, deniz.desk.from(mark));
  await work("bot-chat");
  hermes.finish("bot-chat");
  const got = deniz.desk.got.length;
  await send(deniz.desk.person, deniz.desk.from(mark), { text: "Again" });
  await assert.rejects(authorize("bot-chat"), refused());
  assert.equal(deniz.desk.got.length, got, "a used mark reached the computer");
  // Nobody gets a link by naming its sign-in, and a Bot of a paired machine gets none at all.
  const desk = deviceDesk(store.db);
  const { id: sessionId } = deniz.desk.person.session;
  const from = (userId: string) =>
    desk.sentFrom(
      { userId, sessionId },
      { botId: ada, topic: "deniz-topic" },
      deniz.desk.from(),
      async () => hub,
    );
  assert.equal(await from("mert"), null);
  assert.ok(await from("deniz"));
  await store.db.update(hermesInstallation).set({ primary: false });
  assert.equal(await from("deniz"), null);
  await store.db.update(hermesInstallation).set({ primary: true });
  // Another person cannot name a conversation of somebody else either.
  await assert.rejects(send(mert.desk.person, mert.desk.from(), { topic: "deniz-topic" }));
  onlyReached(deniz.desk);
});

test("only the asked sign-in answers, and a link takes no other person's word", async () => {
  let asked: Asked | undefined;
  deniz.desk.reply = (request) => {
    asked = request;
    return never();
  };
  await send(deniz.desk.person, deniz.desk.from());
  const waiting = authorize("bot-chat");
  await until(() => asked !== undefined, "the request");
  assert.ok(asked);
  const forged = { id: asked.id, result: { grant: "forged" } };
  for (const other of [deniz.laptop, mert.desk, mert.laptop])
    assert.deepEqual(await other.say(forged), { taken: false });
  assert.deepEqual(await deniz.desk.say({ id: asked.id, result: { grant: "own" } }), {
    taken: true,
  });
  assert.equal((await waiting).grant, "own");
  // A Bot has no link and answers none, with a person behind its turn or not.
  const bot: Context = {
    ...contextOf(deniz.desk.person),
    session: null,
    bot: { profile: ada, person: deniz.desk.person.user },
  };
  const link = { computer: hex(16), os: "linux", arch: "x64" } as const;
  await assert.rejects(
    call(appRouter.devices.link, link, { context: bot }),
    /UNAUTHORIZED|Unauth/i,
  );
  await assert.rejects(call(appRouter.devices.answer, forged, { context: bot }), /Unauth/i);
});

// The same ends without an event or a tick of the clock: each request reads everything again itself.
const changes: [string, () => Promise<unknown>, RegExp][] = [
  [
    "a sign-in that ended",
    () => store.db.delete(sessions).where(eq(sessions.id, deniz.desk.person.session.id)),
    /no longer signed in/,
  ],
  ["a right that was taken", () => takeMessage(), /no longer write/],
  ["a second reader", () => shareTopic(), /Other people read/],
  [
    "another holder",
    () =>
      store.db
        .update(botConversation)
        .set({ userId: "mert" })
        .where(eq(botConversation.session, "deniz-topic")),
    /not that person's own/,
  ],
  [
    "a second person on the Bot",
    () => testGrant(store.db, "mert", ada, "assign"),
    /not one person's alone/,
  ],
  [
    "a second person who was on the Bot",
    async () => {
      await testGrant(store.db, "mert", ada, "message");
      await testGrant(store.db, "mert", ada);
    },
    /not one person's alone/,
  ],
  [
    "a second person who only managed the Bot",
    async () => {
      await testGrant(store.db, "mert", ada, "manage");
      await testGrant(store.db, "mert", ada);
    },
    /not one person's alone/,
  ],
  [
    "a messaging app",
    () =>
      store.db.insert(channelOwner).values({ botId: ada, platform: "telegram", digest: "account" }),
    /not one person's alone/,
  ],
  [
    "the rule",
    () => store.db.insert(workPlace).values({ id: "company", value: "one", updatedAt: new Date() }),
    /rule keeps Bots off/,
  ],
];
for (const [what, change, words] of changes)
  test(`${what} refuses the next request by itself, and a new message gets no computer`, async () => {
    await send(deniz.desk.person, deniz.desk.from(), { topic: "deniz-topic" });
    const { grant } = await authorize("deniz-topic");
    await change();
    const got = deniz.desk.got.length;
    await assert.rejects(execute("deniz-topic", grant), refused(words));
    assert.deepEqual(
      deniz.desk.got.slice(got).map(({ method }) => method),
      [],
    );
    const computer = await deviceDesk(store.db).sentFrom(
      { userId: "deniz", sessionId: deniz.desk.person.session.id },
      { botId: ada, topic: "deniz-topic" },
      deniz.desk.from(),
      async () => hub,
    );
    assert.equal(computer, null);
    assert.equal(deniz.desk.confirmed.length, 1);
  });

/** An owner may write to every Bot, so the right goes with the role. */
async function takeMessage() {
  await store.db.update(user).set({ superadmin: null }).where(eq(user.id, "deniz"));
  await testGrant(store.db, "deniz", ada, "share", "assign", "manage");
}

const shareTopic = () =>
  store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "person", id: "deniz" },
      {
        id: "deniz-topic",
        kind: "topic",
        createdBy: "deniz",
        botIds: [ada],
        people: ["deniz", "mert"],
      },
    ),
  );

const endings: [string, () => unknown, RegExp][] = [
  [
    "signing out",
    async () => {
      await store.db.delete(sessions).where(eq(sessions.id, deniz.desk.person.session.id));
      // The link itself notices within 30 s; the route asks every 5 s.
      mock.timers.tick(5_000);
    },
    /no longer signed in/,
  ],
  [
    "losing the right",
    async () => {
      await takeMessage();
      accessChanged(store.db);
    },
    /no longer write/,
  ],
  [
    "a second reader",
    async () => {
      await shareTopic();
      accessChanged(store.db);
    },
    /Other people read/,
  ],
  [
    "a second person on the Bot",
    async () => {
      await testGrant(store.db, "mert", ada, "message");
      accessChanged(store.db);
    },
    /not one person's alone/,
  ],
  ["the rule", () => ruleOn(), /rule keeps Bots off/],
];

/** Turns the rule on as an owner does, once the list of what it stops is read. */
const ruleOn = () =>
  turnOnWorkPlace(
    { db: store.db, hermes: async () => hub },
    { kind: "person", id: "deniz" },
    "workspace",
  );

for (const [what, happen, words] of endings)
  test(`${what} ends a command in the middle and stops it on the computer`, async () => {
    mock.timers.enable({ apis: ["setInterval"] });
    deniz.desk.reply = (request) => (request.method === "device.exec" ? never() : plain(request));
    // Both ends look again on a timer, so the link is opened under the test's clock.
    await deniz.desk.link();
    await send(deniz.desk.person, deniz.desk.from(), { topic: "deniz-topic" });
    const { grant } = await authorize("deniz-topic");
    const running = execute("deniz-topic", grant, "sleep 100", { exec_id: "long" });
    const ended = assert.rejects(running, refused(words));
    await until(() => deniz.desk.commands().length === 1, "the command");
    await happen();
    await ended;
    await until(
      () =>
        deniz.desk.got.some(
          ({ method, params }) => method === "device.cancel" && params.exec_id === "long",
        ),
      "the cancel",
    );
    const got = deniz.desk.got.length;
    await assert.rejects(authorize("deniz-topic"));
    assert.equal(deniz.desk.got.length, got, "the computer was asked after its end");
    onlyReached(deniz.desk);
  });

test("sizes are bounded both ways, and nothing of a refusal says what was asked", async () => {
  const lines: string[] = [];
  const quiet = mock.method(console, "error", (...given: unknown[]) => lines.push(given.join(" ")));
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  const secret = "secret-command";
  await assert.rejects(
    execute("bot-chat", grant, secret, { stdin: "x".repeat(8 << 20) }),
    (error: unknown) =>
      error instanceof Error &&
      !(error instanceof DeviceRefused) &&
      !error.message.includes(secret),
  );
  assert.deepEqual(deniz.desk.commands(), []);
  await execute("bot-chat", grant, "cat", { stdin: "x".repeat(7 << 20) });
  assert.equal(deniz.desk.commands().length, 1);

  deniz.desk.reply = () => ({ output: `head${"\u20ac".repeat(500_000)}tail`, exit_code: 0 });
  const long = (await execute("bot-chat", grant)) as { output: string; truncated: boolean };
  assert.ok(Buffer.byteLength(long.output) <= 1 << 20);
  assert.ok(long.truncated && long.output.startsWith("\u20ac") && long.output.endsWith("tail"));

  // An answer of another shape is no result, and its words go nowhere.
  deniz.desk.reply = () => ({ output: secret });
  await assert.rejects(execute("bot-chat", grant, secret), Error);
  quiet.mock.restore();
  assert.deepEqual(lines, []);
});

test("a computer that never answers is given up and told to stop", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  deniz.desk.reply = never;
  mock.timers.enable({ apis: ["setTimeout"] });
  const running = execute("bot-chat", grant, "sleep 9", { exec_id: "silent", timeout_s: 1 });
  const ended = assert.rejects(running, /did not answer/);
  for (let turn = 0; turn < 200 && deniz.desk.commands().length === 0; turn += 1)
    await new Promise((resolve) => setImmediate(resolve));
  mock.timers.tick(21_000);
  await ended;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    deniz.desk.got.filter(({ method }) => method === "device.cancel").map(({ params }) => params),
    [{ exec_id: "silent" }],
  );
});

test("a computer that reads nothing fills no memory, and what it never read is not run later", async () => {
  const link = new DeviceLink({
    userId: "deniz",
    sessionId: "s",
    computer: hex(16),
    os: "macos",
    arch: "arm64",
  });
  const request = (command: string) => ({
    type: "request" as const,
    method: "device.exec" as const,
    params: { command },
    botId: ada,
    topic: null,
    turn: "",
  });
  const big = "x".repeat(7 << 20);
  const stop = new AbortController();
  const asks = [1, 2].map(() => link.ask(request(big), { within: 60_000, signal: stop.signal }));
  const ended = Promise.allSettled(asks);
  await assert.rejects(link.ask(request(big), { within: 60_000 }), /does not take more/);
  link.rule({ value: "people" });
  link.rule({ value: "one" });
  stop.abort(new Error("given up"));
  await ended;
  assert.deepEqual(await link.next(), { done: false, value: { type: "rule", value: "one" } });
  const next = link.next();
  const left = link.ask(request("ls"), { within: 60_000 });
  assert.equal((await next).done, false);
  const last = link.next();
  link.close();
  await assert.rejects(left, refused(/not connected/));
  assert.deepEqual(await last, { done: true, value: undefined });
});

test("a dropped link, a lost Hermes connection and a new start each leave no computer", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  deniz.desk.reply = never;
  const running = execute("bot-chat", grant);
  const ended = assert.rejects(running, refused(/not connected/));
  await until(() => deniz.desk.commands().length === 1, "the command");
  // The app links again: what it was asked before belongs to the link that is gone.
  await deniz.desk.link();
  await ended;
  await assert.rejects(authorize("bot-chat"));
  hermes.finish("bot-chat");

  deniz.desk.reply = plain;
  await send(deniz.desk.person, deniz.desk.from());
  await work("bot-chat", "before");
  hermes.drop("bot-chat");
  const stopped = deniz.desk.got.length;
  await assert.rejects(authorize("bot-chat"));
  hermes.finish("bot-chat");
  await send(deniz.desk.person, deniz.desk.from());
  await work("bot-chat", "after");
  assert.ok(deniz.desk.got.length > stopped, "the next message brought no computer");

  // The server stops: links and connections end, and the turn that goes on is nobody's.
  const linked = hermes.opened.at(-1);
  deniz.desk.ended = undefined;
  deviceDesk(store.db).close();
  await until(() => linked?.closed.signal.aborted === true, "the end of the connection");
  await until(() => deniz.desk.ended === true, "the end of the link");
  await assert.rejects(authorize("bot-chat"));
  onlyReached(deniz.desk);
});

test("a mark opens work for 30 minutes, and a grant given in time lasts for its turn", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  mock.timers.tick(31 * 60_000);
  await assert.rejects(authorize("bot-chat"), refused(/too long ago/));
  await execute("bot-chat", grant, "still the same turn");
  await store.db.update(sessions).set({ expiresAt: new Date(Date.now() + 9 * 3_600_000) });
  mock.timers.tick(4 * 3_600_000);
  await assert.rejects(execute("bot-chat", grant, "too late"), refused(/not allowed this/));
  assert.deepEqual(deniz.desk.commands(), ["still the same turn"]);
});

test("a cancel or a release goes only where its command or grant is", async () => {
  await send(deniz.desk.person, deniz.desk.from());
  const { grant } = await authorize("bot-chat");
  const got = deniz.desk.got.length;
  const cancel = (exec_id: string) =>
    hermes.ask("bot-chat", { method: "device.cancel", params: { exec_id } });
  const release = (which: string) =>
    hermes.ask("bot-chat", { method: "device.release", params: { grant: which } });
  await assert.rejects(cancel("unknown"), refused());
  await assert.rejects(release("unknown"), refused());
  assert.equal(deniz.desk.got.length, got);
  assert.deepEqual(await release(grant), { released: true });
  await assert.rejects(execute("bot-chat", grant), refused(/not allowed this/));
  onlyReached(deniz.desk);
});
