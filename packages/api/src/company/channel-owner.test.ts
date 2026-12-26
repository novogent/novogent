import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { channelOwner } from "@novogent/db/schema/routines";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { messagingRouter } from "../routers/messaging";
import { KEPT_APART_CONFIG } from "./apart.fixtures";
import {
  changeChannel,
  observeWhatsApp,
  platformIdentity,
  telegramIdentity,
  whatsappIdentity,
} from "./channel-owner";
import { enrollmentFixture } from "./enrollment.fixtures";

const conflict = (error: unknown) => error instanceof ORPCError && error.code === "CONFLICT";
const botToken = (id: number) => `${id}:${randomBytes(24).toString("base64url")}`;

async function company(t: TestContext) {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  for (const hub of [first, second]) {
    hub.bot("default").call = async () => {
      throw new Error("No saved profile metadata");
    };
  }
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  return { db, first, second, local: a.id, remote: b.id, as: { context } };
}

test("two homes racing for the same Telegram account cannot both enable it", async (t) => {
  const { db, first, second, local, remote, as } = await company(t);
  const writes: string[] = [];
  for (const [hub, id] of [
    [first, local],
    [second, remote],
  ] as const) {
    hub.api.request = async (method, path, input) => {
      if (path === "/api/config") return input.schema.parse(KEPT_APART_CONFIG);
      assert.equal(method, "PUT");
      assert.equal(path, "/api/messaging/platforms/telegram");
      writes.push(id);
      return input.schema.parse({ ok: true, hot_served: true });
    };
  }
  const account = Date.now();
  const link = (botId: string) =>
    call(messagingRouter.telegramLink, { botId, token: botToken(account) }, as);
  const attempts = await Promise.allSettled([link(local), link(remote)]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  assert.ok(attempts.some((r) => r.status === "rejected" && conflict(r.reason)));
  const [winner] = writes;
  assert.ok(winner);
  const other = winner === local ? remote : local;
  assert.equal(writes.length, 1);
  const [row] = await db.select().from(channelOwner);
  assert.ok(row);
  assert.equal(row.botId, winner);
  assert.match(row.digest, /^[0-9a-f]{64}$/);
  assert.equal(row.digest, telegramIdentity(botToken(account)));
  assert.notEqual(row.digest, whatsappIdentity({ phone: String(account) }));
  await call(messagingRouter.turnOff, { botId: winner, channel: "telegram" }, as);
  await link(other);
  assert.deepEqual(writes, [winner, winner, other]);
});

test("a lost reply keeps both accounts reserved until the owning Bot confirms a change", async (t) => {
  const { db, first, second, local, remote, as } = await company(t);
  let lost = false;
  let writes = 0;
  const reads: Record<string, unknown> = {
    "/api/config": KEPT_APART_CONFIG,
    "/api/messaging/platforms": { platforms: [] },
    "/api/plugins/novogent/email/receiver": { state: "set", name: null },
  };
  first.api.request = async (_method, path, input) => {
    if (reads[path]) return input.schema.parse(reads[path]);
    writes++;
    if (lost) throw new Error("Lost acknowledgement");
    return input.schema.parse({ ok: true, hot_served: true });
  };
  second.api.request = async (_method, path, input) => {
    if (reads[path]) return input.schema.parse(reads[path]);
    writes++;
    return input.schema.parse({ ok: true, hot_served: true });
  };
  const old = randomUUID() + "@example.test";
  const next = randomUUID() + "@example.test";
  const change = (botId: string, address: string) =>
    call(
      messagingRouter.savePlatform,
      {
        botId,
        platform: "email",
        values: { EMAIL_ADDRESS: address },
      },
      as,
    );
  await change(local, old);
  lost = true;
  await assert.rejects(change(local, next));
  await assert.rejects(change(remote, old), conflict);
  await assert.rejects(change(remote, next.replace("example.test", "EXAMPLE.TEST")), conflict);
  assert.equal(writes, 2);
  assert.equal((await db.select().from(channelOwner)).length, 2);
  lost = false;
  await change(local, next);
  await change(remote, old);
  await call(messagingRouter.savePlatform, { botId: local, platform: "email", enabled: false }, as);
  await assert.rejects(change(remote, next), conflict);
  await call(
    messagingRouter.savePlatform,
    { botId: local, platform: "email", clear: ["EMAIL_ADDRESS"] },
    as,
  );
  await change(remote, next);
  assert.deepEqual(
    (await db.select().from(channelOwner)).map((r) => r.botId),
    [remote],
  );
  assert.equal(
    platformIdentity({ platform: "slack", values: { SLACK_BOT_TOKEN: randomUUID() }, clear: [] }),
    undefined,
  );
});

test("refusal rolls back only the attempted reservation and a stale disconnect cannot release a renewed one", async (t) => {
  const { db, local } = await company(t);
  const target = { botId: local, platform: "telegram" };
  const existing = telegramIdentity(botToken(Date.now()));
  const other = telegramIdentity(botToken(Date.now() + 1));
  await changeChannel(
    db,
    target,
    existing,
    async () => true,
    () => "applied",
  );
  await changeChannel(
    db,
    target,
    other,
    async () => false,
    () => "refused",
  );
  const [row] = await db.select().from(channelOwner);
  assert.ok(row);
  assert.equal(row.digest, existing);
  const updatedAt = new Date(row.updatedAt.getTime() + 1);
  await changeChannel(
    db,
    target,
    null,
    async () => {
      await db.update(channelOwner).set({ updatedAt }).where(eq(channelOwner.digest, existing));
    },
    () => "applied",
  );
  assert.deepEqual(await db.select().from(channelOwner), [{ ...row, updatedAt }]);
});

test("a WhatsApp scan on the second home stops before apply if the first already receives the number", async (t) => {
  const { first, second, local, remote, as } = await company(t);
  const phone = String(Date.now());
  const applied: string[] = [];
  for (const [hub, id] of [
    [first, local],
    [second, remote],
  ] as const) {
    hub.api.request = async (method, path, input) => {
      if (path === "/api/config") return input.schema.parse(KEPT_APART_CONFIG);
      if (method === "DELETE") return input.schema.parse(null);
      if (path.endsWith("/start"))
        return input.schema.parse({ pairing_id: "wa", status: "connected", account_phone: phone });
      assert.ok(path.endsWith("/wa/apply"));
      applied.push(id);
      return input.schema.parse({ ok: true, restart_started: true });
    };
  }
  const scan = async (botId: string) => {
    await call(messagingRouter.whatsAppStart, { botId, mode: "self" }, as);
    const setups = await call(messagingRouter.setups, { botId }, as);
    assert.ok(!("claim" in setups));
    return setups.whatsapp;
  };
  assert.equal((await scan(local))?.phase, "done");
  assert.equal((await scan(remote))?.failure, "elsewhere");
  assert.deepEqual(applied, [local]);
});

test("a previously enabled WhatsApp account is reserved but an old overview cannot undo a disconnect", async (t) => {
  const { db, local } = await company(t);
  const phone = String(Date.now());
  const channels = {
    whatsapp: {
      account: { phone, name: null },
      state: "on",
      mode: "self",
      username: null,
      problem: null,
      shared: false,
    },
  } as const;
  const target = { botId: local, platform: "whatsapp" };
  await observeWhatsApp(db, local, async () => ({ channels }));
  assert.deepEqual(
    (await db.select().from(channelOwner)).map((row) => row.digest),
    [whatsappIdentity({ phone })],
  );
  await observeWhatsApp(db, local, async () => {
    await changeChannel(
      db,
      target,
      null,
      async () => true,
      () => "applied",
    );
    return { channels };
  });
  assert.deepEqual(await db.select().from(channelOwner), []);
});
