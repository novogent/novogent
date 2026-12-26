import type { TestContext } from "node:test";

import { botBinding } from "@novogent/db/schema/installations";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub, type kanban } from "@novogent/hermes";
import { z } from "zod";

import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

const patchSchema = z.object({
  status: z.string().optional(),
  assignee: z.string().optional(),
  title: z.string().optional(),
  body: z.string().optional(),
  priority: z.number().optional(),
  result: z.string().nullish(),
  summary: z.string().optional(),
  block_reason: z.string().optional(),
});

const RESTARTS = new Set(["ready", "review", "running", "done"]);

/**
 * A stand-in for the part of Hermes's board a check and a return use: reviews, runs, and later cards
 * that go back when the one they wait for is reopened (`hermes_cli/kanban_db.py`).
 */
export async function reviewBoard(t: TestContext) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  const cards = new Map<string, kanban.CardDetail>();
  const children = new Map<string, string[]>();
  /** Cards whose detail Hermes does not answer for. */
  const unread = new Set<string>();
  /** Cards whose run Hermes does not end. */
  const unstoppable = new Set<string>();
  // Hermes counts in seconds, so each step takes one.
  let clock = Math.floor(Date.now() / 1000) - 600;
  const tick = () => (clock += 1);
  const detail = (id: string) => {
    const found = cards.get(id);
    if (!found) throw new HermesApiError("no such task", 404);
    return found;
  };
  const event = (id: string, kind: string, payload: Record<string, unknown> | null = null) => {
    const { events } = detail(id);
    events.push({ id: events.length + 1, kind, payload, created_at: tick() });
  };
  const endRun = (id: string, outcome: string, summary: string | null) => {
    const run = detail(id).runs?.at(-1);
    if (run && !run.ended_at) Object.assign(run, { ended_at: tick(), outcome, summary });
    detail(id).task.current_run_started_at = null;
  };
  const laterOf = (id: string): string[] =>
    (children.get(id) ?? []).flatMap((child) => [child, ...laterOf(child)]);

  function setStatus(id: string, status: string) {
    const { task } = detail(id);
    const before = task.status;
    if (before === "running" && status !== "done") {
      if (unstoppable.has(id)) throw new HermesApiError("transition refused", 409);
      endRun(id, "reclaimed", null);
    }
    if (before === "review" && status === "ready") {
      const asked = detail(id).events.findLast(({ kind }) => kind === "review_requested");
      task.assignee = z.string().parse(asked?.payload?.implementer);
    }
    const claimed = detail(id).events.findLast(({ kind }) => kind === "claimed");
    const inReview = before === "blocked" && claimed?.payload?.source_status === "review";
    task.status = inReview && status === "ready" ? "review" : status;
    if (status === "done") task.completed_at = tick();
    if ((before === "done" || before === "archived") && !["done", "archived"].includes(status))
      for (const child of new Set(laterOf(id))) {
        const later = detail(child).task;
        if (!RESTARTS.has(later.status)) continue;
        later.status = "todo";
        event(child, "descendant_invalidated", { ancestor: id });
      }
  }

  hub.api.request = async (method, path, input) => {
    if (path.endsWith("/board"))
      return input.schema.parse({
        columns: [{ name: "all", tasks: [...cards.values()].map(({ task }) => task) }],
      });
    if (path.endsWith("/dispatch")) return input.schema.parse({ spawned: 0 });
    if (path.endsWith("/unfollow")) return input.schema.parse({ ended: 0 });
    if (method === "POST" && path.endsWith("/tasks")) {
      const made = z
        .object({
          title: z.string(),
          body: z.string(),
          assignee: z.string().optional(),
          parents: z.array(z.string()).optional(),
        })
        .parse(input.body);
      const id = `t-${cards.size + 1}`;
      const at = tick();
      cards.set(id, {
        task: {
          id,
          title: made.title,
          body: made.body,
          assignee: made.assignee ?? null,
          status: "ready",
          created_at: at,
        },
        comments: [],
        events: [],
        links: { parents: made.parents ?? [], children: [] },
        link_tasks: [],
        attachments: [],
        runs: [],
      });
      for (const parent of made.parents ?? []) {
        children.set(parent, [...(children.get(parent) ?? []), id]);
        detail(parent).links.children.push(id);
      }
      event(id, "created", { assignee: made.assignee ?? null });
      return input.schema.parse(detail(id));
    }
    const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
    const card = detail(id);
    if (path.endsWith("/comments")) {
      const said = z.object({ body: z.string(), author: z.string() }).parse(input.body);
      card.comments.push({ id: card.comments.length + 1, ...said, created_at: tick() });
      return input.schema.parse({ ok: true });
    }
    if (method === "PATCH") {
      const patch = patchSchema.parse(input.body);
      if (patch.assignee !== undefined) {
        const from = card.task.assignee;
        card.task.assignee = patch.assignee || null;
        event(id, "assigned", { assignee: card.task.assignee, from });
      }
      const { status, title, body } = patch;
      // As Hermes does it: a status it refuses leaves the words as they were.
      if (status) setStatus(id, status);
      if (title !== undefined) card.task.title = title;
      if (body !== undefined) card.task.body = body;
      if (patch.result !== undefined) card.task.result = patch.result;
      if (patch.priority !== undefined) event(id, "reprioritized", { priority: patch.priority });
    } else if (unread.has(id)) throw new HermesApiError("database is locked", 503);
    return input.schema.parse(card);
  };
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  // The board's clock starts ten minutes ago, and its Bots were there before.
  await store.db.update(botBinding).set({ boundAt: new Date(0) });

  return {
    db: store.db,
    source: { db: store.db, hermes: async () => hub },
    ada: botIdOf(hub, "ada"),
    bora: botIdOf(hub, "bora"),
    detail,
    unread,
    unstoppable,
    /** Deletes a card, after which Hermes answers 404 for it. */
    remove: (id: string) => cards.delete(id),
    /** What the Bots do on their card with Hermes's own tools. */
    work: {
      start(id: string) {
        const { task, runs } = detail(id);
        const from = task.status;
        task.status = "running";
        event(id, "claimed", from === "review" ? { source_status: "review" } : null);
        const started = tick();
        runs?.push({ started_at: started, ended_at: null });
        task.current_run_started_at = started;
      },
      handToReview(id: string, reviewer: string, summary: string) {
        const { task } = detail(id);
        endRun(id, "review_requested", summary);
        event(id, "review_requested", { implementer: task.assignee, reviewer });
        Object.assign(task, { status: "review", assignee: reviewer });
      },
      sendBack(id: string, reason: string) {
        const asked = detail(id).events.findLast(({ kind }) => kind === "review_requested");
        endRun(id, "changes_requested", reason);
        event(id, "changes_requested", { reason });
        const implementer = z.string().parse(asked?.payload?.implementer);
        Object.assign(detail(id).task, { status: "ready", assignee: implementer });
      },
      block(id: string, reason: string) {
        endRun(id, "blocked", reason);
        event(id, "blocked", { reason });
        detail(id).task.status = "blocked";
      },
      finish(id: string, result: string) {
        endRun(id, "completed", result);
        event(id, "completed");
        Object.assign(detail(id).task, { status: "done", result, completed_at: tick() });
      },
    },
  };
}
