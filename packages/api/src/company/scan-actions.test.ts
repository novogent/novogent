import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import type { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { runAction } from "../bot-calls";
import { messagingRouter } from "../routers/messaging";
import { KEPT_APART_CONFIG } from "./apart.fixtures";
import { enrollmentFixture } from "./enrollment.fixtures";
import { scanAction } from "./scan-actions";

/** Leave both setup managers running against synthetic codes from their own Hermes API. */
function codesFor(hub: HermesHub) {
  const telegram = randomUUID();
  const link = `https://example.test/${randomUUID()}`;
  const whatsapp = randomUUID();
  const started: unknown[] = [];
  hub.api.request = async (method, path, input) => {
    if (method === "DELETE") return input.schema.parse(null);
    if (path === "/api/config") return input.schema.parse(KEPT_APART_CONFIG);
    if (path === "/api/messaging/platforms") return input.schema.parse({ platforms: [] });
    if (path === "/api/messaging/telegram/onboarding/start") {
      return input.schema.parse({ pairing_id: "tg", deep_link: link, qr_payload: telegram });
    }
    if (path === "/api/messaging/whatsapp/onboarding/start") {
      started.push(input.body);
      return input.schema.parse({ pairing_id: "wa", status: "waiting", qr_payload: whatsapp });
    }
    throw new Error("Unexpected setup call");
  };
  return { telegram, link, whatsapp, started };
}

test("a scan starts, stays visible and cancels only on the chosen namesake's installation", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const local = codesFor(first);
  const remote = codesFor(second);
  await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const server = { db, installations, hermes: installations.resolve, trustedOrigins: [] };
  const as = { context: { ...server, session: owner } };
  const watch = t.mock.method(second.channelSetups.whatsapp, "get");
  for (const [botId, codes] of [
    [a.id, local],
    [b.id, remote],
  ] as const) {
    const start = await call(messagingRouter.telegramStart, { botId, name: "Service" }, as);
    assert.ok(start.ok && start.setup.qr === codes.telegram && start.setup.link === codes.link);
    const link = await call(
      messagingRouter.whatsAppStart,
      { botId, mode: "self", fresh: true },
      as,
    );
    assert.equal(link.mode, "self");
    assert.deepEqual(codes.started, [
      { mode: "self-chat", profile: "default", reset_session: true },
    ]);
  }
  const target = { botId: b.id, watching: true };
  const shown = await call(messagingRouter.setups, target, as);
  assert.ok(shown.whatsapp?.qr === remote.whatsapp && shown.telegram?.qr === remote.telegram);
  assert.deepEqual(watch.mock.calls.at(-1)?.arguments, ["default", true]);
  const member = await testPerson(db, "member", { on: [a.id, b.id] });
  assert.deepEqual(
    await call(messagingRouter.setups, target, { context: { ...server, session: member } }),
    {
      telegram: null,
      whatsapp: null,
    },
  );
  const reply = await runAction(
    server,
    { profile: a.id, person: owner.user },
    {
      action: "messaging.setups",
      input: { botId: b.id },
    },
  );
  const hidden = JSON.stringify(reply.result);
  assert.match(hidden, /\[hidden: a person sees it in the app\]/);
  assert.ok(
    ![remote.link, remote.telegram, remote.whatsapp].some((value) => hidden.includes(value)),
  );
  assert.deepEqual(watch.mock.calls.at(-1)?.arguments, ["default", false]);
  await call(messagingRouter.telegramCancel, { botId: b.id }, as);
  await call(messagingRouter.whatsAppCancel, { botId: b.id }, as);
  assert.deepEqual(await call(messagingRouter.setups, target, as), {
    telegram: null,
    whatsapp: null,
  });
  const remaining = await call(messagingRouter.setups, { botId: a.id }, as);
  assert.ok(remaining.telegram?.qr === local.telegram && remaining.whatsapp?.qr === local.whatsapp);
});

test("the scan action cannot redirect a setup or return the contents of a failed start", async (t) => {
  assert.equal(scanAction.safeParse({ op: "telegramCancel", profile: "other" }).success, false);
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const [, remote] = await roster();
  assert.ok(remote);
  const marker = randomUUID();
  second.api.request = async (_method, path, { schema }) => {
    if (path === "/api/config") return schema.parse(KEPT_APART_CONFIG);
    throw new Error(marker);
  };
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
    session: owner,
  };
  const reply = await call(
    messagingRouter.telegramStart,
    { botId: remote.id, name: "Service" },
    { context },
  );
  assert.deepEqual(reply, { ok: false, reason: "unreachable" });
});
