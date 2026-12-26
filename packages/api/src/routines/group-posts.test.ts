import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { endPartIn, openSharedIn } from "@novogent/auth/shared-conversations";
import { routineSetting } from "@novogent/db/schema/routines";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { startNotifications } from "../push/notifier";
import { routinesRouter } from "../routers/routines";
import { postResults } from "./group-posts";

const SYSTEM = { kind: "system", id: null } as const;

async function company(t: TestContext) {
  const store = createTestDatabase();
  const root = await mkdtemp(join(tmpdir(), "novogent-group-posts-"));
  const hub = new HermesHub({ install: { home: root, agentDir: "unused", bin: "unused" } });
  const notifier = startNotifications({
    db: store.db,
    hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
    compose: () => null,
    subject: "https://novogent.test",
    watch: async () => ({ stop() {} }),
  });
  t.after(async () => {
    notifier.stop();
    await hub.close();
    store.close();
    await rm(root, { recursive: true, force: true });
  });
  const posted: unknown[] = [];
  const at = Math.round(Date.now() / 1000) + 60;
  const runs = [{ id: "run-1", source: "cron", started_at: at, ended_at: at + 5 }];
  let job: Record<string, unknown> | null = null;
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      if (path === "/api/profiles")
        return { profiles: ["ada", "bora"].map((name) => ({ name, path: join(root, name) })) };
      if (path === "/api/plugins/novogent/routines/post") {
        posted.push(input.body);
        return { error: null };
      }
      if (path === "/api/plugins/novogent/routines/due") return { runs: [] };
      if (path === "/api/cron/jobs/job1/runs") return { runs };
      if (path.endsWith("/messages"))
        return { messages: [{ role: "assistant", content: "@bora the numbers are in." }] };
      if (method === "POST" && path === "/api/cron/jobs") {
        job = { ...(input.body as object), id: "job1", profile: "ada", schedule: null };
        return job;
      }
      if (path === "/api/cron/jobs") return job ? [job] : [];
      throw new Error(`Unexpected request: ${method} ${path}`);
    };
    return input.schema.parse(answer());
  };
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const ada = botIdOf(hub, "ada");
  const bora = botIdOf(hub, "bora");
  const owner = await testPerson(store.db, "owner", { owner: true, on: [ada, bora] });
  await testPerson(store.db, "other", { on: [ada, bora] });
  const context = {
    session: owner,
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  };
  const open = (id: string, people: string[]) =>
    store.db.transaction((tx) =>
      openSharedIn(tx, SYSTEM, {
        id,
        kind: "group",
        createdBy: people[0] ?? "owner",
        botIds: [ada, bora],
        people,
      }),
    );
  const make = (groupId: string) =>
    call(
      routinesRouter.create,
      {
        botId: ada,
        name: "Numbers",
        when: { kind: "every", minutes: 60 },
        from: { kind: "own", instruction: "Read the numbers." },
        result: "list",
        groupId,
      },
      { context },
    );
  const setting = async () => {
    const [row] = await store.db
      .select()
      .from(routineSetting)
      .where(eq(routineSetting.routineId, "job1"));
    assert.ok(row);
    return row;
  };
  return { db: store.db, hub, context, posted, open, make, setting };
}

test("a finished result goes to the group once, under the routine's name", async (t) => {
  const { hub, context, posted, open, make, setting } = await company(t);
  await open("g-one", ["owner"]);
  assert.deepEqual((await make("g-one")).group, { id: "g-one", miss: null });

  await postResults(context, hub, await setting());
  await postResults(context, hub, await setting());
  assert.deepEqual(posted, [
    {
      room: "g-one",
      routine: "job1",
      run: "run-1",
      name: "Numbers",
      text: "@bora the numbers are in.",
    },
  ]);
  assert.equal((await setting()).result, "list");
});

test("a group the person is not in is refused, and one they left gets nothing more", async (t) => {
  const { db, hub, context, posted, open, make, setting } = await company(t);
  await open("g-theirs", ["other"]);
  await assert.rejects(make("g-theirs"), { code: "NOT_FOUND" });

  await open("g-one", ["owner", "other"]);
  await make("g-one");
  await db.transaction((tx) =>
    endPartIn(tx, SYSTEM, { id: "g-one", userId: "owner", by: "owner" }),
  );
  await postResults(context, hub, await setting());
  assert.deepEqual(posted, []);
  const { groupMiss, result } = await setting();
  assert.deepEqual([groupMiss, result], ["person", "card"], "the Bot's chat shows it instead");
});
