import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import {
  dropOwner,
  limitSenders,
  readOwners,
  restartGateway,
  savePlatform,
  TelegramSetups,
  WhatsAppLinks,
} from "./messaging";

// Saving a Telegram bot or a WhatsApp link against Hermes 1.0.7's answers to the apply routes: its
// write guard refuses a managed install with a 409 of its own, which is final, while its other 409
// (the setup not ready yet) passes. Nothing reaches Telegram or WhatsApp.

type Answer = { body: unknown } | { refuse: HermesApiError };

/** An API host that answers each route from its list in turn, keeping the last, and logs each call. */
function fakeHub(given: Record<string, Answer[]>) {
  const routes: Record<string, Answer[]> = {
    "GET /api/config": [{ body: {} }],
    "PUT /api/config": [{ body: { ok: true } }],
    ...given,
  };
  const calls: string[] = [];
  const configs: unknown[] = [];
  const api = {
    request: async (
      method: string,
      path: string,
      options: { body?: unknown; schema: { parse: (value: unknown) => unknown } },
    ) => {
      const key = `${method} ${path}`;
      calls.push(key);
      if (key === "PUT /api/config") configs.push(options.body);
      const answers = routes[key] ?? [];
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      if (!answer) throw new HermesApiError("Not Found", 404, { detail: "Not Found" });
      if ("refuse" in answer) throw answer.refuse;
      return options.schema.parse(answer.body);
    },
  };
  const applies = () => calls.filter((call) => call.endsWith("/apply")).length;
  return {
    hub: { api, restarting: () => undefined } as unknown as HermesHub,
    applies,
    calls,
    configs,
  };
}

const writtenLimits = z.object({
  config: z.object({
    platforms: z.record(
      z.string(),
      z.object({
        extra: z.strictObject({
          allow_admin_from: z.array(z.string()),
          group_allow_admin_from: z.array(z.string()),
          user_allowed_commands: z.array(z.string()),
          group_user_allowed_commands: z.array(z.string()),
        }),
      }),
    ),
  }),
});

test("a platform's people are kept to ordinary commands before it is turned on", async () => {
  const { hub, calls, configs } = fakeHub({
    "PUT /api/messaging/platforms/slack": [{ body: { ok: true } }],
  });
  await savePlatform(hub, "ada", "slack", { enabled: true });
  assert.deepEqual(calls, [
    "GET /api/config",
    "PUT /api/config",
    "PUT /api/messaging/platforms/slack",
  ]);
  const extra = writtenLimits.parse(configs[0]).config.platforms.slack?.extra;
  assert.ok(extra);
  for (const admins of [extra.allow_admin_from, extra.group_allow_admin_from]) {
    assert.equal(admins.length, 1, "without an admin Hermes lets everybody run everything");
    assert.match(admins[0] ?? "", /^nobody-/);
  }
  for (const commands of [extra.user_allowed_commands, extra.group_user_allowed_commands]) {
    assert.ok(commands.includes("new") && commands.includes("stop"));
    for (const name of ["approvals", "approve", "yolo", "kanban", "pause", "model", "restart"])
      assert.ok(!commands.includes(name), name);
  }
  const refused = fakeHub({
    "PUT /api/config": [{ refuse: new HermesApiError("refused", 500, { detail: "no" }) }],
    "PUT /api/messaging/platforms/slack": [{ body: { ok: true } }],
  });
  await assert.rejects(savePlatform(refused.hub, "ada", "slack", { enabled: true }));
  assert.ok(!refused.calls.includes("PUT /api/messaging/platforms/slack"));
});

test("an operator's own lists stay, a known owner joins them, and turning off writes none", async () => {
  const lists = {
    allow_admin_from: "42, 43",
    group_allow_admin_from: [42],
    user_allowed_commands: ["status"],
    group_user_allowed_commands: ["status"],
  };
  const config = { body: { slack: lists, platforms: { slack: { extra: { mode: "x" } } } } };
  const { hub, calls, configs } = fakeHub({
    "GET /api/config": [config],
    "PUT /api/messaging/platforms/slack": [{ body: { ok: true } }],
  });
  await savePlatform(hub, "ada", "slack", { enabled: false });
  assert.deepEqual(calls.splice(0), ["PUT /api/messaging/platforms/slack"]);
  await savePlatform(hub, "ada", "slack", { owner: "44" });
  assert.deepEqual(writtenLimits.parse(configs[0]).config.platforms.slack?.extra, {
    allow_admin_from: ["42", "43", "44"],
    group_allow_admin_from: ["42", "44"],
    user_allowed_commands: ["status"],
    group_user_allowed_commands: ["status"],
  });
  await limitSenders(hub, "ada", "local");
  assert.equal(configs.length, 1);
  assert.deepEqual(await readOwners(hub, "ada", ["slack", "discord"]), { slack: ["42", "43"] });
  await savePlatform(hub, "ada", "slack", { removeOwner: "42" });
  const left = writtenLimits.parse(configs[1]).config.platforms.slack?.extra;
  assert.deepEqual(left?.allow_admin_from, ["43"]);
  assert.match(String(left?.group_allow_admin_from), /^nobody-/, "an empty list lets everybody");
  assert.deepEqual(await dropOwner(hub, "ada", "slack", "99"), []);
  assert.deepEqual(await dropOwner(hub, "ada", "slack", "43"), [{ id: "43", named: false }]);
  assert.equal(configs.length, 3, "somebody who was not named changes nothing");
});

test("a restart limits the people of the platforms that are on before Hermes reads them again", async () => {
  const card = { configured: true, gateway_running: true };
  const { hub, calls, configs } = fakeHub({
    "GET /api/messaging/platforms": [
      {
        body: {
          platforms: [
            { ...card, id: "slack", enabled: true },
            { ...card, id: "discord", enabled: false },
          ],
        },
      },
    ],
    "POST /api/gateway/restart": [{ body: { ok: true } }],
  });
  await restartGateway(hub, "ada");
  assert.deepEqual(calls, [
    "GET /api/messaging/platforms",
    "GET /api/config",
    "PUT /api/config",
    "POST /api/gateway/restart",
  ]);
  assert.deepEqual(Object.keys(writtenLimits.parse(configs[0]).config.platforms), ["slack"]);
  const unread = fakeHub({ "POST /api/gateway/restart": [{ body: { ok: true } }] });
  await restartGateway(unread.hub, "ada");
  assert.ok(unread.calls.includes("POST /api/gateway/restart"), "a channel turned off still stops");
});

const settled = async <T>(read: () => T, done: (value: T) => boolean): Promise<T> => {
  const end = Date.now() + 5_000;
  while (!done(read()) && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 10));
  return read();
};

const expiresAt = () => new Date(Date.now() + 10 * 60_000).toISOString();

test("a cancelled setup cannot deliver its result to a namesake", async (t) => {
  const { hub, applies } = fakeHub({
    "POST /api/messaging/telegram/onboarding/start": [
      { body: { pairing_id: "old", deep_link: "https://example.test/old" } },
    ],
    "POST /api/messaging/whatsapp/onboarding/start": [
      { body: { pairing_id: "old", status: "connected" } },
      { body: { pairing_id: "new", status: "waiting" } },
    ],
  });
  const telegram = new TelegramSetups(hub);
  const links = new WhatsAppLinks(hub);
  t.after(() => {
    telegram.close();
    links.close();
  });
  const old = telegram.start("ada", "Ada");
  telegram.cancel("ada");
  links.start("ada", "bot");
  links.cancel("ada");
  links.start("ada", "bot");
  await assert.rejects(old, /did not start/);
  assert.equal(telegram.get("ada"), null);
  assert.equal(applies(), 0);
  assert.equal(links.get("ada")?.phase, "waiting");
});

test("a managed Hermes's refusal to save a Telegram bot is final; a bot not ready yet is looked at again", async (t) => {
  const telegram = (apply: Answer[]) =>
    fakeHub({
      "POST /api/messaging/telegram/onboarding/start": [
        {
          body: {
            pairing_id: "pair-1",
            deep_link: "https://t.me/setup_bot?start=pair-1",
            expires_at: expiresAt(),
          },
        },
      ],
      "GET /api/messaging/telegram/onboarding/pair-1": [
        { body: { status: "ready", bot_username: "bora_bot", owner_user_id: "4242" } },
      ],
      "POST /api/messaging/telegram/onboarding/pair-1/apply": apply,
      "GET /api/messaging/platforms": [{ body: { platforms: [] } }],
    });
  const running = (phase: string | undefined) => phase === "waiting" || phase === "saving";

  const managed = telegram([
    {
      refuse: new HermesApiError("refused", 409, {
        detail:
          "Cannot save Telegram setup: this Hermes installation is managed by Homebrew. Use your package manager to upgrade or reinstall Hermes.",
      }),
    },
  ]);
  const refused = new TelegramSetups(managed.hub, { pollMs: 10 });
  t.after(() => refused.close());
  await refused.start("bora", "Bora");
  const failed = await settled(
    () => refused.get("bora"),
    (setup) => !running(setup?.phase),
  );
  assert.equal(failed?.phase, "failed");
  assert.equal(failed?.failure, "not_saved");
  assert.equal(managed.applies(), 1, "a managed refusal is not asked again");

  const notReady = telegram([
    {
      refuse: new HermesApiError("refused", 409, { detail: "Telegram setup is not ready yet." }),
    },
    { body: { ok: true, bot_username: "bora_bot", restart_started: true } },
  ]);
  const saved = new TelegramSetups(notReady.hub, { pollMs: 10 });
  t.after(() => saved.close());
  await saved.start("bora", "Bora");
  const done = await settled(
    () => saved.get("bora"),
    (setup) => !running(setup?.phase),
  );
  assert.equal(done?.phase, "done");
  assert.equal(done?.restart, "started");
  assert.equal(notReady.applies(), 2);
  assert.deepEqual(
    writtenLimits.parse(notReady.configs[0]).config.platforms.telegram?.extra.allow_admin_from,
    ["4242"],
    "the person who made the bot runs every command",
  );
});

test("a WhatsApp link an administrator's lock refuses is not saved; one still connecting is applied again", async (t) => {
  const whatsapp = (apply: Answer[]) =>
    fakeHub({
      "POST /api/messaging/whatsapp/onboarding/start": [
        {
          body: {
            pairing_id: "wa-1",
            status: "connected",
            expires_at: expiresAt(),
            account_name: "Bora's phone",
            account_phone: "15551234567",
          },
        },
      ],
      "POST /api/messaging/whatsapp/onboarding/wa-1/apply": apply,
    });
  const running = (phase: string | undefined) =>
    phase === "starting" || phase === "installing" || phase === "waiting" || phase === "saving";

  const locked = whatsapp([
    {
      refuse: new HermesApiError("refused", 409, {
        detail:
          "Cannot set WHATSAPP_ENABLED: it is managed by your administrator (/etc/hermes/managed/.env) and cannot be changed.",
      }),
    },
  ]);
  const refused = new WhatsAppLinks(locked.hub, { pollMs: 10 });
  t.after(() => refused.close());
  refused.start("bora", "bot");
  const pending = await settled(() => refused.pendingClaim("bora"), Boolean);
  assert.ok(pending);
  assert.equal(locked.applies(), 0);
  assert.ok(!JSON.stringify(refused.get("bora")).includes(pending));
  await refused.decide("bora", pending, true);
  const failed = await settled(
    () => refused.get("bora"),
    (link) => !running(link?.phase),
  );
  assert.equal(failed?.phase, "failed");
  assert.equal(failed?.failure, "not_saved");
  assert.equal(locked.applies(), 1, "a managed refusal is not asked again");

  const connecting = whatsapp([
    {
      refuse: new HermesApiError("refused", 409, {
        detail: "WhatsApp setup is not connected yet.",
      }),
    },
    { body: { ok: true, restart_started: true } },
  ]);
  const linked = new WhatsAppLinks(connecting.hub, { pollMs: 10 });
  t.after(() => linked.close());
  linked.start("bora", "bot");
  const approved = await settled(() => linked.pendingClaim("bora"), Boolean);
  assert.ok(approved);
  assert.equal(await linked.decide("bora", pending, true), null, "another home has no authority");
  assert.equal(connecting.applies(), 0);
  await linked.decide("bora", approved, true);
  assert.equal(await linked.decide("bora", approved, true), null, "a claim can only be used once");
  const done = await settled(
    () => linked.get("bora"),
    (link) => !running(link?.phase),
  );
  assert.equal(done?.phase, "done");
  assert.equal(connecting.applies(), 2);
});

test("a previous approval cannot enable a replacement link or one declined by the company", async (t) => {
  const { hub, applies } = fakeHub({
    "POST /api/messaging/whatsapp/onboarding/start": [
      { body: { pairing_id: "first", status: "connected", account_phone: String(Date.now()) } },
      {
        body: { pairing_id: "second", status: "connected", account_phone: String(Date.now() + 1) },
      },
    ],
  });
  const links = new WhatsAppLinks(hub);
  t.after(() => links.close());
  links.start("ada", "bot");
  const first = await settled(() => links.pendingClaim("ada"), Boolean);
  assert.ok(first);
  links.cancel("ada");
  links.start("ada", "bot");
  const second = await settled(() => links.pendingClaim("ada"), Boolean);
  assert.ok(second);
  assert.equal(await links.decide("ada", first, true), null);
  assert.equal((await links.decide("ada", second, false))?.failure, "elsewhere");
  assert.equal(await links.decide("ada", second, true), null);
  assert.equal(applies(), 0);
});
