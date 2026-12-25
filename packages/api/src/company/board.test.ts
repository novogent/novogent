import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { workHold } from "@novogent/db/schema/waiting";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { testAccess, testGrant, testPerson } from "../access/access.fixtures";
import { authorityOf, recordAuthority } from "../access/authority";
import { boardFor } from "../access/filters";
import { BindingError } from "./bindings";
import { CardGone, CardRefused } from "./board";
import {
  assignCard,
  commentCard,
  createCompanyCard,
  editCard,
  moveCard,
  companyBoard,
  companyCard,
  linksFor,
} from "./company-board";
import { budgetHermes } from "./budget";
import { goalHermes } from "./goals";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import type { BotCaller } from "../context";
import { requireCard, turnCaller } from "./origin";
import { stopWithdrawn } from "./standing-work";

// A stand-in for Hermes's Kanban routes (plugins/kanban/dashboard/plugin_api.py): the board, one
// card's detail, a create, a patch, a comment and the dispatch nudge, with the refusals Hermes
// gives for a card it lacks (404) and a move it does not allow (409).

interface Card {
  id: string;
  title: string;
  body: string | null;
  assignee: string | null;
  status: string;
  goal_mode: boolean;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
  latest_summary: string | null;
  result: string | null;
  comment_count: number;
  progress: { done: number; total: number } | null;
}

const card = (id: string, status: string, assignee: string | null = "ada"): Card => ({
  id,
  title: `Card ${id}`,
  body: "Do the thing",
  assignee,
  status,
  goal_mode: false,
  created_at: 1_800_000_000,
  started_at: null,
  completed_at: null,
  latest_summary: null,
  result: null,
  comment_count: 0,
  progress: null,
});

async function hermes(t: TestContext, cards: Card[], options: { refuse?: boolean } = {}) {
  const requests: { method: string; path: string; body?: unknown }[] = [];
  const comments: { id: number; author: string; body: string; created_at: number }[] = [];
  const api = {
    async request<T>(
      method: string,
      path: string,
      request: { body?: unknown; schema: z.ZodType<T> },
    ): Promise<T> {
      requests.push({ method, path, body: request.body });
      if (path === "/api/plugins/kanban/board") {
        // Hermes buckets a status outside its workflow into `todo` itself.
        const names = ["triage", "todo", "ready", "running", "blocked", "done"];
        const column = (status: string) => (names.includes(status) ? status : "todo");
        return request.schema.parse({
          columns: names.map((name) => ({
            name,
            tasks: cards.filter((each) => column(each.status) === name),
          })),
          assignees: ["ada", "bora"],
        });
      }
      if (path === "/api/plugins/kanban/dispatch") return request.schema.parse({ spawned: 1 });
      if (method === "POST" && path === "/api/plugins/kanban/tasks") {
        const body = z
          .object({ title: z.string(), body: z.string(), assignee: z.string().optional() })
          .parse(request.body);
        const made = {
          ...card(`t-${cards.length + 1}`, body.assignee ? "ready" : "todo", body.assignee ?? null),
          title: body.title,
          body: body.body,
        };
        cards.push(made);
        return request.schema.parse({ task: made });
      }
      if (path.endsWith("/unfollow")) return request.schema.parse({ ended: 1 });
      const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
      const found = cards.find((each) => each.id === id);
      if (!found) throw new HermesApiError("no such task", 404);
      if (path.endsWith("/comments")) {
        const body = z.object({ body: z.string(), author: z.string() }).parse(request.body);
        comments.push({ id: comments.length + 1, ...body, created_at: 1_800_000_100 });
        found.comment_count += 1;
        return request.schema.parse({ ok: true });
      }
      if (method === "PATCH") {
        if (options.refuse) throw new HermesApiError("blocked by parent", 409);
        const patch = z
          .object({
            status: z.string().optional(),
            assignee: z.string().optional(),
            result: z.string().nullable().optional(),
          })
          .parse(request.body);
        if (patch.status) found.status = patch.status;
        if (patch.result !== undefined) found.result = patch.result;
        if (patch.assignee !== undefined) found.assignee = patch.assignee || null;
        return request.schema.parse({ task: found });
      }
      return request.schema.parse({
        task: found,
        comments,
        events: [
          { id: 1, kind: "created", payload: null, created_at: 1_800_000_000 },
          { id: 2, kind: "assigned", payload: { assignee: "ada" }, created_at: 1_800_000_001 },
          { id: 3, kind: "heartbeat", payload: null, created_at: 1_800_000_002 },
          { id: 4, kind: "spawned", payload: { pid: 42 }, created_at: 1_800_000_003 },
          {
            id: 5,
            kind: "blocked",
            payload: { reason: "Which cover?" },
            created_at: 1_800_000_004,
          },
          { id: 6, kind: "gave_up", payload: null, created_at: 1_800_000_005 },
          ...[7, 8].map((id) => ({
            id,
            kind: "respawn_guarded",
            payload: { reason: "rate_limit_cooldown" },
            created_at: 1_800_000_000 + id,
          })),
        ],
        links: { parents: ["t-up"], children: ["t-part"] },
        link_tasks: [
          { id: "t-up", title: "Pick the cover", status: "done" },
          { id: "t-part", title: "Write chapter one", status: "todo" },
        ],
      });
    },
  };
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  hub.api.request = api.request;
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  return { hub, requests, cards, db: store.db, source: { db: store.db, hermes: async () => hub } };
}

const dispatches = (requests: { path: string }[]) =>
  requests.filter((each) => each.path === "/api/plugins/kanban/dispatch").length;

test("an absent assignee cannot hide other cards or hand an old card to a namesake", async (t) => {
  const { hub, source } = await hermes(t, [
    card("t-1", "running", "missing"),
    { ...card("t-2", "running", "ada"), created_at: 1 },
    card("t-3", "running", "bora"),
  ]);
  const board = await companyBoard(source);
  assert.deepEqual(
    board.columns.flatMap(({ cards }) => cards.map(({ botId }) => botId)),
    [null, null, botIdOf(hub, "bora")],
  );
});

test("board writes refuse a raw profile or an unbound Bot before contacting Hermes", async (t) => {
  const { source, requests } = await hermes(t, []);
  await assert.rejects(assignCard(source, { id: "t-1", botId: "ada" }, null), BindingError);
  await assert.rejects(
    createCompanyCard(
      source,
      {
        title: "Write",
        body: "",
        botId: `b~${"0".repeat(32)}`,
        goalMode: false,
      },
      null,
    ),
    BindingError,
  );
  assert.deepEqual(requests, []);
});

test("a card's worker acts for the person who gave it, and only while the card is that Bot's", async (t) => {
  const { hub, source, cards, db } = await hermes(t, []);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await testPerson(db, "mert", { on: [ada, bora] });
  await testPerson(db, "olga", { on: [ada] });
  const given = await createCompanyCard(
    source,
    { botId: ada, title: "Count", body: "Orders", goalMode: false },
    "mert",
  );
  const worker = (botId: string) =>
    turnCaller(
      { ...source, trustedOrigins: [] },
      botId,
      { session: "worker", turn: "t1", run: { kind: "card", id: cards[0]?.id ?? "" } },
      async () => null,
    );
  assert.deepEqual(await worker(ada), { profile: ada, person: null, work: { userId: "mert" } });
  assert.deepEqual(await worker(bora), { profile: bora, person: null }, "another Bot's card");

  // Whoever rewrites the card stands behind it from then on.
  await editCard(source, { id: given.id, body: "Every order" }, "olga");
  assert.deepEqual((await worker(ada)).work, { userId: "olga" });
  await assignCard(source, { id: given.id, botId: bora }, "mert");
  assert.deepEqual((await worker(bora)).work, { userId: "mert" });
  assert.equal((await worker(ada)).work, undefined);
});

test("a person's turn takes over another person's card it steers, and a run or nobody's turn may not", async (t) => {
  const { hub, source, cards, db } = await hermes(t, []);
  const ada = botIdOf(hub, "ada");
  await testPerson(db, "mert", { on: [ada] });
  const olga = await testPerson(db, "olga", { on: [ada] });
  const input = { botId: ada, title: "Count", body: "Orders", goalMode: false };
  const { id } = await createCompanyCard(source, input, "mert");
  const native = cards[0]?.id ?? assert.fail("No card was made.");
  const steer = (caller: Omit<BotCaller, "profile">, as: "use" | "steer" = "steer") =>
    requireCard({ ...source, trustedOrigins: [] }, { profile: ada, ...caller }, native, as);
  const behind = () => authorityOf(db, { kind: "card", cardId: id });
  const run = { person: null, work: { userId: "olga" } };

  await assert.rejects(steer(run), /Another person asked for card/);
  assert.equal(await steer(run, "use"), id, "reading what the person may see stays open");
  await assert.rejects(steer({ person: null }, "use"), /Nobody's request stands behind/);
  assert.equal(await behind(), "mert");
  assert.equal(await steer({ person: null, work: { userId: "mert" } }), id, "its own person's run");

  await steer({ person: olga.user });
  assert.equal(await behind(), "olga");
});

test("a card that goes on for somebody else tells the chats that followed it nothing more", async (t) => {
  const { hub, source, requests, db } = await hermes(t, []);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await testPerson(db, "mert", { on: [ada] });
  await testPerson(db, "olga", { owner: true, on: [ada, bora] });
  const input = { botId: ada, title: "Count", body: "Orders", goalMode: false };
  const { id } = await createCompanyCard(source, input, "mert");
  const ended = () => requests.filter(({ path }) => path.endsWith("/unfollow")).length;
  await commentCard(source, { id, text: "Count them twice" }, "Mert", "mert");
  assert.equal(ended(), 0, "the same person goes on");
  await assignCard(source, { id, botId: bora }, "olga");
  assert.equal(ended(), 1);
  const at = requests.findIndex(({ path }) => path.endsWith("/unfollow"));
  assert.equal(
    requests.slice(0, at).some(({ method }) => method === "PATCH"),
    false,
  );
  await editCard(source, { id, body: "All" }, "olga");
  assert.equal(ended(), 1);
});

test("a card taken off its Bot stays with who could see it, and one whose Bot is gone goes to the owner", async (t) => {
  const { hub, source, cards } = await hermes(t, [card("t-1", "done"), card("t-2", "todo", null)]);
  const ada = botIdOf(hub, "ada");
  const seen = async (bots: string[], owner = false) => {
    const access = testAccess(bots, owner);
    return boardFor(access, await companyBoard(source))
      .columns.flatMap((column) => column.cards)
      .map(({ id }) => id)
      .sort();
  };
  await assignCard(source, { id: "t-1", botId: null }, "mert");
  assert.equal((await companyCard(source, "t-1")).leftBy, ada);
  assert.deepEqual(await seen([ada]), ["t-1", "t-2"]);
  assert.deepEqual(await seen([]), ["t-2"], "only a card no Bot ever held is for everyone");
  cards.push(card("t-3", "ready", "gone"));
  assert.deepEqual(await seen([ada]), ["t-1", "t-2"]);
  assert.deepEqual(await seen([ada], true), ["t-1", "t-2", "t-3"]);
});

test("work whose person lost the right to give it is parked, and only somebody with it goes on", async (t) => {
  const { hub, source, cards, requests, db } = await hermes(t, []);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await testPerson(db, "mert", { on: [ada, bora] });
  await testPerson(db, "olga", { on: [ada, bora] });
  const give = (title: string, botId: string, by: string) =>
    createCompanyCard(source, { botId, title, body: "", goalMode: false }, by);
  const [queued, kept, hers] = [
    await give("Queued", ada, "mert"),
    await give("Kept", bora, "mert"),
    await give("Hers", ada, "olga"),
  ];
  const statusOf = (id: string) => cards.find((each) => each.id === id)?.status;
  await stopWithdrawn(source);
  assert.deepEqual(
    [queued, kept, hers].map(({ id }) => statusOf(id)),
    ["ready", "ready", "ready"],
  );
  await testGrant(db, "mert", ada, "message");
  await stopWithdrawn(source);
  assert.deepEqual(
    [queued, kept, hers].map(({ id }) => statusOf(id)),
    ["scheduled", "ready", "ready"],
  );
  assert.ok(requests.some(({ path }) => path.endsWith(`/cards/${queued.id}/unfollow`)));
  // A budget that lifts later, and the right given back, both leave it parked.
  await budgetHermes(source).release(ada, queued.id);
  assert.equal(statusOf(queued.id), "scheduled");
  await testGrant(db, "mert", ada, "message", "assign");
  await stopWithdrawn(source);
  assert.equal(statusOf(queued.id), "scheduled");
  await moveCard(source, { id: queued.id, to: "ready" }, "Olga", "olga");
  assert.equal(statusOf(queued.id), "ready");
  assert.equal(await authorityOf(db, { kind: "card", cardId: queued.id }), "olga");
});

test("a routine that waits is not switched on again once its person lost the right", async (t) => {
  const { hub, source, db } = await hermes(t, []);
  const ada = botIdOf(hub, "ada");
  await testPerson(db, "mert", { on: [ada] });
  await testPerson(db, "olga", { on: [ada] });
  await recordAuthority(db, { kind: "routine", botId: ada, routineId: "r1" }, "mert");
  const place = { botId: ada, kind: "routine", workId: "r1" } as const;
  await db.insert(workHold).values({ ...place, cause: "limit", at: new Date() });
  // This Hermes has no routines, so each look ends with an error of its own.
  await stopWithdrawn(source).catch(() => undefined);
  assert.equal((await db.select().from(workHold)).length, 1);
  await testGrant(db, "mert", ada, "message");
  await stopWithdrawn(source).catch(() => undefined);
  assert.deepEqual(await db.select().from(workHold), []);
});

test("a goal hands work to the same Bot whose budget can park it", async (t) => {
  const { hub, cards, db } = await hermes(t, []);
  const assignee = botIdOf(hub, "bora");
  const goals = goalHermes({ db, hermes: async () => hub });
  const budget = budgetHermes({ db, hermes: async () => hub });
  assert.ok((await goals.bots()).includes(assignee));
  assert.ok((await budget.bots()).includes(assignee));
  const work = await goals.createCard({
    title: "Draft",
    body: "Write",
    assignee,
    goalMode: true,
    askedBy: null,
  });
  assert.equal(cards[0]?.assignee, "bora");
  assert.deepEqual(await goals.cards(), [{ id: work.id, status: "ready" }]);
  assert.deepEqual(await budget.waitingCards(assignee), [work.id]);
  assert.deepEqual(await budget.waitingCards(botIdOf(hub, "ada")), []);
});

test("the board lists every column in workflow order, and a status Hermes adds later lands in to do", async (t) => {
  const { hub, source } = await hermes(t, [
    { ...card("t-1", "running"), latest_summary: "  Half done  ", started_at: 1_800_000_010 },
    card("t-2", "someday"),
    { ...card("t-3", "done"), completed_at: 1_800_000_020, progress: { done: 2, total: 2 } },
    { ...card("t-4", "scheduled"), latest_summary: "SCHEDULED_UNTIL=2026-12-24T08:00:00.000Z" },
  ]);
  const board = await companyBoard(source);
  assert.deepEqual(
    board.columns.map((column) => column.status),
    ["triage", "todo", "scheduled", "ready", "running", "blocked", "review", "done"],
  );
  const running = board.columns.find((column) => column.status === "running")?.cards[0];
  assert.equal(running?.summary, "Half done");
  const parked = board.columns.find((column) => column.status === "scheduled")?.cards[0];
  assert.equal(parked?.id, "t-4");
  assert.equal(parked?.summary, null);
  assert.equal(running?.startedAt, 1_800_000_010_000);
  assert.equal(running?.botId, botIdOf(hub, "ada"));
  const done = board.columns.find((column) => column.status === "done")?.cards[0];
  assert.deepEqual(done?.progress, { done: 2, total: 2 });
  assert.equal(done?.completedAt, 1_800_000_020_000);
  const later = board.columns.find((column) => column.status === "todo")?.cards[0];
  assert.deepEqual([later?.id, later?.status], ["t-2", "todo"]);
});

test("a card's links leave out the cards of a Bot the reader may not give work", async (t) => {
  const { hub, source } = await hermes(t, [
    card("t-1", "ready", "ada"),
    card("t-up", "done", "bora"),
    card("t-part", "todo", "ada"),
  ]);
  const view = await companyCard(source, "t-1");
  const seen = async (...bots: string[]) => {
    const access = testAccess(bots.map((name) => botIdOf(hub, name)));
    return (await linksFor({ ...source, access }, view)).links.map(({ id }) => id);
  };
  assert.deepEqual(await seen("ada"), ["t-part"]);
  assert.deepEqual(await seen("ada", "bora"), ["t-up", "t-part"]);
});

test("a card's page names its history in the board's words and leaves Hermes's bookkeeping out", async (t) => {
  const { hub, source } = await hermes(t, [{ ...card("t-1", "done"), result: "Wrote it" }]);
  const view = await companyCard(source, "t-1");
  assert.deepEqual(
    view.history.map((event) => [event.kind, event.detail]),
    [
      ["created", null],
      ["assigned", botIdOf(hub, "ada")],
      ["started", null],
      ["blocked", "Which cover?"],
      ["gaveUp", null],
      ["held", "limit"],
    ],
  );
  assert.equal(view.result, "Wrote it");
  assert.deepEqual(
    view.links.map((link) => [link.id, link.relation]),
    [
      ["t-up", "waitsOn"],
      ["t-part", "splitInto"],
    ],
  );
  await assert.rejects(companyCard(source, "t-gone"), CardGone);
  await assert.rejects(companyCard(source, "not a card id"), CardGone);
});

test("a card for a Bot starts at once, and a card on nobody waits without a nudge", async (t) => {
  const { hub, source, requests } = await hermes(t, []);
  const forBot = await createCompanyCard(
    source,
    {
      title: "Write the launch post",
      body: "Two paragraphs",
      botId: botIdOf(hub, "bora"),
      goalMode: true,
    },
    null,
  );
  assert.equal(forBot.status, "ready");
  assert.equal(forBot.botId, botIdOf(hub, "bora"));
  assert.equal(dispatches(requests), 1);
  const create = requests.find((each) => each.method === "POST" && each.path.endsWith("/tasks"));
  assert.deepEqual(create?.body, {
    title: "Write the launch post",
    body: "Two paragraphs",
    assignee: "bora",
    goal_mode: true,
  });

  const onNobody = await createCompanyCard(
    source,
    {
      title: "Someday",
      body: "",
      botId: null,
      goalMode: false,
    },
    null,
  );
  assert.equal(onNobody.status, "todo");
  assert.equal(onNobody.botId, null);
  assert.equal(dispatches(requests), 1);
});

test("moving to ready or giving a ready card to a Bot nudges the dispatcher; a refused move is named", async (t) => {
  const { hub, source, requests } = await hermes(t, [
    card("t-1", "todo"),
    card("t-2", "ready", null),
  ]);
  const moved = await moveCard(source, { id: "t-1", to: "ready" }, "Musa", null);
  assert.equal(moved.status, "ready");
  assert.equal(dispatches(requests), 1);
  const waits = { id: "t-1", to: "blocked", reason: "Waiting for the logo" } as const;
  await moveCard(source, waits, "Musa", null);
  assert.deepEqual(requests.findLast((each) => each.method === "PATCH")?.body, {
    status: "blocked",
    block_reason: "Waiting for the logo",
  });
  assert.equal(dispatches(requests), 1);

  const given = await assignCard(source, { id: "t-2", botId: botIdOf(hub, "bora") }, null);
  assert.equal(given.botId, botIdOf(hub, "bora"));
  assert.deepEqual(requests.findLast((each) => each.method === "PATCH")?.body, {
    assignee: "bora",
  });
  assert.equal(dispatches(requests), 2);
  await assignCard(source, { id: "t-2", botId: null }, null);
  assert.deepEqual(requests.findLast((each) => each.method === "PATCH")?.body, { assignee: "" });

  await assert.rejects(moveCard(source, { id: "t-gone", to: "done" }, "Musa", null), CardGone);
  const refusing = await hermes(t, [card("t-1", "todo")], { refuse: true });
  await assert.rejects(
    moveCard(refusing.source, { id: "t-1", to: "ready" }, "Musa", null),
    CardRefused,
  );
});

test("Hermes sees a card up next before a person completes it, and the Bot's result stays unless the person writes one", async (t) => {
  const { source, requests } = await hermes(t, [
    { ...card("t-1", "archived"), result: "Wrote it" },
    card("t-2", "running"),
    card("t-3", "done"),
  ]);
  const patches = () => requests.filter((each) => each.method === "PATCH").map((each) => each.body);

  const restored = await moveCard(source, { id: "t-1", to: "done" }, "Musa", null);
  assert.deepEqual(patches(), [
    { status: "ready" },
    { status: "done", result: "Wrote it", summary: "Marked done on the board by Musa." },
  ]);
  assert.deepEqual([restored.status, restored.result], ["done", "Wrote it"]);
  assert.equal(dispatches(requests), 0);

  await moveCard(source, { id: "t-2", to: "done", reason: "  Sent it myself  " }, "Musa", null);
  assert.deepEqual(patches().at(-1), {
    status: "done",
    result: "Sent it myself",
    summary: "Marked done on the board by Musa.",
  });

  const later = { id: "t-3", to: "scheduled", reason: "After the launch" } as const;
  await moveCard(source, later, "Musa", null);
  assert.deepEqual(patches().slice(-2), [
    { status: "todo" },
    { status: "scheduled", block_reason: "After the launch" },
  ]);
});

test("a comment goes in under the person's name and shows on the card", async (t) => {
  const { source, requests } = await hermes(t, [card("t-1", "running")]);
  const view = await commentCard(source, { id: "t-1", text: "Use the blue cover" }, "Musa", "musa");
  assert.deepEqual(requests.find((each) => each.path.endsWith("/comments"))?.body, {
    body: "Use the blue cover",
    author: "Musa",
  });
  assert.equal(view.commentCount, 1);
  assert.deepEqual(
    view.comments.map((each) => [each.author, each.text]),
    [["Musa", "Use the blue cover"]],
  );
});
