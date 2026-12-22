import { randomUUID } from "node:crypto";
import { executeBoard } from "./board-actions";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { decision } from "@novogent/db/schema/company";
import { goal, workLink } from "@novogent/db/schema/goals";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  attachEscalations,
  draftOf,
  AlreadySettled,
  OwnerOnly,
  BadChoice,
  DecisionDesk,
  escalationArgs,
  findPrecedents,
  listDecisions,
  listWaiting,
  NotReversible,
  readDecision,
  reviewArgs,
  takeoverArgs,
  waitingTakeover,
  type DeskHermes,
  type EscalationArgs,
} from "./decisions";
import { readDecisionMark } from "./decision-mark";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
});
afterEach(() => store.close());

/** The company's Hermes as the desk sees it: the turns it starts and the card requests it makes. */
function fakeHermes(options: { failSends?: number; withdrawn?: boolean; holder?: string } = {}) {
  const turns: { botId: string; text: string; by?: string }[] = [];
  const requests: { method: string; path: string; body?: unknown }[] = [];
  let failSends = options.failSends ?? 0;
  const cards = new Map<string, string>([["card-7", "running"]]);
  const events: { id: number; kind: string; created_at: number }[] = [];
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  hub.api.request = async function request<T>(
    method: string,
    path: string,
    request: { body?: unknown; schema: z.ZodType<T> },
  ): Promise<T> {
    requests.push({ method, path, body: request.body });
    const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
    if (path.endsWith("/comments")) return request.schema.parse({ ok: true });
    if (method === "PATCH") {
      const status = z.object({ status: z.string() }).parse(request.body).status;
      // As Hermes does: a parked card is not parked again.
      if (status === "scheduled" && cards.get(id) === "scheduled")
        throw new HermesApiError("status transition to 'scheduled' not valid", 409);
      cards.set(id, status);
    }
    return request.schema.parse({
      task: {
        id,
        title: "Renew",
        status: cards.get(id) ?? "ready",
        assignee: options.holder ?? "ada",
      },
      comments: requests
        .filter((item) => item.path.endsWith("/" + id + "/comments"))
        .map(({ body }, i) => ({
          id: i,
          created_at: 1,
          ...z.object({ body: z.string(), author: z.string() }).parse(body),
        })),
      events,
      links: { parents: [], children: [] },
      link_tasks: [],
    });
  };
  const hermes: DeskHermes = {
    onCard: (profile, id, run) => run(id, (action) => executeBoard(hub, profile, action), profile),
    answered: async () => undefined,
    stands: async () => options.withdrawn !== true,
    chatFor: async ({ topic, settledByKind, settledBy }) => ({
      topic,
      by: settledByKind === "person" ? { id: `person:${settledBy}`, name: "" } : undefined,
    }),
    async send(botId, text, by) {
      if (failSends > 0) {
        failSends -= 1;
        throw new Error("Hermes is restarting");
      }
      turns.push({ botId, text, ...(by ? { by: by.id } : {}) });
    },
    botName: async (botId) => (botId === "ada" ? "Ada" : null),
  };
  return { hermes, turns, requests, cards, events };
}

const ESCALATION: EscalationArgs = {
  title: "Renew the hosting plan?",
  detail: "The plan ends this month.",
  options: ["Renew for a year", "Move to a cheaper host"],
  recommendation: "Renew for a year",
  cost_of_waiting: "The site goes down when the plan ends.",
  silence_default: "2",
  deadline_minutes: 30,
};

function desk(hermes: DeskHermes, now: { at: number }) {
  return new DecisionDesk(store.db, async () => hermes, { now: () => now.at });
}

async function rowOf(id: string) {
  const [row] = await store.db.select().from(decision).where(eq(decision.id, id));
  assert.ok(row);
  return row;
}

test("an escalation without options or a silence default is refused, naming the missing field", () => {
  const { options: _options, ...noOptions } = ESCALATION;
  const { silence_default: _silence, ...noSilence } = ESCALATION;
  const missing = (args: unknown) =>
    escalationArgs.safeParse(args).error?.issues.map((issue) => issue.path.join(".")) ?? [];
  assert.deepEqual(missing(noOptions), ["options"]);
  assert.deepEqual(missing(noSilence), ["silence_default"]);
  assert.deepEqual(missing({ ...ESCALATION, options: ["Only one"] }), [
    "options",
    "recommendation",
    "silence_default",
  ]);
  assert.deepEqual(missing({ ...ESCALATION, recommendation: "Something else" }), [
    "recommendation",
  ]);
});

test("a decision's amount is kept with its currency code, and one without a code is refused", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes } = fakeHermes();
  const amount = { value: 4500, currency: "TRY", note: "2 weeks, 2 channels" };
  const answer = await desk(hermes, now).escalate("ada", { ...ESCALATION, amount });
  const view = await readDecision(store.db, String(answer.id));
  assert.deepEqual(view?.amount, amount);
  const plain = await desk(hermes, now).escalate("ada", ESCALATION);
  assert.equal((await readDecision(store.db, String(plain.id)))?.amount, null);
  assert.equal(
    escalationArgs.safeParse({ ...ESCALATION, amount: { value: 4500, currency: "lira" } }).success,
    false,
  );
});

test("an escalation waits with its options, recommendation and deadline, and parks its card", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes, requests } = fakeHermes();
  const answer = await desk(hermes, now).escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const row = await rowOf(String(answer.id));
  assert.equal(row.status, "pending");
  assert.equal(row.kind, "escalation");
  assert.equal(row.botId, "ada");
  assert.deepEqual(row.options, [
    { id: "1", label: "Renew for a year" },
    { id: "2", label: "Move to a cheaper host" },
  ]);
  assert.equal(row.recommendation, "1");
  assert.equal(row.silenceDefault, "2");
  assert.equal(row.deadline?.getTime(), now.at + 30 * 60_000);
  assert.deepEqual(requests[0], {
    method: "PATCH",
    path: "/api/plugins/kanban/tasks/card-7",
    body: {
      status: "scheduled",
      block_reason:
        "Waiting for a person's decision by 2026-12-01T09:30:00.000Z: Renew the hosting plan?",
    },
  });
  assert.match(String(answer.message), /The card card-7 waits, parked/);
  assert.match(String(answer.message), /carry on with the rest of the work/);
  const waiting = await listDecisions(store.db, null, { status: "pending", limit: 10 });
  assert.deepEqual(
    waiting.decisions.map((view) => view.id),
    [answer.id],
  );
  // A card Novogent did not see handed over is named by its id alone.
  assert.equal(waiting.decisions[0]?.work, null);
});

test("a decision on a handed-over task names the task and the goal it serves", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes } = fakeHermes();
  await store.db.insert(goal).values({ id: "g1", title: "Keep the site up", target: 1, unit: "%" });
  await store.db.insert(workLink).values({
    cardId: "card-7",
    goalId: "g1",
    title: "Renew the hosting",
    assignee: "ada",
    assignedBy: "bora",
  });
  const answer = await desk(hermes, now).escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const view = await readDecision(store.db, String(answer.id));
  assert.deepEqual(view?.work, { title: "Renew the hosting", goal: "Keep the site up" });
});

test("a stale notification cannot settle a pending decision", async () => {
  const { hermes, turns } = fakeHermes();
  const waiting = desk(hermes, { at: Date.UTC(2026, 11, 1, 9) });
  const { id } = await waiting.escalate("ada", ESCALATION);
  await assert.rejects(
    waiting.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "1" }, true, {
      device: "removed",
      sessionId: "expired",
    }),
    { code: "FORBIDDEN" },
  );
  assert.equal((await rowOf(String(id))).status, "pending");
  assert.equal(turns.length, 0);
});

test("a person's answer reaches the Bot Chat and the card once, and a second answer is refused", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes, turns, requests, cards } = fakeHermes();
  const theDesk = desk(hermes, now);
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const view = await theDesk.answer(
    { kind: "person", id: "u1" },
    { id: String(id), choice: "1", note: "Yearly is cheaper" },
  );
  assert.equal(view.status, "settled");
  assert.equal(view.settledBy?.name, "Deniz");
  await theDesk.idle();

  assert.equal(turns.length, 1);
  const mark = readDecisionMark(turns[0]?.text ?? "");
  assert.equal(mark?.id, id);
  assert.match(
    mark?.rest ?? "",
    /Deniz answered your escalation "Renew the hosting plan\?": Renew for a year\. Their note: Yearly is cheaper/,
  );
  const comment = requests.find((entry) => entry.path.endsWith("/comments"));
  assert.deepEqual(comment?.body, {
    body: `[Novogent decision ${String(id)}]\nDecision on "Renew the hosting plan?": Renew for a year (by Deniz). Yearly is cheaper`,
    author: "novogent",
  });
  assert.equal(cards.get("card-7"), "ready");
  assert.ok((await rowOf(String(id))).deliveredAt);

  await assert.rejects(
    theDesk.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "2" }),
    AlreadySettled,
  );
  await theDesk.catchUp();
  await theDesk.idle();
  assert.equal(turns.length, 1, "a delivered answer is never delivered again");
});

test("a lost turn acknowledgement preserves the source and never repeats the card comment", async () => {
  const { hermes, requests, turns } = fakeHermes({ failSends: 1 });
  const company = desk(hermes, { at: Date.now() });
  const args = { ...ESCALATION, sourceEvent: randomUUID(), card_id: "card-7" };
  const [first, again] = await Promise.all([
    company.escalate("ada", args),
    company.escalate("ada", args),
  ]);
  assert.equal(first.id, again.id);
  await company.answer({ kind: "person", id: "u1" }, { id: String(first.id), choice: "1" });
  await company.idle();
  assert.equal((await rowOf(String(first.id))).deliveredAt, null);
  await company.catchUp();
  await company.idle();
  assert.equal(requests.filter((item) => item.path.endsWith("/comments")).length, 1);
  assert.equal(turns.length, 1);
  company.stop();
});

test("a card two escalations wait on is released by the last answer only", async () => {
  const { hermes, cards } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const first = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const second = await theDesk.escalate("ada", {
    ...ESCALATION,
    title: "Which region?",
    card_id: "card-7",
  });
  assert.equal(cards.get("card-7"), "scheduled");
  assert.match(
    String(second.message),
    /waits, parked/,
    "the parked card holds for the second one too",
  );
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(first.id), choice: "1" });
  await theDesk.idle();
  assert.equal(cards.get("card-7"), "scheduled", "the second escalation still holds the card");
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(second.id), choice: "2" });
  await theDesk.idle();
  assert.equal(cards.get("card-7"), "ready");
});

test("a stored escalate step gets the decision its Bot recorded under that title, nearest in time", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes } = fakeHermes();
  const theDesk = desk(hermes, now);
  const earlier = await theDesk.escalate("ada", ESCALATION);
  now.at += 5 * 60_000;
  const later = await theDesk.escalate("ada", ESCALATION);
  const step = (title: string, atMs: number, id: string) => ({
    kind: "step" as const,
    id,
    tool: "escalate",
    at: atMs / 1000,
    args: { title },
    ok: true,
  });
  const items = await attachEscalations(store.db, "ada", [
    step(ESCALATION.title, now.at + 800, "s1"),
    step(ESCALATION.title, now.at - 5 * 60_000 + 500, "s2"),
    step("Never escalated", now.at, "s3"),
    step(ESCALATION.title, now.at + 3 * 60 * 60_000, "s4"),
  ]);
  assert.deepEqual(
    items.map((item) => (item.kind === "step" ? (item.decision ?? null) : null)),
    [later.id, earlier.id, null, null],
  );
  const other = await attachEscalations(store.db, "bora", [step(ESCALATION.title, now.at, "s5")]);
  assert.equal(
    other[0]?.kind === "step" ? other[0].decision : "?",
    undefined,
    "another Bot's record is not its",
  );
});

test("an answer naming no option of the escalation is refused", async () => {
  const { hermes } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const { id } = await theDesk.escalate("ada", ESCALATION);
  await assert.rejects(
    theDesk.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "9" }),
    BadChoice,
  );
  assert.equal((await rowOf(String(id))).status, "pending");
});

test("an escalation nobody answers takes its silence default at the deadline, also after a restart", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const first = fakeHermes();
  const before = desk(first.hermes, now);
  const { id } = await before.escalate("ada", ESCALATION);
  before.stop();

  // The server was away past the deadline; a new one finds the escalation in the database.
  now.at += 31 * 60_000;
  const again = fakeHermes({ failSends: 1 });
  const after = desk(again.hermes, now);
  await after.start();
  await after.idle();
  const row = await rowOf(String(id));
  assert.equal(row.status, "settled");
  assert.equal(row.choice, "2");
  assert.equal(row.settledByKind, "system");
  assert.equal(row.deliveredAt, null, "Hermes refused the turn, so it is still owed");

  await after.catchUp();
  await after.idle();
  after.stop();
  assert.equal(again.turns.length, 1);
  assert.match(
    again.turns[0]?.text ?? "",
    /Nobody answered your escalation "Renew the hosting plan\?" by its deadline, so your silence default applies: Move to a cheaper host\./,
  );
  assert.ok((await rowOf(String(id))).deliveredAt);
});

test("an escalation closes with its card, starts no turn and can still get an answer", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const fake = fakeHermes();
  const theDesk = desk(fake.hermes, now);
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const plain = await theDesk.escalate("ada", ESCALATION);
  await theDesk.catchUp();
  await theDesk.idle();
  assert.equal((await rowOf(String(id))).status, "pending", "its card is still open");

  now.at += 60_000;
  fake.cards.set("card-7", "archived");
  fake.events.push({ id: 1, kind: "archived", created_at: now.at / 1000 });
  await theDesk.catchUp();
  await theDesk.idle();
  const row = await rowOf(String(id));
  assert.equal(row.status, "settled");
  assert.equal(row.settledByKind, "system");
  assert.equal(row.choice, null);
  assert.equal((await rowOf(String(plain.id))).status, "pending", "it came from no card");
  assert.equal(fake.turns.length, 0);

  // A question raised about work that has already ended waits like any other.
  now.at += 60_000;
  const later = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  await theDesk.catchUp();
  await theDesk.idle();
  assert.equal((await rowOf(String(later.id))).status, "pending");

  await theDesk.reverse({ kind: "person", id: "u1" }, { id: String(id), choice: "1" });
  await theDesk.idle();
  theDesk.stop();
  assert.match(fake.turns[0]?.text ?? "", /to: Renew for a year\./);
});

test("a silence default does not start a turn for a card that ended while the server was away", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const fake = fakeHermes();
  const theDesk = desk(fake.hermes, now);
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  now.at += 31 * 60_000;
  fake.cards.set("card-7", "done");
  fake.events.push({ id: 1, kind: "completed", created_at: now.at / 1000 - 60 });
  await theDesk.catchUp();
  await theDesk.idle();
  theDesk.stop();
  const row = await rowOf(String(id));
  assert.equal(row.choice, null);
  assert.ok(row.deliveredAt);
  assert.equal(fake.turns.length, 0);
});

test("a reversal changes an answered escalation to another option and reaches the Bot", async () => {
  const { hermes, turns } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const { id } = await theDesk.escalate("ada", ESCALATION);
  await assert.rejects(
    theDesk.reverse({ kind: "person", id: "u1" }, { id: String(id), choice: "2" }),
    NotReversible,
    "a waiting escalation is answered, not reversed",
  );
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "1" });
  await assert.rejects(
    theDesk.reverse({ kind: "person", id: "u1" }, { id: String(id), choice: "1" }),
    BadChoice,
    "a reversal must change the answer",
  );
  const reversal = await theDesk.reverse(
    { kind: "person", id: "u1" },
    { id: String(id), choice: "2" },
  );
  await theDesk.idle();
  assert.equal(reversal.kind, "reversal");
  assert.equal(reversal.reverses, id);
  assert.match(
    turns.at(-1)?.text ?? "",
    /Deniz changed the decision on "Renew the hosting plan\?" to: Move to a cheaper host \(it was: Renew for a year\)\./,
  );
  const original = (await listDecisions(store.db, null, { limit: 10 })).decisions.find(
    (view) => view.id === id,
  );
  assert.equal(original?.reversedBy, reversal.id);
});

test("a Bot's own decision is reversed once, and the Bot hears the reason", async () => {
  const { hermes, turns } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const { id } = await theDesk.record("ada", { title: "Chose the cheaper host", level: 2 });
  await theDesk.reverse(
    { kind: "person", id: "u1" },
    { id: String(id), note: "Support matters more" },
  );
  await theDesk.idle();
  assert.match(
    turns.at(-1)?.text ?? "",
    /Deniz reversed your decision "Chose the cheaper host"\. Their note: Support matters more/,
  );
  await assert.rejects(
    theDesk.reverse({ kind: "person", id: "u1" }, { id: String(id) }),
    NotReversible,
  );
});

test("a precedent is found by the words of a settled decision, never a waiting one", async () => {
  const { hermes } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const answered = await theDesk.escalate("ada", ESCALATION);
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(answered.id), choice: "1" });
  await theDesk.escalate("ada", { ...ESCALATION, title: "Renew the hosting domain?" });
  const of = (bot: string) => ({ bots: [bot], work: [bot], viewer: null });
  const found = await findPrecedents(store.db, "hosting renew", of("ada"));
  assert.deepEqual(
    await findPrecedents(store.db, "hosting renew", of("bora")),
    [],
    "another Bot's",
  );
  assert.deepEqual(
    found.map((each) => [each.title, each.decided, each.by]),
    [["Renew the hosting plan?", "Renew for a year", "Deniz"]],
  );
  assert.deepEqual(await findPrecedents(store.db, "payroll", of("ada")), []);
});

test("what a Bot asks in a person's own conversation is listed and answered for them alone", async () => {
  const { hermes } = fakeHermes();
  const theDesk = desk(hermes, { at: Date.now() });
  const own = await theDesk.escalate("ada", { ...ESCALATION, forUser: "u1" });
  const card = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  const hidden = await theDesk.escalate("ada", { ...ESCALATION, for_owner: true, forUser: "u1" });
  const seen = async (viewer: string, work: string[], forOwner = false) =>
    (await listWaiting(store.db, { bots: ["ada"], work, viewer, forOwner })).decisions
      .map(({ id }) => id)
      .sort();
  const all = [own.id, card.id, hidden.id].map(String);
  assert.deepEqual(await seen("u1", ["ada"]), all.toSorted());
  assert.deepEqual(await seen("u2", ["ada"]), [card.id]);
  assert.deepEqual(await seen("u2", []), [], "a card is for who may give its Bot work");
  assert.deepEqual(await seen("u2", [], true), [hidden.id]);
});

test("a late answer is not written on a card another Bot was given meanwhile", async () => {
  const options: { holder?: string } = {};
  const { hermes, cards, requests, turns } = fakeHermes(options);
  const theDesk = desk(hermes, { at: Date.now() });
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  options.holder = "bora";
  const before = requests.length;
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "1" });
  await theDesk.idle();
  assert.equal(cards.get("card-7"), "scheduled");
  assert.ok(requests.slice(before).every(({ method }) => method === "GET"));
  assert.equal(turns.at(-1)?.botId, "ada", "the Bot that asked still reads it");
});

test("an answer leaves a card parked while its person may no longer give the work", async () => {
  const { hermes, cards } = fakeHermes({ withdrawn: true });
  const theDesk = desk(hermes, { at: Date.now() });
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, card_id: "card-7" });
  await theDesk.answer({ kind: "person", id: "u1" }, { id: String(id), choice: "1" });
  await theDesk.idle();
  assert.ok((await rowOf(String(id))).deliveredAt);
  assert.equal(cards.get("card-7"), "scheduled");
});

const SEND = { agent: "acme-sales", message: "Our quote is $1,200." };
const held = (digest: string, args: Record<string, unknown> = SEND) => ({
  tool: "a2a_call",
  args,
  digest: digest.repeat(64).slice(0, 64),
});

test("a held send waits as one draft; Send lets exactly that call out once, Cancel tells the Bot", async () => {
  const { hermes, turns } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);

  const first = await company.holdSend("ada", held("a"));
  assert.equal(first.held, true);
  assert.match(String(first.message), /\[Novogent draft [\w-]+\]$/);
  const again = await company.holdSend("ada", held("a"));
  assert.equal(again.id, first.id, "the same call waiting again is the same draft");
  const [row] = await store.db
    .select()
    .from(decision)
    .where(eq(decision.id, String(first.id)));
  assert.equal(row?.kind, "draft");
  assert.equal(row?.status, "pending");
  assert.equal(row?.title, "acme-sales");
  assert.equal(row?.detail, SEND.message);
  assert.deepEqual(
    row?.options?.map((option) => option.id),
    ["send", "cancel"],
  );

  await assert.rejects(
    company.answer({ kind: "person", id: "u1" }, { id: String(first.id), choice: "later" }),
    BadChoice,
  );
  await company.answer({ kind: "person", id: "u1" }, { id: String(first.id), choice: "send" });
  await company.idle();
  const sent = turns.at(-1);
  assert.equal(sent?.botId, "ada");
  assert.equal(readDecisionMark(sent?.text ?? "")?.id, first.id);
  assert.match(sent?.text ?? "", /Deniz sent your held draft to acme-sales\. Call a2a_call again/);
  const spelled = (sent?.text ?? "").split("\n").at(-1) ?? "";
  assert.deepEqual(JSON.parse(spelled), SEND, "the turn spells out the exact arguments to send");

  const elsewhere = await company.holdSend("bora", held("a"));
  assert.equal(elsewhere.held, true, "another Bot's same call is not the one that was sent");
  const changed = await company.holdSend(
    "ada",
    held("b", { ...SEND, message: "Our quote is $900." }),
  );
  assert.equal(changed.held, true, "another message waits as a draft of its own");
  assert.deepEqual(await company.holdSend("ada", held("a")), { release: true, id: first.id });
  const twice = await company.holdSend("ada", held("a"));
  assert.equal(twice.held, true, "the sent draft lets one call out, not two");
  assert.notEqual(twice.id, first.id);

  await company.answer(
    { kind: "person", id: "u1" },
    { id: String(changed.id), choice: "cancel", note: "Too low." },
  );
  await company.idle();
  assert.match(
    turns.at(-1)?.text ?? "",
    /Deniz cancelled your held draft to acme-sales\. Their note: Too low\. Do not send it/,
  );
  await assert.rejects(
    company.answer({ kind: "person", id: "u1" }, { id: String(changed.id), choice: "send" }),
    AlreadySettled,
  );
});

test("a held send's answer that could not reach its Bot is delivered by the next sweep", async () => {
  const { hermes, turns } = fakeHermes({ failSends: 1 });
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  const draft = await company.holdSend("ada", held("a"));
  await company.answer({ kind: "person", id: "u1" }, { id: String(draft.id), choice: "send" });
  await company.idle();
  assert.equal(turns.length, 0, "Hermes refused the first delivery");
  assert.equal((await rowOf(String(draft.id))).deliveredAt, null);

  await company.catchUp();
  await company.idle();
  assert.equal(readDecisionMark(turns.at(-1)?.text ?? "")?.id, draft.id);
  assert.ok((await rowOf(String(draft.id))).deliveredAt);
});

test("a held email names its recipients and words, and a held command shows itself whole", () => {
  assert.deepEqual(
    draftOf("mcp__gmail__send_email", {
      to: ["a@example.com", { email: "b@example.com" }],
      subject: "Offer",
      body: "Hello.",
    }),
    { to: "a@example.com, b@example.com", words: "Offer\n\nHello." },
  );
  assert.equal(draftOf("connectors__gmail__GMAIL_SEND_DRAFT", { id: "d1" }).to, "gmail");
  const command = 'python google_api.py gmail send --to a@example.com --subject "Hi" --body "Yes"';
  assert.deepEqual(draftOf("terminal", { command }), { to: "a@example.com", words: command });
});

test("another command near a held one in time does not take its draft", async () => {
  const { hermes } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 2, 9) };
  const command = `himalaya template send ${"x".repeat(500)}`;
  const draft = await desk(hermes, now).holdSend("ada", {
    tool: "terminal",
    args: { command },
    digest: "d".repeat(64),
  });
  const step = (id: string, shown: string) => ({
    kind: "step" as const,
    id,
    tool: "terminal",
    at: now.at / 1000,
    args: { command: shown },
    ok: false,
  });
  const items = await attachEscalations(store.db, "ada", [
    step("s1", "ls"),
    step("s2", `${command.slice(0, 400)}…`),
  ]);
  assert.deepEqual(
    items.map((item) => (item.kind === "step" ? (item.decision ?? null) : null)),
    [null, draft.id],
  );
});

test("a stored step of a held send finds its draft, one step to a draft and only the Bot's own", async () => {
  const { hermes } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  const draft = await company.holdSend("ada", held("c"));
  const step = (tool: string, atMs: number, id: string) => ({
    kind: "step" as const,
    id,
    tool,
    at: atMs / 1000,
    args: SEND,
    ok: false,
  });
  const items = await attachEscalations(store.db, "ada", [
    step("a2a_call", now.at + 400, "s1"),
    step("a2a_call", now.at + 900, "s2"),
    step("web_search", now.at, "s3"),
  ]);
  assert.deepEqual(
    items.map((item) => (item.kind === "step" ? (item.decision ?? null) : null)),
    [draft.id, null, null],
  );
  const other = await attachEscalations(store.db, "bora", [step("a2a_call", now.at, "s4")]);
  assert.equal(other[0]?.kind === "step" ? other[0].decision : "?", undefined);
});

const STEP = "Sign in to the notes site";

test("a Bot asks once at a time to have its computer taken over, and a person can say not now", async () => {
  const { hermes, turns } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  assert.equal(takeoverArgs.safeParse({ step: " " }).success, false, "a step says what it is");

  const asked = await company.askTakeover("ada", { step: STEP, detail: "It sends a code by SMS." });
  assert.match(String(asked.message), /end this turn now/);
  const row = await rowOf(String(asked.id));
  assert.equal(row.kind, "takeover");
  assert.equal(row.status, "pending");
  assert.equal(row.title, STEP);
  const again = await company.askTakeover("ada", { step: "Sign in with the new code" });
  assert.equal(again.id, asked.id, "a second request while one waits rewords it");
  assert.equal((await rowOf(String(asked.id))).title, "Sign in with the new code");
  assert.notEqual((await company.askTakeover("bora", { step: STEP })).id, asked.id);

  await assert.rejects(
    company.answer({ kind: "person", id: "u1" }, { id: String(asked.id), choice: "done" }),
    BadChoice,
    "only handing the computer back makes it done",
  );
  await company.answer({ kind: "person", id: "u1" }, { id: String(asked.id), choice: "declined" });
  await company.idle();
  const told = turns.at(-1);
  assert.equal(told?.botId, "ada");
  assert.equal(readDecisionMark(told?.text ?? "")?.id, asked.id);
  assert.match(
    told?.text ?? "",
    /Deniz cannot take over your computer for "Sign in with the new code" now\. Do not wait for it/,
  );
  assert.equal(await waitingTakeover(store.db, "ada", "u1"), null);
});

test("handing the computer back settles the request and tells the Bot to carry on, once", async () => {
  const { hermes, turns } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  await company.handBack({ kind: "person", id: "u1" }, "ada");
  assert.equal(turns.length, 0, "a computer given back with no request tells the Bot nothing");

  const asked = await company.askTakeover("ada", { step: STEP });
  assert.deepEqual(await waitingTakeover(store.db, "ada", "u1"), {
    id: asked.id,
    step: STEP,
    detail: null,
    at: now.at,
    takenBy: null,
  });
  await company.takeoverTaken(String(asked.id), "u1");
  assert.equal((await waitingTakeover(store.db, "ada", "u1"))?.takenBy, "Deniz");

  await company.handBack({ kind: "person", id: "u1" }, "ada");
  await company.idle();
  assert.equal(turns.length, 1);
  assert.equal(readDecisionMark(turns[0]?.text ?? "")?.id, asked.id);
  assert.match(
    turns[0]?.text ?? "",
    /Deniz took over your computer for "Sign in to the notes site" and handed it back\. Look at the screen again/,
  );
  const row = await rowOf(String(asked.id));
  assert.equal(row.choice, "done");
  assert.equal(row.settledBy, "u1");
  assert.ok(row.deliveredAt);
  assert.equal(await waitingTakeover(store.db, "ada", "u1"), null);

  await company.handBack({ kind: "person", id: "u1" }, "ada");
  await company.catchUp();
  await company.idle();
  assert.equal(turns.length, 1, "the Bot hears it once");
});

test("a stored ask_to_take_over step gets the request its Bot made", async () => {
  const { hermes } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  const asked = await company.askTakeover("ada", { step: STEP });
  const escalated = await company.escalate("ada", { ...ESCALATION, title: STEP });
  const step = (tool: string, args: Record<string, string>) => ({
    kind: "step" as const,
    id: tool,
    tool,
    at: (now.at + 500) / 1000,
    args,
    ok: true,
  });
  const items = await attachEscalations(store.db, "ada", [
    step("ask_to_take_over", { step: STEP }),
    step("escalate", { title: STEP }),
  ]);
  assert.deepEqual(
    items.map((item) => (item.kind === "step" ? item.decision : null)),
    [asked.id, escalated.id],
    "each step finds the record of its own kind under the same words",
  );
});

test("a review takes a verdict on every option, and the Bot reads each one with its note, once", async () => {
  const { hermes, turns } = fakeHermes();
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const company = desk(hermes, now);
  assert.equal(
    reviewArgs.safeParse({ title: "Lines", items: [{ label: "A" }, { label: "a" }] }).success,
    false,
    "two options say the same",
  );
  const asked = await company.askReview("ada", {
    title: "Subject lines",
    items: [
      { label: "Meet the planner", detail: "Short." },
      { label: "Plan your week" },
      { label: "Hi" },
    ],
  });
  const id = String(asked.id);
  await assert.rejects(
    company.answerReview(
      { kind: "person", id: "u1" },
      { id, verdicts: [{ id: "1", verdict: "approve" }] },
    ),
    BadChoice,
    "a verdict for every option",
  );

  const view = await company.answerReview(
    { kind: "person", id: "u1" },
    {
      id,
      verdicts: [
        { id: "1", verdict: "approve" },
        { id: "2", verdict: "change", note: "Say a minute" },
        { id: "3", verdict: "skip" },
      ],
    },
  );
  assert.equal(view.status, "settled");
  assert.deepEqual(
    view.review?.map((item) => [item.label, item.detail, item.verdict, item.note]),
    [
      ["Meet the planner", "Short.", "approve", null],
      ["Plan your week", null, "change", "Say a minute"],
      ["Hi", null, "skip", null],
    ],
  );
  await company.idle();
  assert.equal(turns.length, 1);
  assert.equal(readDecisionMark(turns[0]?.text ?? "")?.id, id);
  assert.match(
    turns[0]?.text ?? "",
    /Deniz reviewed "Subject lines":\n1\. Meet the planner: approved\.\n2\. Plan your week: change it\. Say a minute\n3\. Hi: skipped\./,
  );
  await assert.rejects(
    company.answerReview(
      { kind: "person", id: "u1" },
      { id, verdicts: [{ id: "1", verdict: "skip" }] },
    ),
    AlreadySettled,
  );
  await company.catchUp();
  await company.idle();
  assert.equal(turns.length, 1, "the Bot hears it once");
});

test("a request for the owner is answered by the owner only, and the answer's turn is the owner's", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes, turns } = fakeHermes();
  const theDesk = desk(hermes, now);
  const { id } = await theDesk.escalate("ada", { ...ESCALATION, for_owner: true });
  const member = { kind: "person", id: "u1" } as const;

  await assert.rejects(theDesk.answer(member, { id: String(id), choice: "1" }), OwnerOnly);
  assert.equal((await rowOf(String(id))).status, "pending", "a member's answer settles nothing");

  await theDesk.answer(member, { id: String(id), choice: "1" }, true);
  await theDesk.idle();
  assert.equal(turns.length, 1);
  assert.equal(turns[0]?.by, "person:u1", "the turn carries the person who answered");
  await assert.rejects(theDesk.reverse(member, { id: String(id), choice: "2" }), OwnerOnly);
});

test("a silence default starts the Bot's turn in nobody's name", async () => {
  const now = { at: Date.UTC(2026, 11, 1, 9) };
  const { hermes, turns } = fakeHermes();
  const theDesk = desk(hermes, now);
  await theDesk.escalate("ada", { ...ESCALATION, for_owner: true });
  theDesk.stop();
  now.at += 31 * 60_000;
  const after = desk(hermes, now);
  await after.start();
  await after.idle();
  assert.equal(turns.length, 1);
  assert.equal(turns[0]?.by, undefined);
});

test("the waiting list holds every pending decision, and a page counts each status beyond itself", async () => {
  const at = (ms: number) => new Date(ms);
  await store.db.insert(decision).values([
    ...Array.from({ length: 105 }, (_, index) => ({
      id: `wait-${index}`,
      kind: "escalation" as const,
      actorKind: "bot" as const,
      botId: "ada",
      title: index === 0 ? "Renew the hosting" : `Question ${index}`,
      status: "pending" as const,
      createdAt: at(1_000 + index),
    })),
    {
      id: "done",
      kind: "decision",
      actorKind: "bot",
      botId: "bora",
      title: "Renew the domain",
      status: "settled",
      settledAt: at(5_000),
      createdAt: at(4_000),
    },
  ]);

  const waiting = await listWaiting(store.db, null);
  assert.equal(waiting.decisions.length, 105);
  assert.equal(waiting.decisions[0]?.id, "wait-104", "newest first");

  const settled = await listDecisions(store.db, null, { status: "settled", limit: 1 });
  assert.deepEqual(
    settled.decisions.map((view) => view.id),
    ["done"],
  );
  assert.deepEqual(settled.counts, { pending: 105, settled: 1 });

  // A search narrows the counts; the status asked for does not.
  const found = await listDecisions(store.db, null, {
    query: "renew",
    status: "pending",
    limit: 30,
  });
  assert.deepEqual(
    found.decisions.map((view) => view.id),
    ["wait-0"],
  );
  assert.deepEqual(found.counts, { pending: 1, settled: 1 });
});

test("settled decisions run by when they were settled, and narrow to a time and a person", async () => {
  const at = (ms: number) => new Date(ms);
  const settled = (id: string, created: number, settledAt: number, by: string) => ({
    id,
    kind: "escalation" as const,
    actorKind: "bot" as const,
    botId: "ada",
    status: "settled" as const,
    settledByKind: by === "ada" ? ("bot" as const) : ("person" as const),
    settledBy: by,
    settledAt: at(settledAt),
    createdAt: at(created),
  });
  await store.db
    .insert(decision)
    .values([
      settled("old-answered-today", 1_000, 9_000, "u1"),
      settled("new-answered-before", 5_000, 6_000, "u1"),
      settled("bot-own", 7_000, 7_000, "ada"),
    ]);

  const history = await listDecisions(store.db, null, { status: "settled", limit: 2 });
  assert.deepEqual(
    history.decisions.map((view) => view.id),
    ["old-answered-today", "bot-own"],
    "an old question answered last leads the history",
  );
  const older = await listDecisions(store.db, null, {
    status: "settled",
    limit: 2,
    cursor: history.next ?? "",
  });
  assert.deepEqual(
    older.decisions.map((view) => view.id),
    ["new-answered-before"],
  );

  const mine = await listDecisions(store.db, null, {
    settledSince: 6_500,
    settledBy: "u1",
    limit: 10,
  });
  assert.deepEqual(
    mine.decisions.map((view) => view.id),
    ["old-answered-today"],
  );
  assert.deepEqual(mine.counts, { pending: 0, settled: 1 });
});
