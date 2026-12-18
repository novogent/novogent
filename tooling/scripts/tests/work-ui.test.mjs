import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { createWorkUi } from "../src/work-ui.mjs";
import {
  brief,
  clock,
  create,
  edit,
  fixture,
  get,
  readyTask,
  transition,
} from "./helpers/work-fixture.mjs";

const start = async (root) => {
  const ui = createWorkUi({
    pollMs: 50,
    root,
    actor: "maintainer",
    token: "t".repeat(48),
    now: clock,
  });
  await new Promise((resolve) => ui.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${ui.server.address().port}`;
  const call = async (path, { method = "GET", body, headers = {} } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        "x-work-token": ui.token,
        ...(body ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      status: response.status,
      headers: response.headers,
      payload: await response.json(),
    };
  };
  return { ui, base, call };
};

test("the UI refuses API calls without the launch token or through another host", async (t) => {
  const { ui, base, call } = await start(fixture());
  t.after(ui.close);
  const missing = await call("/api/state", {
    headers: { "x-work-token": "wrong" },
  });
  assert.equal(missing.status, 401);
  assert.equal(missing.payload.error.code, "UNAUTHORIZED");
  const rebound = await new Promise((resolve, reject) =>
    request(
      `${base}/api/state`,
      { headers: { host: "evil.example", "x-work-token": ui.token } },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    )
      .on("error", reject)
      .end(),
  );
  assert.equal(rebound, 403);
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);
  const vendor = await fetch(`${base}/vendor/marked.js`);
  assert.match(await vendor.text(), /export/);
});

test("state reports metadata, readiness, dependents, acceptance and allowed transitions", async (t) => {
  const root = fixture();
  const first = readyTask(root);
  const second = create(root, { name: "Second", dependsOn: [first.id] });
  const { ui, call } = await start(root);
  t.after(ui.close);
  const { status, payload } = await call("/api/state");
  assert.equal(status, 200);
  assert.equal(payload.data.store.valid, true);
  const byId = new Map(payload.data.records.map((record) => [record.id, record]));
  const ready = byId.get(first.id);
  assert.equal(ready.ready, true);
  assert.deepEqual(ready.dependents, [second.id]);
  assert.deepEqual(ready.acceptance, { done: 0, total: 1 });
  assert.equal(ready.step, 1);
  assert.equal(ready.body, undefined);
  assert.deepEqual(
    ready.next.map(({ to, reason }) => `${to}:${reason}`),
    ["draft:true", "in_progress:false", "blocked:true", "cancelled:true"],
  );
  const waiting = byId.get(second.id);
  assert.deepEqual(waiting.waitingOn, ["status:draft", `dependency:${first.id}`]);
  assert.equal(waiting.step, 2);
  const detail = await call(`/api/records/${first.id}`);
  assert.equal(detail.payload.data.history.length, 3);
  assert.match(detail.payload.data.body, /## Objective/);
});

test("edits go through the engine with history, hashes and the sequence file", async (t) => {
  const root = fixture();
  const task = create(root);
  const { ui, call } = await start(root);
  t.after(ui.close);
  const saved = await call(`/api/records/${task.id}/edit`, {
    method: "POST",
    body: { actor: "maintainer", expect: task.hash, body: brief("Sample") },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual(get(root, task).history.at(-1), {
    at: clock().toISOString(),
    actor: "maintainer",
    action: "edit",
    from: "draft",
    to: "draft",
    reason: null,
  });
  assert.match(readFileSync(join(root, "docs/work/sequence.md"), "utf8"), new RegExp(task.id));

  const stale = await call(`/api/records/${task.id}/edit`, {
    method: "POST",
    body: { actor: "maintainer", expect: task.hash, priority: "high" },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.payload.error.code, "STALE_RECORD");

  const unreasoned = await call(`/api/records/${task.id}/transition`, {
    method: "POST",
    body: {
      actor: "maintainer",
      expect: saved.payload.data.hash,
      to: "cancelled",
    },
  });
  assert.equal(unreasoned.payload.error.code, "REASON_REQUIRED");
});

test("frozen sections and foreign claims stay refused through the UI", async (t) => {
  const root = fixture();
  const task = readyTask(root);
  const { ui, call } = await start(root);
  t.after(ui.close);
  const rescoped = await call(`/api/records/${task.id}/edit`, {
    method: "POST",
    body: {
      actor: "maintainer",
      expect: task.hash,
      body: brief("Sample").replace("Deliver stock alerts", "Deliver price alerts"),
    },
  });
  assert.equal(rescoped.status, 422);
  assert.equal(rescoped.payload.error.code, "SCOPE_LOCKED");

  const claimed = transition(root, get(root, task), "in_progress");
  const foreign = await call(`/api/records/${task.id}/edit`, {
    method: "POST",
    body: { actor: "maintainer", expect: claimed.hash, priority: "high" },
  });
  assert.equal(foreign.status, 409);
  assert.equal(foreign.payload.error.code, "OWNER_CONFLICT");
  const checked = await call(`/api/records/${task.id}/edit`, {
    method: "POST",
    body: {
      actor: "session-a",
      expect: claimed.hash,
      body: brief("Sample", "task", true),
    },
  });
  assert.equal(checked.status, 200, JSON.stringify(checked.payload));
});

test("creation validates input and pushes a change event to open pages", async (t) => {
  const root = fixture();
  const { ui, base, call } = await start(root);
  t.after(ui.close);
  const invalid = await call("/api/records", {
    method: "POST",
    body: {
      kind: "task",
      name: "Bad",
      actor: "maintainer",
      priority: "urgent",
    },
  });
  assert.equal(invalid.payload.error.code, "INVALID_PRIORITY");
  const plain = await fetch(`${base}/api/records`, {
    method: "POST",
    headers: { "x-work-token": ui.token, "content-type": "text/plain" },
    body: "{}",
  });
  assert.equal(plain.status, 422);

  const controller = new AbortController();
  t.after(() => controller.abort());
  const stream = await fetch(`${base}/api/events?token=${ui.token}`, {
    signal: controller.signal,
  });
  const reader = stream.body.getReader();
  await reader.read();
  const created = await call("/api/records", {
    method: "POST",
    body: { kind: "plan", name: "Inventory reliability", actor: "maintainer" },
  });
  assert.equal(created.status, 200);
  assert.equal(created.payload.data.kind, "plan");
  let text = "";
  const decoder = new TextDecoder();
  while (!text.includes("event: change")) text += decoder.decode((await reader.read()).value);
  assert.match(text, /event: change/);
});

test("a record changed outside the UI reaches open pages without a file watcher", async (t) => {
  const root = fixture();
  const task = create(root);
  const { ui, base } = await start(root);
  t.after(ui.close);
  const controller = new AbortController();
  t.after(() => controller.abort());
  const stream = await fetch(`${base}/api/events?token=${ui.token}`, {
    signal: controller.signal,
  });
  const reader = stream.body.getReader();
  await reader.read();
  edit(root, task, { priority: "high" });
  let text = "";
  const decoder = new TextDecoder();
  while (!text.includes("event: change")) text += decoder.decode((await reader.read()).value);
  assert.match(text, /event: change/);
});
