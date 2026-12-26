import assert from "node:assert/strict";
import { test } from "node:test";

import { boardRoute } from "@novogent/db/schema/goals";
import { HermesApiError } from "@novogent/hermes";
import { call } from "@orpc/server";
import { z } from "zod";

import { testAccess, testPerson } from "../access/access.fixtures";
import { authorityOf, recordAuthority } from "../access/authority";
import { hubFor } from "../access/filters";
import { hubRouter } from "../routers/hub";
import { enrollmentFixture } from "./enrollment.fixtures";
import { readBoard } from "./hub";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

// A stand-in for Hermes's Kanban routes (plugins/kanban/dashboard/plugin_api.py): the board's
// columns, one card with its events, the active workers, a comment and a status change.

interface Card {
  id: string;
  title: string;
  assignee: string | null;
  status: string;
  block_kind: string | null;
  block_recurrences?: number;
  last_failure_error?: string;
}

function board(
  cards: Card[],
  events: Record<string, unknown[]> = {},
  worker = "bora",
  children: Record<string, string[]> = {},
) {
  const at = Math.ceil(Date.now() / 1000);
  const requests: { method: string; path: string; body?: unknown }[] = [];
  const api = {
    async request<T>(
      method: string,
      path: string,
      request: { body?: unknown; schema: z.ZodType<T> },
    ): Promise<T> {
      requests.push({ method, path, body: request.body });
      if (path === "/api/plugins/kanban/board")
        return request.schema.parse({
          columns: [{ name: "all", tasks: cards.map((task) => ({ ...task, created_at: at })) }],
        });
      if (path === "/api/plugins/kanban/workers/active")
        return request.schema.parse({
          workers: [
            {
              task_id: "t-run",
              task_title: "Write the pages",
              task_assignee: worker,
              profile: worker,
              started_at: at,
            },
          ],
        });
      const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
      const card = cards.find((each) => each.id === id);
      if (path.endsWith("/comments")) return request.schema.parse({ ok: true });
      if (path.endsWith("/unfollow")) return request.schema.parse({ ended: 0 });
      if (method === "PATCH" && card) {
        card.status = z.object({ status: z.string() }).parse(request.body).status;
        card.block_kind = null;
      }
      if (method === "GET" && !card) throw new HermesApiError("no such task", 404);
      return request.schema.parse({
        task: card ? { ...card, created_at: at } : null,
        events: (events[id] ?? []).map((event, index) => ({ id: index + 1, ...Object(event) })),
        comments: [],
        links: { parents: [], children: children[id] ?? [] },
        link_tasks: [],
      });
    },
  };
  return { api, requests, at };
}

const card = (
  id: string,
  status: string,
  kind: string | null,
  assignee: string | null = "ada",
) => ({
  id,
  title: `Card ${id}`,
  assignee,
  status,
  block_kind: kind,
});

test("the board names every blocked card with its kind and the reason of its latest block, and the work under way", async (t) => {
  const { db, installations } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  await bindTestProfiles(db, hub, ["default", "ada", "bora"]);
  const latest = Math.ceil(Date.now() / 1000) + 300;
  const { api, at } = board(
    [
      card("t-ask", "blocked", "needs_input"),
      card("t-wall", "blocked", "capability", null),
      card("t-flaky", "blocked", "transient"),
      card("t-stop", "blocked", null),
      card("t-ready", "ready", null),
    ],
    {
      "t-ask": [
        { kind: "blocked", payload: { reason: "Old question?" }, created_at: latest - 200 },
        { kind: "unblocked", payload: null, created_at: latest - 100 },
        { kind: "blocked", payload: { reason: "  Which cover?  " }, created_at: latest },
      ],
      "t-wall": [{ kind: "created", payload: null, created_at: latest - 300 }],
    },
  );
  hub.api.request = api.request;
  const ada = botIdOf(hub, "ada");
  const read = await readBoard({ db, installations, hermes: installations.resolve });
  assert.equal(read.boardRead, true);
  assert.deepEqual(read.blocked, [
    {
      id: "t-ask",
      title: "Card t-ask",
      botId: ada,
      kind: "needs_input",
      reason: "Which cover?",
      since: latest * 1000,
    },
    {
      id: "t-wall",
      title: "Card t-wall",
      botId: null,
      kind: "capability",
      reason: null,
      since: at * 1000,
    },
    {
      id: "t-flaky",
      title: "Card t-flaky",
      botId: ada,
      kind: "transient",
      reason: null,
      since: at * 1000,
    },
    {
      id: "t-stop",
      title: "Card t-stop",
      botId: ada,
      kind: "other",
      reason: null,
      since: at * 1000,
    },
  ]);
  assert.deepEqual(read.working, [
    {
      id: "t-run",
      title: "Write the pages",
      botId: botIdOf(hub, "bora"),
      startedAt: at * 1000,
    },
  ]);
});

test("a blocked card names the work that waits for it through every step, and leaves it out when a link cannot be read", async (t) => {
  const { db, installations } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  await bindTestProfiles(db, hub, ["default", "ada", "bora"]);
  const { api } = board(
    [
      card("t-first", "blocked", "needs_input"),
      card("t-second", "todo", null),
      card("t-third", "todo", null, "bora"),
      card("t-fourth", "todo", null, null),
      card("t-over", "done", null),
      card("t-lone", "blocked", "needs_input"),
      card("t-broken", "blocked", "needs_input"),
    ],
    {},
    "bora",
    {
      // The last one leads back to the first, which must not be counted or followed again.
      "t-first": ["t-second", "t-over"],
      "t-second": ["t-third", "t-fourth"],
      "t-third": ["t-fourth", "t-first"],
      "t-broken": ["t-missing"],
    },
  );
  hub.api.request = api.request;
  const read = await readBoard({ db, installations, hermes: installations.resolve });
  assert.deepEqual(
    read.blocked.map(({ id, later }) => [id, later?.map((each) => each.id)]),
    [
      ["t-first", ["t-second", "t-third", "t-fourth"]],
      ["t-lone", undefined],
      ["t-broken", undefined],
    ],
  );
  const seen = hubFor(testAccess([botIdOf(hub, "ada")]), read);
  const [first] = seen.blocked;
  assert.deepEqual(
    first?.later?.map((each) => each.id),
    ["t-second", "t-fourth"],
  );
  assert.equal(first?.laterHidden, 1);
});

test("an answer comments in the person's name and sends the card back; a card that moved or is gone is refused", async (t) => {
  const { db, installations, owner } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const moved = card("t-done", "blocked", null);
  const cards = [card("t-ask", "blocked", "needs_input"), moved, card("t-gone", "blocked", null)];
  const { api, requests } = board(cards);
  hub.api.request = api.request;
  const read = await call(hubRouter.board, undefined, { context });
  assert.equal(read.blocked.length, 3);
  moved.status = "done";
  cards.pop();
  const answer = (id: string, text: string, since?: number) =>
    call(hubRouter.answerCard, { id, text, ...(since ? { since } : {}) }, { context });
  const asked = read.blocked.find(({ id }) => id === "t-ask")?.since;
  assert.ok(asked);
  await assert.rejects(
    answer("t-ask", "The blue one.", asked - 1000),
    { code: "CARD_MOVED" },
    "an answer to an earlier question is not put on this one",
  );
  assert.ok(requests.every((each) => each.method === "GET"));
  assert.deepEqual(await answer("t-ask", "The blue one.", asked), { id: "t-ask" });
  const writes = requests.filter((each) => each.method !== "GET");
  assert.deepEqual(writes, [
    {
      method: "POST",
      path: "/api/plugins/kanban/tasks/t-ask/comments",
      body: { body: "The blue one.", author: owner.user.name },
    },
    { method: "PATCH", path: "/api/plugins/kanban/tasks/t-ask", body: { status: "ready" } },
  ]);
  await assert.rejects(answer("t-ask", "Again"), { code: "CARD_MOVED" });
  await assert.rejects(answer("t-done", "Late"), { code: "CARD_MOVED" });
  await assert.rejects(answer("t-gone", "Hello"), { code: "NOT_FOUND" });
  assert.equal(
    requests.filter((each) => each.method !== "GET").length,
    2,
    "a refused answer writes nothing",
  );
});

test("a card Hermes gave up on, one in a block loop and one held after a sign-in error wait with their reason, and go back when tried again", async (t) => {
  const { db, installations, owner } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const event = (kind: string, payload: unknown) => ({ kind, payload, created_at: 1_800_000_000 });
  const denied = "403 from the model service";
  const { api, requests } = board(
    [
      card("t-gave", "blocked", null),
      { ...card("t-loop", "triage", "capability"), block_recurrences: 2 },
      { ...card("t-held", "ready", null), last_failure_error: denied },
      card("t-unsorted", "triage", null),
      { ...card("t-cooling", "ready", null), last_failure_error: "429" },
    ],
    {
      "t-gave": [
        event("blocked", { reason: "An old question?" }),
        event("gave_up", { error: "The worker did not start" }),
      ],
      "t-loop": [event("block_loop_detected", { reason: "Needs the bank's code" })],
      "t-held": [event("respawn_guarded", { reason: "blocker_auth" })],
      "t-cooling": [event("respawn_guarded", { reason: "rate_limit_cooldown" })],
    },
  );
  hub.api.request = api.request;
  const read = await call(hubRouter.board, undefined, { context });
  assert.deepEqual(
    read.blocked.map(({ id, kind, reason }) => [id, kind, reason]),
    [
      ["t-gave", "failed", "The worker did not start"],
      ["t-loop", "loop", "Needs the bank's code"],
      ["t-held", "failed", denied],
    ],
  );
  const answer = (id: string, text: string) =>
    call(hubRouter.answerCard, { id, text }, { context });
  await assert.rejects(answer("t-loop", " "), { code: "BAD_REQUEST" });
  await assert.rejects(answer("t-cooling", "Go"), { code: "CARD_MOVED" });
  requests.length = 0;
  await answer("t-gave", "");
  await answer("t-held", "");
  const path = (id: string) => `/api/plugins/kanban/tasks/${id}`;
  assert.deepEqual(
    requests
      .filter(({ method }) => method === "PATCH")
      .map(({ path: to, body }) => [to, z.object({ status: z.string() }).parse(body).status]),
    [
      [path("t-gave"), "ready"],
      [path("t-held"), "scheduled"],
      [path("t-held"), "ready"],
    ],
  );
});

test("an owner's answer leaves a card with the person it ran for, and one whose person lost the Bot stays", async (t) => {
  const { db, installations, owner } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  await bindTestProfiles(db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  await testPerson(db, "member", { on: [ada] });
  await testPerson(db, "left");
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const created_at = Math.ceil(Date.now() / 1000);
  const failed = (id: string) => ({ ...card(id, "blocked", null), created_at });
  const { api, requests } = board([failed("t-again"), failed("t-words"), failed("t-left")], {
    "t-again": [{ kind: "gave_up", payload: { error: "Stopped" }, created_at: 1_800_000_000 }],
  });
  hub.api.request = api.request;
  await call(hubRouter.board, undefined, { context });
  const runsFor = (cardId: string) => authorityOf(db, { kind: "card", cardId });
  for (const [cardId, person] of [
    ["t-again", "member"],
    ["t-words", "member"],
    ["t-left", "left"],
  ] as const)
    await recordAuthority(db, { kind: "card", cardId }, person);
  const answer = (id: string, text: string) =>
    call(hubRouter.answerCard, { id, text }, { context });
  await answer("t-again", "");
  assert.equal(await runsFor("t-again"), "member");
  await answer("t-words", "The blue one.");
  assert.equal(await runsFor("t-words"), "member", "an owner's words lend no owner's rights");
  requests.length = 0;
  await assert.rejects(answer("t-left", "Go on."), { code: "CARD_WITHDRAWN", status: 409 });
  assert.equal(await runsFor("t-left"), "left");
  assert.ok(requests.every(({ method }) => method === "GET"));
});

test("the Hub keeps namesake cards and workers distinct and answers on a surviving home", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const link = connect();
  await installations.attachRemote(link);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const fixture = () => board([card("t-ask", "blocked", "needs_input", "default")], {}, "default");
  const local = fixture();
  const remote = fixture();
  first.api.request = local.api.request;
  second.api.request = remote.api.request;
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const read = () => call(hubRouter.board, undefined, { context });
  const healthy = await read();
  assert.equal(healthy.boardRead, true);
  assert.equal(healthy.blocked.length, 2);
  assert.equal(healthy.working.length, 2);
  const ask = healthy.blocked.find((row) => row.botId === b.id);
  const work = healthy.working.find((row) => row.botId === b.id);
  assert.ok(ask && work && ask.id !== work.id);
  assert.match(ask.id, /^c~/);
  assert.match(work.id, /^c~/);
  assert.equal(healthy.blocked.find((row) => row.botId === a.id)?.id, "t-ask");
  assert.equal(healthy.working.find((row) => row.botId === a.id)?.id, "t-run");

  second.api.request = async (method, path, input) => {
    if (path.endsWith("/workers/active")) throw new Error("Missing workers");
    return remote.api.request(method, path, input);
  };
  const partial = await read();
  assert.equal(partial.boardRead, false);
  assert.deepEqual(partial.blocked, healthy.blocked);
  assert.deepEqual(
    partial.working.map((row) => row.botId),
    [a.id],
  );
  second.api.request = remote.api.request;

  const offline = {
    context: {
      ...context,
      hermes: async () => {
        throw new Error("Primary unavailable");
      },
    },
  };
  assert.deepEqual(await call(hubRouter.board, undefined, offline), {
    boardRead: false,
    blocked: [ask],
    working: [work],
  });
  const answer = { id: ask.id, text: "Approved" };
  assert.deepEqual(await call(hubRouter.answerCard, answer, offline), { id: ask.id });
  assert.deepEqual(
    remote.requests.filter(({ method }) => method !== "GET"),
    [
      {
        method: "POST",
        path: "/api/plugins/kanban/tasks/t-ask/comments",
        body: { body: answer.text, author: owner.user.name },
      },
      { method: "PATCH", path: "/api/plugins/kanban/tasks/t-ask", body: { status: "ready" } },
    ],
  );
  link.close();
  const remaining = await read();
  assert.equal(remaining.boardRead, false);
  assert.deepEqual(
    remaining.blocked.map((row) => row.botId),
    [a.id],
  );
  assert.deepEqual(
    remaining.working.map((row) => row.botId),
    [a.id],
  );
  await assert.rejects(call(hubRouter.answerCard, answer, { context }), {
    code: "SERVICE_UNAVAILABLE",
  });
  assert.deepEqual(
    local.requests.filter(({ method }) => method !== "GET"),
    [],
  );
});

test("the Hub hides previous and staged copies and refuses answers during a handoff", async (t) => {
  const { db, owner, installations, connect, roster, primary, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const installationId = await installations.attachRemote(connect());
  const [, target] = await roster();
  assert.ok(target);
  const operation = "handoff";
  await db.insert(boardRoute).values({
    id: "t-ask",
    installationId: primary.id,
    cardId: "t-ask",
    previous: [{ installationId, cardId: "t-old" }],
    handoff: { operation, installationId, botId: target.id, status: "blocked", stagedId: "t-run" },
  });
  const local = board([card("t-ask", "blocked", null, "default")], {}, "default");
  const pending = { ...card("t-new", "blocked", null), idempotency_key: operation };
  const remote = board([card("t-old", "blocked", null), pending], {}, "default");
  first.api.request = local.api.request;
  second.api.request = remote.api.request;
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const read = await call(hubRouter.board, undefined, { context });
  assert.equal(read.boardRead, true);
  assert.deepEqual(
    read.blocked.map((row) => row.id),
    ["t-ask"],
  );
  assert.deepEqual(
    read.working.map((row) => row.id),
    ["t-run"],
  );
  await assert.rejects(call(hubRouter.answerCard, { id: "t-ask", text: "Wait" }, { context }), {
    code: "CARD_MOVED",
  });
  assert.ok([...local.requests, ...remote.requests].every(({ method }) => method === "GET"));
});
