import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub, type HermesApi } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { testPerson } from "../access/access.fixtures";
import { authorityOf } from "../access/authority";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// A card's priority, date, waits and files through the procedures a screen calls, against a
// stand-in for Hermes's Kanban routes that keeps them as Hermes does.

const BASE = "/api/plugins/kanban";
const AT = 1_800_000_000;

interface Row {
  id: string;
  title: string;
  body: string;
  status: string;
  assignee: string | null;
  priority: number;
  goal_mode: boolean;
  created_at: number;
  scheduled_until?: number | null;
}
interface Kept {
  id: number;
  card: string;
  filename: string;
  content_type: string;
  size: number;
  uploaded_by: string;
  created_at: number;
  bytes: Uint8Array;
}

async function board(t: TestContext) {
  const rows: Row[] = [];
  const links: { parent: string; child: string }[] = [];
  const events: { card: string; id: number; kind: string; payload: unknown; created_at: number }[] =
    [];
  const files: Kept[] = [];
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  const request: HermesApi["request"] = async (method, path, input) => {
    const answer = (value: unknown) => input.schema.parse(value);
    if (path === `${BASE}/board`) return answer({ columns: [{ name: "all", tasks: rows }] });
    if (path === `${BASE}/dispatch`) return answer({ spawned: 0 });
    if (path === `${BASE}/links`) {
      const { parent_id: parent, child_id: child } = z
        .object({ parent_id: z.string(), child_id: z.string() })
        .parse(method === "DELETE" ? input.query : input.body);
      const at = links.findIndex((link) => link.parent === parent && link.child === child);
      if (method === "DELETE") return answer({ ok: links.splice(at, at < 0 ? 0 : 1).length > 0 });
      if (links.some((link) => link.parent === child && link.child === parent))
        throw new HermesApiError("refused", 400, {
          detail: `linking ${parent} -> ${child} would create a cycle`,
        });
      links.push({ parent, child });
      return answer({ ok: true });
    }
    const fileId = /\/attachments\/(\d+)$/.exec(path)?.[1];
    if (fileId) {
      files.splice(
        files.findIndex(({ id }) => id === Number(fileId)),
        1,
      );
      return answer({ ok: true });
    }
    if (method === "POST" && path === `${BASE}/tasks`) {
      const { parents, ...body } = z
        .object({
          title: z.string(),
          body: z.string(),
          assignee: z.string().nullable().default(null),
          goal_mode: z.boolean(),
          priority: z.number().default(0),
          parents: z.array(z.string()).default([]),
        })
        .parse(input.body);
      const made = { ...body, id: `t-${rows.length + 1}`, status: "todo", created_at: AT };
      rows.push(made);
      for (const parent of parents) links.push({ parent, child: made.id });
      return answer({ task: made });
    }
    if (path.endsWith("/unfollow")) return answer({ ended: 0 });
    const row = rows.find(({ id }) => id === /\/tasks\/([\w-]+)/.exec(path)?.[1]);
    if (!row) throw new HermesApiError("no such task", 404);
    if (method === "PATCH") {
      const { block_reason: reason, ...patch } = z
        .object({
          status: z.string().optional(),
          assignee: z.string().optional(),
          priority: z.number().optional(),
          block_reason: z.string().optional(),
        })
        .parse(input.body);
      Object.assign(row, patch);
      // Hermes takes the date from the reason (hermes_cli/kanban_db_schedule.py).
      const until = /SCHEDULED_UNTIL=(\S+)/.exec(reason ?? "")?.[1];
      if (patch.status === "scheduled") {
        row.scheduled_until = until ? Date.parse(until) / 1000 : null;
        events.push({
          card: row.id,
          id: events.length + 1,
          kind: "scheduled",
          payload: { reason },
          created_at: AT + events.length,
        });
      }
      return answer({ task: row });
    }
    const parents = links.filter(({ child }) => child === row.id).map(({ parent }) => parent);
    const children = links.filter(({ parent }) => parent === row.id).map(({ child }) => child);
    return answer({
      task: row,
      comments: [],
      events: events.filter(({ card }) => card === row.id),
      links: { parents, children },
      link_tasks: rows.filter(({ id }) => parents.includes(id) || children.includes(id)),
      attachments: files.filter(({ card }) => card === row.id),
    });
  };
  hub.api.request = request;
  hub.api.fetch = async (method, path, init) => {
    if (method === "GET") {
      const kept = files.find(({ id }) => path.endsWith(`/attachments/${id}`));
      return new Response(new Uint8Array(kept?.bytes ?? []));
    }
    const form = init?.body;
    assert.ok(form instanceof FormData);
    const file = form.get("file");
    assert.ok(file instanceof File);
    const kept: Kept = {
      id: files.length + 1,
      card: /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "",
      filename: file.name,
      content_type: file.type,
      size: file.size,
      uploaded_by: String(form.get("uploaded_by")),
      created_at: AT,
      bytes: new Uint8Array(await file.arrayBuffer()),
    };
    files.push(kept);
    return Response.json({ attachment: kept });
  };
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const as = (session: Context["session"]) => ({
    context: {
      session,
      db: store.db,
      trustedOrigins: [],
      hermes: async () => hub,
    } satisfies Context,
  });
  return {
    rows,
    ada,
    db: store.db,
    second: as(await testPerson(store.db, "nil", { on: [ada] })),
    mert: as(await testPerson(store.db, "mert", { on: [ada] })),
    outsider: as(await testPerson(store.db, "olga")),
  };
}

const code = (wanted: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === wanted;

test("a task takes its priority, date, waits and files when it is made and on its page", async (t) => {
  const { rows, ada, mert } = await board(t);
  const plain = { body: "", botId: ada, goalMode: false };
  const first = await call(appRouter.board.create, { ...plain, title: "Collect" }, mert);
  const until = Date.now() + 3 * 86_400_000;
  const made = await call(
    appRouter.board.create,
    { ...plain, title: "Send", priority: "high", until, waitsOn: [first.id] },
    mert,
  );
  assert.deepEqual([made.priority, made.status, made.until], ["high", "scheduled", until]);
  assert.deepEqual(
    made.links.map(({ id, relation }) => [id, relation]),
    [[first.id, "waitsOn"]],
  );
  assert.equal(rows[1]?.assignee, "ada");

  // The two would wait for each other.
  await assert.rejects(
    call(appRouter.board.link, { id: first.id, waitsOn: made.id }, mert),
    code("LINK_CYCLE"),
  );
  const free = await call(appRouter.board.unlink, { id: made.id, waitsOn: first.id }, mert);
  assert.deepEqual(free.links, []);
  assert.equal(
    (await call(appRouter.board.edit, { id: made.id, priority: "low" }, mert)).priority,
    "low",
  );
  await assert.rejects(
    call(appRouter.board.move, { id: made.id, to: "scheduled", until: 1 }, mert),
  );

  const note = new File(["Two boxes"], "note.txt", { type: "text/plain" });
  const held = await call(appRouter.board.attach, { id: made.id, file: note }, mert);
  assert.deepEqual(
    held.files.map(({ name, size, by }) => [name, size, by]),
    [["note.txt", 9, "mert"]],
  );
  const at = { id: made.id, fileId: held.files[0]?.id ?? 0 };
  assert.equal(await (await call(appRouter.board.file, at, mert)).text(), "Two boxes");
  // A file is asked for through the card that holds it, never by its number alone.
  await assert.rejects(
    call(appRouter.board.file, { ...at, id: first.id }, mert),
    code("NOT_FOUND"),
  );
  assert.deepEqual((await call(appRouter.board.detach, at, mert)).files, []);
});

test("a card made to wait for another runs with the rights of whoever said so", async (t) => {
  const { db, ada, mert, second } = await board(t);
  const plain = { body: "", botId: ada, goalMode: false };
  const card = await call(appRouter.board.create, { ...plain, title: "Send" }, mert);
  const other = await call(appRouter.board.create, { ...plain, title: "Collect" }, second);
  const asker = () => authorityOf(db, { kind: "card", cardId: card.id });
  assert.equal(await asker(), "mert");
  await call(appRouter.board.link, { id: card.id, waitsOn: other.id }, second);
  assert.equal(await asker(), "nil");
});

test("a person who may not give the Bot work reaches none of its card's fields", async (t) => {
  const { ada, mert, outsider } = await board(t);
  const plain = { body: "", botId: ada, goalMode: false };
  const card = await call(appRouter.board.create, { ...plain, title: "Collect" }, mert);
  const other = await call(appRouter.board.create, { ...plain, title: "Send" }, mert);
  const file = new File(["x"], "note.txt", { type: "text/plain" });
  const held = await call(appRouter.board.attach, { id: card.id, file }, mert);
  const at = { id: card.id, fileId: held.files[0]?.id ?? 0 };
  const link = { id: card.id, waitsOn: other.id };
  const missing = code("NOT_FOUND");
  await assert.rejects(call(appRouter.board.file, at, outsider), missing);
  await assert.rejects(call(appRouter.board.detach, at, outsider), missing);
  await assert.rejects(call(appRouter.board.attach, { id: card.id, file }, outsider), missing);
  await assert.rejects(call(appRouter.board.link, link, outsider), missing);
  await assert.rejects(call(appRouter.board.unlink, link, outsider), missing);
  // Not through a card of their own either.
  await assert.rejects(
    call(
      appRouter.board.create,
      { title: "Mine", body: "", botId: null, goalMode: false, waitsOn: [card.id] },
      outsider,
    ),
    missing,
  );
});
