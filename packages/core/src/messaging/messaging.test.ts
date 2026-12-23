import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  AccessRequest,
  Channel,
  MessagingOverview,
  Platform,
  TelegramSetup,
} from "@novogent/api/schemas/messaging";

import { qrCode } from "./qr.ts";
import { shownRequests } from "./requests.ts";
import {
  accountLabel,
  channelStatus,
  countdown,
  effectiveTelegram,
  messagingTileNote,
  overviewPollMs,
  personName,
  phoneLabel,
  requestAge,
  telegramBotLink,
  whatsAppChatLink,
} from "./words.ts";

const off: Channel = {
  state: "off",
  problem: null,
  shared: false,
  username: null,
  mode: null,
  account: null,
};
const overview = (
  telegram: Partial<Channel> = {},
  whatsapp: Partial<Channel> = {},
  platforms: Platform[] = [],
): MessagingOverview => ({
  canManage: true,
  gateway: "running",
  restartNeeded: false,
  channels: { telegram: { ...off, ...telegram }, whatsapp: { ...off, ...whatsapp } },
  platforms,
  rules: {},
  owners: {},
  accounts: {},
  provesSender: [],
});
const slack = (state: Platform["state"]): Platform => ({
  id: "slack",
  name: "Slack",
  description: "",
  guide: null,
  state,
  problem: null,
  configured: state !== "incomplete",
  shared: false,
  hermesSays: null,
  homeChannel: null,
  fields: [],
});
const setup = (phase: TelegramSetup["phase"]): TelegramSetup => ({
  phase,
  link: "https://t.me/example",
  qr: "https://t.me/example",
  expiresAt: Date.now() + 60_000,
  username: null,
  failure: null,
  restart: null,
});

test("the Messaging tile puts a setup under way before how the channels stand", () => {
  assert.equal(messagingTileNote(overview(), undefined).key, "messaging.tile.off");
  assert.deepEqual(messagingTileNote(overview({ state: "on" }), undefined), {
    key: "messaging.tile.on",
    live: true,
  });
  assert.equal(
    messagingTileNote(overview({ state: "on" }), { telegram: setup("waiting"), whatsapp: null })
      .key,
    "messaging.tile.waiting",
  );
  assert.equal(
    messagingTileNote(overview(), {
      telegram: null,
      whatsapp: {
        phase: "installing",
        mode: "spare",
        qr: null,
        expiresAt: null,
        account: null,
        failure: null,
        restart: null,
      },
    }).key,
    "messaging.tile.linking",
  );
  assert.equal(
    messagingTileNote(overview(), { telegram: setup("failed"), whatsapp: null }).key,
    "messaging.tile.unfinished",
  );
  assert.equal(
    messagingTileNote(overview({ state: "problem", problem: "gateway_off" }), undefined).key,
    "messaging.tile.problem",
  );
  // Messaging off: the channel is set up, but no green light.
  const stopped = { ...overview({ state: "on" }), gateway: "stopped" as const };
  assert.deepEqual(messagingTileNote(stopped, undefined), {
    key: "messaging.tile.on",
    live: false,
  });
});

test("a channel's line names the bot or the linked number when it is on", () => {
  assert.deepEqual(channelStatus({ ...off, state: "on", username: "ada_bot" }), {
    status: { key: "messaging.status.onAs", values: { username: "ada_bot" } },
    tone: "on",
  });
  assert.deepEqual(
    channelStatus({ ...off, state: "on", account: { name: "Ada", phone: "15551234567" } }).status,
    { key: "messaging.status.onWith", values: { account: "+1 555 123 4567" } },
  );
  assert.equal(channelStatus({ ...off, state: "starting" }).tone, "settling");
  assert.equal(
    channelStatus({ ...off, state: "problem", problem: "unlinked" }).status.key,
    "messaging.status.unlinked",
  );
  assert.equal(channelStatus({ ...off, shared: true }).status.key, "messaging.status.shared");
});

test("another platform counts for the tile and the page as Telegram and WhatsApp do", () => {
  assert.deepEqual(messagingTileNote(overview({}, {}, [slack("on")]), undefined), {
    key: "messaging.tile.on",
    live: true,
  });
  assert.deepEqual(channelStatus(slack("incomplete")), {
    status: { key: "messaging.status.incomplete" },
    tone: "settling",
  });
  assert.equal(overviewPollMs(overview({}, {}, [slack("starting")])), 3000);
  assert.equal(overviewPollMs(overview({}, {}, [slack("incomplete")])), false);
});

test("people are named by what their platform gave, never by a WhatsApp id", () => {
  assert.deepEqual(personName({ platform: "whatsapp", userName: " Sam ", userId: "1555" }), {
    name: "Sam",
  });
  assert.deepEqual(personName({ platform: "whatsapp", userName: "", userId: "98765@lid" }), {
    key: "messaging.person.someone",
    values: { platform: "WhatsApp" },
  });
  assert.deepEqual(personName({ platform: "telegram", userName: "", userId: "42" }), {
    key: "messaging.person.telegram",
    values: { id: "42" },
  });
});

const request = (requestId: string, at: number, botId = "ada"): AccessRequest => ({
  botId,
  platform: "whatsapp",
  requestId,
  userName: "",
  userId: requestId,
  at,
});

test("requests show newest first, without the ones put aside, keeping a just-allowed one in place", () => {
  const all = [request("old", 1), request("new", 3), request("hidden", 2)];
  const hidden = new Set(["ada\nwhatsapp\nhidden"]);
  assert.deepEqual(
    shownRequests(all, [], hidden).map((r) => r.requestId),
    ["new", "old"],
  );
  const shown = shownRequests(all, [request("hidden", 2)], hidden);
  assert.deepEqual(
    shown.map((r) => [r.requestId, r.allowed]),
    [
      ["new", false],
      ["hidden", true],
      ["old", false],
    ],
  );
  assert.deepEqual(
    shownRequests([request("a", 1, "ada"), request("b", 1, "bora")], [], new Set(), "bora").map(
      (r) => r.requestId,
    ),
    ["b"],
  );
});

test("times and numbers read the way a person says them", () => {
  const now = 1_800_000_000_000;
  assert.deepEqual(requestAge(now - 20_000, now), { key: "messaging.age.now" });
  assert.deepEqual(requestAge(now - 5 * 60_000, now), { key: "messaging.age.minutes", count: 5 });
  assert.deepEqual(requestAge(now - 61 * 60_000, now), { key: "messaging.age.hour" });
  assert.equal(countdown(581_000), "9:41");
  assert.equal(countdown(-5), "0:00");
  assert.equal(phoneLabel("447700900123"), "+447700900123");
  assert.equal(phoneLabel(""), null);
  assert.equal(accountLabel({ name: "Ada", phone: null }), "Ada");
  assert.equal(telegramBotLink("@ada_bot"), "https://t.me/ada_bot");
  assert.equal(whatsAppChatLink("+1 555 123 4567"), "https://wa.me/15551234567");
});

test("a code past its time reads as expired, and the page looks again only while a channel settles", () => {
  const late = { ...setup("waiting"), expiresAt: 1000 };
  assert.equal(effectiveTelegram(late, 2000).phase, "expired");
  assert.equal(effectiveTelegram(setup("saving"), 2000).phase, "saving");
  assert.equal(overviewPollMs(overview({ state: "starting" })), 3000);
  assert.equal(overviewPollMs(overview({ state: "on" })), false);
});

test("a QR code is one path of the dark modules on a square grid", () => {
  const code = qrCode("https://t.me/example_bot?start=abc");
  assert.ok(code.size >= 21 && (code.size - 17) % 4 === 0, `size ${code.size}`);
  assert.match(code.path, /^(M\d+ \d+h\d+v1h-\d+z)+$/);
  // The top-left finder pattern starts with a full row of seven dark modules.
  assert.ok(code.path.startsWith("M0 0h7v1h-7z"));
  assert.notEqual(qrCode("another value").path, code.path);
});
