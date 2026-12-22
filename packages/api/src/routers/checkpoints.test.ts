import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";

import { testConversation, testGrant } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// The file snapshot procedures against a Bot whose gateway answers `rollback.*` the way Hermes
// 1.0.5 does (tui_gateway/methods_tools.py), recording every call; nothing touches a folder.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;
beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

async function signUp(name: string, invitation?: string): Promise<Session> {
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name,
        email: `person-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
        invitation,
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

const OLD = "a".repeat(40);
const NEW = "b".repeat(40);
const LISTED = {
  enabled: true,
  checkpoints: [
    { hash: NEW, timestamp: "2026-12-17T10:05:00+03:00", message: "pre-rollback snapshot (x)" },
    { hash: OLD, timestamp: "2026-12-17T10:00:00+03:00", message: "before write_file" },
  ],
};
const DIFF = [
  "diff --git a/notes.md b/notes.md",
  "index 1..2 100644",
  "--- a/notes.md",
  "+++ b/notes.md",
  "@@ -1,2 +1,2 @@",
  " # Notes",
  "-old line",
  "+new line",
  "diff --git a/draft.md b/draft.md",
  "new file mode 100644",
  "--- /dev/null",
  "+++ b/draft.md",
  "@@ -0,0 +1 @@",
  "+a draft",
].join("\n");

type Answer = (params: Record<string, unknown>) => unknown;

/** A hub whose Bots answer the rollback methods with `answers`; `calls` records each call. */
async function fakeHub(answers: Record<string, Answer>) {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const bot = {
    open: async (topic: string | null) => ({ sessionId: topic ?? "bot-chat" }),
    call: async <T>(method: string, params: Record<string, unknown>, schema: z.ZodType<T>) => {
      calls.push({ method, params });
      const answer = answers[method];
      if (!answer) throw Object.assign(new Error("method not found"), { code: -32601 });
      return schema.parse(answer(params));
    },
    personChat: async () => "member-chat",
    subscribe: () => () => undefined,
    belongsTo: () => false,
  };
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  Object.assign(hub.bot("ada"), bot);
  hub.api.request = async (_method, path, { schema }) =>
    schema.parse({ id: path.slice("/api/sessions/".length) });
  return { hub, calls, botId: botIdOf(hub, "ada") };
}

const context = (session: Session, hub: HermesHub): Context => ({
  session,
  db: store.db,
  hermes: async (target) => {
    assert.equal(target, botIdOf(hub, "ada"));
    return hub;
  },
  trustedOrigins: [],
});

test("a chat's snapshots are listed, and how the files differ from one reads file by file", async () => {
  const owner = await signUp("Owner");
  const { hub, calls, botId } = await fakeHub({
    "rollback.list": () => LISTED,
    "rollback.diff": () => ({ stat: " 2 files changed", diff: DIFF }),
  });
  const chat = { botId, topic: "topic-1" };
  await testConversation(store.db, owner.user.id, botId, chat.topic);

  const listed = await call(appRouter.checkpoints.list, chat, { context: context(owner, hub) });
  assert.deepEqual(listed, {
    enabled: true,
    checkpoints: [
      { id: NEW, at: Date.parse("2026-12-17T07:05:00Z"), beforeRestore: true },
      { id: OLD, at: Date.parse("2026-12-17T07:00:00Z"), beforeRestore: false },
    ],
  });
  assert.deepEqual(calls[0], { method: "rollback.list", params: { session_id: "topic-1" } });

  const diff = await call(
    appRouter.checkpoints.diff,
    { ...chat, checkpoint: OLD },
    { context: context(owner, hub) },
  );
  assert.ok(diff.ok && diff.version);
  assert.match(diff.version, /^[0-9a-f]{64}$/);
  assert.deepEqual(diff, {
    ok: true,
    version: diff.version,
    cut: false,
    files: [
      {
        path: "notes.md",
        created: false,
        added: 1,
        removed: 1,
        lines: [
          { kind: "hunk", text: "@@ -1,2 +1,2 @@" },
          { kind: "same", text: "# Notes" },
          { kind: "remove", text: "old line" },
          { kind: "add", text: "new line" },
        ],
      },
      {
        path: "draft.md",
        created: true,
        added: 1,
        removed: 0,
        lines: [
          { kind: "hunk", text: "@@ -0,0 +1 @@" },
          { kind: "add", text: "a draft" },
        ],
      },
    ],
  });

  // Hermes answers a snapshot it no longer keeps with an empty difference, so it is checked first.
  calls.length = 0;
  const gone = await call(
    appRouter.checkpoints.diff,
    { ...chat, checkpoint: "c".repeat(40) },
    { context: context(owner, hub) },
  );
  assert.deepEqual(gone, { ok: false, reason: "gone" });
  assert.deepEqual(
    calls.map((each) => each.method),
    ["rollback.list"],
  );
});

test("a restore puts the files back and is recorded in its chat; a refused one says why", async () => {
  const owner = await signUp("Owner");
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp("Member", token);
  await store.db.update(user).set({ superadmin: true }).where(eq(user.id, member.user.id));
  let running = false;
  let changes = DIFF;
  const { hub, calls, botId } = await fakeHub({
    "rollback.list": () => LISTED,
    "rollback.diff": () => ({ stat: "2 files changed", diff: changes }),
    "rollback.restore": (params) => {
      if (running && !params.file_path)
        throw Object.assign(new Error("session busy"), { code: 4009 });
      return params.file_path
        ? { success: true, restored_to: "aaaaaaaa", file: params.file_path }
        : {
            success: true,
            restored_to: "aaaaaaaa",
            restored_files: ["notes.md"],
            skipped_user_edits: ["hand.md"],
            history_removed: 2,
          };
    },
  });

  for (const person of [owner, member]) await testGrant(store.db, person.user.id, botId, "message");
  await testConversation(store.db, owner.user.id, botId);
  await testConversation(store.db, owner.user.id, botId, "topic-1");
  await testConversation(store.db, member.user.id, botId, "member-chat", true);
  await testConversation(store.db, member.user.id, botId, "another-topic");
  const before = await call(
    appRouter.checkpoints.diff,
    { botId, checkpoint: OLD },
    { context: context(member, hub) },
  );
  assert.ok(before.ok && before.version);
  const version = before.version;
  const apply = (file?: string, topic?: string) =>
    call(
      appRouter.checkpoints.restore,
      { botId, version, checkpoint: OLD, ...(topic ? { topic } : {}), ...(file ? { file } : {}) },
      { context: context(member, hub) },
    );
  for (const name of ["*.md", "draft.md", "../notes.md", "unreviewed.md"]) {
    assert.deepEqual(await apply(name), { ok: false, reason: "unsafe", detail: null });
  }
  assert.deepEqual(await apply("notes.md", "another-topic"), {
    ok: false,
    reason: "stale",
    detail: null,
  });
  changes = DIFF.replace("+new line", "+even newer line");
  assert.deepEqual(await apply(), { ok: false, reason: "stale", detail: null });
  for (const unsafe of [
    DIFF + "a".repeat(4000),
    DIFF.replaceAll("notes.md", "*.md"),
    DIFF.replaceAll("notes.md", "../notes.md"),
    DIFF.replaceAll("notes.md", ".env"),
    DIFF.replace("100644", "100644\nnew file mode 120000"),
  ]) {
    changes = unsafe;
    assert.deepEqual(await apply(), { ok: false, reason: "unsafe", detail: null });
  }
  assert.equal(
    calls.some(({ method }) => method === "rollback.restore"),
    false,
  );
  changes = DIFF;
  const all = await call(
    appRouter.checkpoints.restore,
    { botId, version, checkpoint: OLD },
    { context: context(member, hub) },
  );
  assert.deepEqual(all, { ok: true, kept: ["hand.md"], rewound: true });
  assert.deepEqual(calls.at(-1), {
    method: "rollback.restore",
    params: { session_id: "member-chat", hash: OLD },
  });

  running = true;
  const read = await call(
    appRouter.checkpoints.diff,
    { botId, checkpoint: OLD },
    { context: context(owner, hub) },
  );
  assert.ok(read.ok && read.version);
  assert.notEqual(read.version, version, "what one person read is no version in another's chat");
  const own = read.version;
  const one = await call(
    appRouter.checkpoints.restore,
    { botId, version: own, checkpoint: OLD, file: "notes.md" },
    { context: context(owner, hub) },
  );
  assert.deepEqual(one, { ok: true, kept: [], rewound: false });
  const busy = await call(
    appRouter.checkpoints.restore,
    { botId, version: own, checkpoint: OLD },
    { context: context(owner, hub) },
  );
  assert.deepEqual(busy, { ok: false, reason: "busy", detail: "session busy" });

  calls.length = 0;
  const gone = await call(
    appRouter.checkpoints.restore,
    { botId, version: own, checkpoint: "c".repeat(40) },
    { context: context(owner, hub) },
  );
  assert.deepEqual(gone, { ok: false, reason: "gone", detail: null });
  assert.equal(
    calls.some((each) => each.method === "rollback.restore"),
    false,
  );

  // Each restore that went through is in the record of its own chat, and nobody else reads it.
  const restores = await call(
    appRouter.checkpoints.restores,
    { botId },
    { context: context(owner, hub) },
  );
  assert.deepEqual(
    restores
      .map(({ checkpoint, checkpointAt, file, by }) => ({ checkpoint, checkpointAt, file, by }))
      .sort((a, b) => String(a.by).localeCompare(String(b.by))),
    [
      {
        checkpoint: OLD,
        checkpointAt: Date.parse("2026-12-17T07:00:00Z"),
        file: "notes.md",
        by: "Owner",
      },
    ],
  );
  assert.deepEqual(
    await call(
      appRouter.checkpoints.restores,
      { botId, topic: "topic-1" },
      { context: context(owner, hub) },
    ),
    [],
  );
});
