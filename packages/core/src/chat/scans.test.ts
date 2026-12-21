import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChannelSetups } from "@novogent/api/schemas/messaging";
import type { ScanRequest } from "@novogent/api/schemas/scan-requests";

import { scanCardView, scanFailureKey } from "./scans.ts";

const NOW = 1_000_000;

const request = (change: Partial<Extract<ScanRequest, { state: "open" }>> = {}): ScanRequest => ({
  state: "open",
  revision: "d096388a-24aa-4ca2-bd56-1c118254fb24",
  action: "messaging.whatsAppStart",
  app: "whatsapp",
  botId: "ada",
  mode: "spare",
  reason: "So customers reach Ada",
  allowed: true,
  following: false,
  ended: null,
  ...change,
});

const waiting: ChannelSetups = {
  telegram: null,
  whatsapp: {
    phase: "waiting",
    mode: "spare",
    qr: "2@code",
    expiresAt: NOW + 60_000,
    account: null,
    failure: null,
    restart: null,
  },
};

test("the owner's card shows the code while its link runs, and how the link ended once it did", () => {
  assert.equal(scanCardView(request(), null, null, NOW).kind, "ready");
  const shown = scanCardView(request({ following: true }), waiting, "started", NOW);
  assert.ok(shown.kind === "waiting");
  assert.deepEqual([shown.qr, shown.expiresAt], ["2@code", NOW + 60_000]);
  // Past its time the code reads expired, whatever the last read said.
  assert.equal(
    scanCardView(request({ following: true }), waiting, null, NOW + 61_000).kind,
    "expired",
  );
  const ended = request({
    ended: {
      call: "call-1",
      app: "whatsapp",
      outcome: "failed",
      account: null,
      username: null,
      failure: "busy",
    },
  });
  assert.deepEqual(scanCardView(ended, null, null, NOW), {
    action: "messaging.whatsAppStart",
    app: "whatsapp",
    botId: "ada",
    mode: "spare",
    reason: "So customers reach Ada",
    kind: "failed",
    failure: "messaging.whatsapp.failure.busy",
  });
});

test("a member sees who may start an owner's link, never its code, and the account once it is linked", () => {
  const member = request({ allowed: false, following: true });
  assert.deepEqual(scanCardView(member, waiting, null, NOW), {
    action: "messaging.whatsAppStart",
    app: "whatsapp",
    botId: "ada",
    mode: "spare",
    reason: "So customers reach Ada",
    kind: "forbidden",
    following: true,
  });
  const account = { name: "Ada", phone: "905551112233" };
  const linked = request({
    allowed: false,
    ended: { call: "c", app: "whatsapp", outcome: "done", account, username: null, failure: null },
  });
  const done = scanCardView(linked, null, null, NOW);
  assert.ok(done.kind === "done");
  assert.deepEqual(done.account, account);
});

test("why a link failed reads as its own app's sentence", () => {
  assert.equal(scanFailureKey("telegram", "service"), "messaging.telegram.startFailed.service");
  assert.equal(scanFailureKey("telegram", "claimed"), "messaging.telegram.failure.claimed");
  assert.equal(scanFailureKey("telegram", "busy"), "messaging.telegram.startFailed.unknown");
  assert.equal(scanFailureKey("whatsapp", null), "messaging.whatsapp.failure.unknown");
});
