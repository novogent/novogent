import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { TelegramSetups, WhatsAppLinks } from "./messaging";

// Saving a Telegram bot or a WhatsApp link against Hermes 1.0.7's answers to the apply routes: its
// write guard refuses a managed install with a 409 of its own, which is final, while its other 409
// (the setup not ready yet) passes. Nothing reaches Telegram or WhatsApp.

type Answer = { body: unknown } | { refuse: HermesApiError };

/** An API host that answers each route from its list in turn, keeping the last, and logs each call. */
function fakeHub(routes: Record<string, Answer[]>) {
  const calls: string[] = [];
  const api = {
    request: async (
      method: string,
      path: string,
      options: { schema: { parse: (value: unknown) => unknown } },
    ) => {
      const key = `${method} ${path}`;
      calls.push(key);
      const answers = routes[key] ?? [];
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      if (!answer) throw new HermesApiError("Not Found", 404, { detail: "Not Found" });
      if ("refuse" in answer) throw answer.refuse;
      return options.schema.parse(answer.body);
    },
  };
  const applies = () => calls.filter((call) => call.endsWith("/apply")).length;
  return { hub: { api } as unknown as HermesHub, applies };
}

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
