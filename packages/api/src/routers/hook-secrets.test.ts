import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { Session } from "@novogent/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { desc, eq, sql } from "drizzle-orm";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { companyRouter } from "./company";
import { routinesRouter } from "./routines";
import { transferRouter } from "./transfer";

test("an owner made a member again leaves the webhooks whose secret they know, until each has a new one", async (t) => {
  const store = createTestDatabase();
  const root = await mkdtemp(join(tmpdir(), "novogent-hook-secrets-"));
  const listener = createServer((_, answer) =>
    answer.end(JSON.stringify({ status: "ok", platform: "webhook" })),
  );
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const { port } = listener.address() as AddressInfo;
  const hub = new HermesHub({ install: { home: root, agentDir: "unused", bin: "/usr/bin/true" } });
  t.after(async () => {
    listener.close();
    await hub.close();
    store.close();
    await rm(root, { recursive: true, force: true });
  });
  const hook = { name: "ada-job1", description: "Starts routine job1 of ada (Novogent)" };
  await writeFile(
    join(root, "webhook_subscriptions.json"),
    JSON.stringify({ [hook.name]: { ...hook, profile: "ada", cron_job: "job1", secret: "none" } }),
  );
  const answers: Record<string, unknown> = {
    "/api/cron/jobs": [{ id: "job1", profile: "ada" }],
    "/api/config": {
      platforms: { webhook: { enabled: true, extra: { host: "127.0.0.1", port } } },
    },
    "/api/status": {
      gateway_running: true,
      gateway_platforms: {
        webhook: { state: "connected", listener_base: `http://127.0.0.1:${port}` },
      },
    },
    "/api/webhooks": { subscriptions: [{ ...hook, signature: "github", secret_set: true }] },
  };
  hub.api.request = async (_method, path, input) => input.schema.parse(answers[path]);
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const target = { botId: botIdOf(hub, "ada"), routineId: "job1" };
  const as = (session: Session): { context: Context } => ({
    context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
  });
  const [first, second] = [
    await testPerson(store.db, "first", { owner: true, on: [target.botId] }),
    await testPerson(store.db, "second", { owner: true, on: [target.botId] }),
  ];
  const save = (session: Session, newSecret: boolean) =>
    call(routinesRouter.saveHook, { ...target, signer: "github", newSecret }, as(session));
  const setFirst = (owner: boolean) =>
    call(transferRouter.setOwner, { userId: first.user.id, owner }, as(second));

  assert.ok((await save(first, true)).secret);
  assert.equal((await save(second, false)).secret, null, "the secret stays the one first knows");
  assert.deepEqual((await setFirst(false)).webhooks, [target]);
  assert.deepEqual((await setFirst(true)).webhooks, []);

  assert.ok((await save(second, true)).secret);
  assert.deepEqual((await setFirst(false)).webhooks, []);

  // Undoing a promotion makes a member as well, and the list says what is left then too.
  const left = () => call(transferRouter.webhooksLeft, undefined, as(second));
  await setFirst(true);
  assert.ok((await save(first, true)).secret);
  assert.deepEqual(await left(), []);
  const [promotion] = await store.db
    .select({ id: auditEntry.id })
    .from(auditEntry)
    .where(eq(auditEntry.subject, "owner"))
    .orderBy(desc(sql`rowid`))
    .limit(1);
  assert.ok(promotion);
  await call(companyRouter.undo, promotion, as(second));
  assert.deepEqual(await left(), [target]);
  assert.ok((await save(second, true)).secret);
  assert.deepEqual(await left(), []);
});
