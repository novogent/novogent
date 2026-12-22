import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { HermesHub, type TranscriptRow } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { executeMessage } from "./message-actions";

const deniz = { id: "person:u1", name: "Deniz" };

/** One Bot's chat whose stored rows and running turn the test sets; it records what was asked. */
function chat(t: TestContext, rows: TranscriptRow[], running: string | null = null) {
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  const bot = hub.bot("ada");
  const did: string[] = [];
  Object.assign(bot, {
    subscribe: () => () => undefined,
    open: async () => ({ sessionId: "s1", pending: { queued: [], started: [], lost: [] } }),
    openAsks: () => [],
    chatInfo: async () => ({}),
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    runningSubmission: async () => running,
    history: async () => ({ rows, nextCursor: null }),
    send: async () => {
      did.push("send");
      return { queued: false, admissionId: null };
    },
    control: async (what: string, how: string) => did.push(`${what} ${how}`),
    interrupt: async () => did.push("interrupt"),
    runningProcesses: async () => [{ session_id: "job", status: "running" }],
    killProcess: async (id: string) => did.push(`kill ${id}`),
  });
  return { hub, did };
}

const said = (rowId: number, by: string): TranscriptRow => ({
  role: "user",
  row_id: rowId,
  display_metadata: { submission_id: `${by}/${rowId}` },
});

test("a person edits their own message, never one that another person's words follow", async (t) => {
  const resend = (hub: HermesHub, rowId: number) =>
    executeMessage(
      hub,
      "ada",
      { op: "resend", topic: "t1", author: deniz, text: "Again", rowId },
      randomUUID(),
    );
  const { hub, did } = chat(t, [said(1, "person:u1"), said(2, "person:u2"), said(3, "person:u1")]);
  const forbidden = (error: unknown) => error instanceof ORPCError && error.code === "FORBIDDEN";
  await assert.rejects(resend(hub, 1), forbidden);
  await assert.rejects(resend(hub, 2), forbidden);
  assert.deepEqual(did, []);
  assert.deepEqual(await resend(hub, 3), { op: "resend", accepted: true });
  assert.deepEqual(did, ["send"]);
});

test("a lost conversation of one's own stops whole; a shared one only for its own turn", async (t) => {
  const withdraw = (hub: HermesHub, own: boolean) =>
    executeMessage(
      hub,
      "ada",
      { op: "withdraw", topic: "t1", author: deniz.id, own },
      randomUUID(),
    );
  const mine = chat(t, []);
  await withdraw(mine.hub, true);
  assert.deepEqual(mine.did, ["loop clear", "goal clear", "interrupt", "kill job"]);

  const theirs = chat(t, [], "person:u2/a");
  await withdraw(theirs.hub, false);
  assert.deepEqual(theirs.did, []);
  const shared = chat(t, [], "person:u1/a");
  await withdraw(shared.hub, false);
  assert.deepEqual(shared.did, ["interrupt"]);
});
