import assert from "node:assert/strict";
import { test } from "node:test";

import type { Bot } from "@novogent/api/schemas/bots";
import { plainLook } from "@novogent/avatar";

import { deviceLabel, startedWaiting, type PersonNeed } from "./needs.ts";

const bot = (id: string): Bot => ({
  id,
  profileName: id,
  name: id.toUpperCase(),
  description: "",
  hue: null,
  template: null,
  section: null,
  model: null,
  isDefault: false,
  avatar: plainLook(),
  image: null,
});

const card = (id: string, topic: string | null = null): PersonNeed => ({
  conversation: topic ? `${id}/${topic}` : id,
  bot: bot(id),
  topic,
  kind: topic ? null : "approval",
});

test("only a Bot that starts waiting is toasted, never at the first look or on screen", () => {
  const first = startedWaiting(null, [card("ada")], null);
  assert.deepEqual(first.fresh, [], "already waiting when the app opened");
  const next = startedWaiting(first.now, [card("ada"), card("bora"), card("cem")], "cem");
  assert.deepEqual(
    next.fresh.map((each) => each.bot.id),
    ["bora"],
  );
  const again = startedWaiting(next.now, [card("bora")], null);
  assert.deepEqual(again.fresh, [], "still waiting is not news");
  const back = startedWaiting(again.now, [card("ada"), card("bora")], null);
  assert.deepEqual(
    back.fresh.map((each) => each.bot.id),
    ["ada"],
    "waiting again after it stopped is",
  );
});

test("a question in a topic is news while another chat of the Bot is on screen", () => {
  const waiting = [card("ada", "t1")];
  assert.equal(startedWaiting(new Set(), waiting, "ada").fresh.length, 1);
  assert.equal(startedWaiting(new Set(), waiting, "ada/t1").fresh.length, 0);
});

test("a device is named by its browser and system", () => {
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36",
    ),
    "Chrome · Android",
  );
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    ),
    "Safari · iPhone",
  );
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0",
    ),
    "Edge · Windows",
  );
  assert.equal(deviceLabel("curl/8"), null);
});
