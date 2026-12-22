import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { HermesApiError, learning } from "@novogent/hermes";
import { call } from "@orpc/server";

import { memoryRouter } from "../routers/memory";
import { runMemoryAction } from "./ability-dispatch";
import { enrollmentFixture } from "./enrollment.fixtures";
import { executeMemory, memoryAction, memoryResult } from "./memory-actions";

const entry = "memory:memory:0:0123456789ab";
const write = { id: "0123abcd", kind: "memory", apply: true } as const;

test("memory commands cannot select a profile, configure another service or request transcripts", () => {
  for (const action of [
    { op: "list", profile: "ada" },
    { op: "forgetAll", botId: "other" },
    { op: "edit", id: "skill:name", text: "Other" },
    { op: "edit", id: entry, text: "   " },
    { op: "setLearning", change: { provider: "other" } },
    { op: "answerWrite", ...write, id: "../other" },
    { op: "sessions", full: true },
  ])
    assert.equal(memoryAction.safeParse(action).success, false);
  assert.equal(
    memoryResult.safeParse({
      op: "sessions",
      sessions: [{ id: "s1", preview: "private" }],
    }).success,
    false,
  );
});

test("session lists return only review metadata for the selected Bot", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const [first, other] = await roster();
  assert.ok(first && other && first.id !== other.id);
  const primary = await installations.resolve();
  const context = { db, installations, hermes: installations.resolve };
  const row = { id: "s1", last_active: 100, source: "api", message_count: 7 };
  for (const [hub, title] of [
    [primary, "First"],
    [second, "Second"],
  ] as const) {
    hub.api.request = async (method, path, input) => {
      assert.equal(method, "GET");
      assert.equal(path, "/api/sessions");
      assert.equal(input.profile, "default");
      assert.deepEqual(input.query, { order: "recent", limit: 100, exclude_sources: "cron" });
      return input.schema.parse({
        sessions: [
          { ...row, title, profile: "default", preview: "private", messages: ["private"] },
        ],
      });
    };
  }
  for (const [bot, title] of [
    [first, "First"],
    [other, "Second"],
  ] as const) {
    assert.deepEqual(await runMemoryAction(context, bot.id, { op: "sessions" }), {
      op: "sessions",
      sessions: [{ ...row, title }],
    });
  }
  second.api.request = async (_method, _path, input) =>
    input.schema.parse({ sessions: [{ ...row, profile: "other" }] });
  await assert.rejects(executeMemory(second, "default", { op: "sessions" }), { code: "NOT_FOUND" });
});

test("where a session comes from is asked of the Bot's own home, by its whole id", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const [first, other] = await roster();
  assert.ok(first && other);
  const context = { db, installations, hermes: installations.resolve };
  for (const [hub, source] of [
    [await installations.resolve(), "bot_room"],
    [second, "telegram"],
  ] as const)
    hub.api.request = async (_method, path, input) => {
      assert.equal(input.profile, "default");
      // Hermes answers a beginning of the id as well.
      if (!path.startsWith("/api/sessions/s1")) throw new HermesApiError("Session not found", 404);
      return input.schema.parse({ id: "s1-long", source, title: "Private" });
    };
  const ask = async (botId: string, session: string) =>
    runMemoryAction(context, botId, { op: "sessionSource", session });
  assert.deepEqual(await ask(first.id, "s1-long"), { op: "sessionSource", source: "bot_room" });
  assert.deepEqual(await ask(other.id, "s1-long"), { op: "sessionSource", source: "telegram" });
  for (const unknown of ["s1", "s2"])
    assert.deepEqual(await ask(other.id, unknown), { op: "sessionSource", source: null });
});

test("a companion's built-in notes, learning and pending write decisions belong only to its Bot", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const home = await installations.attachRemote(connect());
  const [, bot] = await roster();
  assert.ok(bot);
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const target = { botId: bot.id };
  const primary = await installations.resolve();
  let primaryRequests = 0;
  primary.api.request = async () => {
    primaryRequests++;
    throw new Error("Wrong home");
  };
  const root = await mkdtemp(join(tmpdir(), "novogent-memory-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  second.install.home = root;
  const folder = join(root, "pending", "memory");
  await mkdir(folder, { recursive: true });
  const pending = join(folder, write.id + ".json");
  await writeFile(pending, JSON.stringify({ id: write.id, action: "add", summary: "Review" }));
  let approval = false;
  second.api.request = async (method, path, input) => {
    assert.equal(input.profile, "default");
    switch (path) {
      case "/api/learning/graph":
        return input.schema.parse({
          nodes: [],
          memory: [{ source: "memory", body: "Second", fingerprint: "0123456789ab" }],
        });
      case "/api/config":
        if (method === "PUT") {
          assert.deepEqual(input.body, { config: { memory: { write_approval: true } } });
          approval = true;
          return input.schema.parse({ ok: true });
        }
        return input.schema.parse({ memory: { write_approval: approval } });
      case "/api/learning/node":
        if (method === "PUT") {
          assert.deepEqual(input.body, { id: entry, content: "Edit" });
          throw new HermesApiError("refused", 400, {
            detail: "Replacement would put memory at 200%",
          });
        }
        assert.equal(method, "DELETE");
        throw new HermesApiError("refused", 400, { detail: "memory node is stale" });
      default:
        throw new Error("Unexpected memory request");
    }
  };

  const notes = await call(memoryRouter.list, target, { context });
  assert.deepEqual(notes.entries, [{ id: entry, kind: "work", text: "Second" }]);
  await assert.rejects(
    call(memoryRouter.edit, { ...target, id: entry, text: " Edit " }, { context }),
    { code: "MEMORY_FULL" },
  );
  await assert.rejects(call(memoryRouter.forget, { ...target, id: entry }, { context }), {
    code: "MEMORY_CHANGED",
  });
  const settings = await call(
    memoryRouter.setLearning,
    { ...target, change: { askMemory: true } },
    { context },
  );
  assert.equal(settings.askMemory, true);
  const review = await call(memoryRouter.learning, target, { context });
  assert.deepEqual(review.settings, settings);
  assert.deepEqual(
    review.pending.map(({ id }) => id),
    [write.id],
  );

  const selected = second.bot("default");
  const answer = () => call(memoryRouter.answerWrite, { ...target, ...write }, { context });
  selected.dispatchCommand = async () => {
    throw new learning.PendingWriteBusy("private");
  };
  await assert.rejects(answer(), { code: "BOT_BUSY" });
  selected.dispatchCommand = async () => {
    throw new learning.PendingWriteRefused("private");
  };
  await assert.rejects(answer(), { code: "WRITE_REFUSED" });
  selected.dispatchCommand = async (name, arg) => {
    assert.deepEqual([name, arg], ["memory", "approve " + write.id]);
    await rm(pending);
    return { type: "send", message: "Done" };
  };
  assert.deepEqual(await answer(), { answered: true });
  await installations.disconnect(home);
  await assert.rejects(call(memoryRouter.forgetAll, target, { context }), {
    code: "SERVICE_UNAVAILABLE",
  });
  assert.equal(primaryRequests, 0);
});
