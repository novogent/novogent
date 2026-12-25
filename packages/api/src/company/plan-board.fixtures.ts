import type { TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub, type HermesApi } from "@novogent/hermes";
import { z } from "zod";

import { testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

const BASE = "/api/plugins/kanban";
const AT = 1_800_000_000;
const OVER = ["done", "archived"];

interface Row {
  id: string;
  title: string;
  body: string;
  status: string;
  assignee: string | null;
  priority: number;
  goal_mode: boolean;
  created_at: number;
  completed_at?: number | null;
  scheduled_until?: number | null;
  latest_summary?: string | null;
}

/** A stand-in for Hermes's Kanban routes that keeps cards and links, and opens a card as Hermes does. */
export async function planBoard(t: TestContext, profiles = ["default", "ada", "bora", "can"]) {
  const rows: Row[] = [];
  const links: { parent: string; child: string }[] = [];
  const events: { card: string; id: number; kind: string; payload: unknown; created_at: number }[] =
    [];
  const comments: { card: string; id: number; author: string; body: string; created_at: number }[] =
    [];
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  const parentsOf = (id: string) =>
    links.filter(({ child }) => child === id).map(({ parent }) => parent);
  const free = (id: string) =>
    parentsOf(id).every((parent) => OVER.includes(rows.find((row) => row.id === parent)!.status));
  const event = (card: string, kind: string, payload: unknown = {}) =>
    events.push({ card, id: events.length + 1, kind, payload, created_at: AT + events.length });
  const request: HermesApi["request"] = async (method, path, input) => {
    const answer = (value: unknown) => input.schema.parse(value);
    if (path === `${BASE}/board`) return answer({ columns: [{ name: "all", tasks: rows }] });
    if (path === `${BASE}/dispatch`) return answer({ spawned: 0 });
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
      made.status = free(made.id) ? "ready" : "todo";
      return answer({ task: made });
    }
    if (path.endsWith("/unfollow")) return answer({ ended: 0 });
    const row = rows.find(({ id }) => id === /\/tasks\/([\w-]+)/.exec(path)?.[1]);
    if (!row) throw new HermesApiError("no such task", 404);
    if (path.endsWith("/comments")) {
      const { body, author } = z.object({ body: z.string(), author: z.string() }).parse(input.body);
      const id = comments.length + 1;
      comments.push({ card: row.id, id, body, author, created_at: AT + events.length });
      event(row.id, "commented");
      return answer({ ok: true });
    }
    if (path.endsWith("/reclaim")) {
      row.status = "ready";
      return answer({ ok: true, task_id: row.id });
    }
    if (method === "PATCH") {
      const { block_reason: reason, ...patch } = z
        .object({
          status: z.string().optional(),
          assignee: z.string().optional(),
          title: z.string().optional(),
          body: z.string().optional(),
          priority: z.number().optional(),
          block_reason: z.string().optional(),
        })
        .parse(input.body);
      Object.assign(row, patch);
      if (patch.status === "ready" && !free(row.id)) row.status = "todo";
      const until = /SCHEDULED_UNTIL=(\S+)/.exec(reason ?? "")?.[1];
      if (patch.status === "scheduled")
        row.scheduled_until = until ? Date.parse(until) / 1000 : null;
      if (patch.status) event(row.id, patch.status, { reason });
      return answer({ task: row });
    }
    const parents = parentsOf(row.id);
    const children = links.filter(({ parent }) => parent === row.id).map(({ child }) => child);
    return answer({
      task: row,
      comments: comments.filter(({ card }) => card === row.id),
      events: events.filter(({ card }) => card === row.id),
      links: { parents, children },
      link_tasks: rows.filter(({ id }) => parents.includes(id) || children.includes(id)),
      attachments: [],
    });
  };
  hub.api.request = request;
  await bindTestProfiles(store.db, hub, profiles);
  const id = (profile: string) => botIdOf(hub, profile);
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
    comments,
    db: store.db,
    bot: id,
    event,
    /** A signed-in person who may give work to the Bots of `on`. */
    person: async (name: string, on: string[]) =>
      as(await testPerson(store.db, name, { on: on.map(id) })),
    source: { db: store.db, hermes: async () => hub },
    finish(card: string, summary: string) {
      const row = rows.find((each) => each.id === card)!;
      Object.assign(row, { status: "done", completed_at: AT, latest_summary: summary });
      event(card, "completed", { summary });
      for (const each of rows) if (each.status === "todo" && free(each.id)) each.status = "ready";
    },
    fail(card: string, error: string) {
      rows.find((each) => each.id === card)!.status = "blocked";
      event(card, "gave_up", { error });
    },
  };
}
