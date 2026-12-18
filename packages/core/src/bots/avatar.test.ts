import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotAvatar } from "@novogent/api/schemas/bots";
import { defaultAvatar } from "@novogent/avatar";

import { draftAvatar, sameAvatar } from "./avatar.ts";
import { BOT_TEMPLATES, templateAvatar } from "./templates.ts";

const CHEF: BotAvatar = {
  body: "round",
  eyes: "pill",
  head: "chef-hat",
  face: null,
  neck: null,
  color: null,
};

test("a draft without a look shows the one its Bot's id picks", () => {
  assert.deepEqual(draftAvatar(null, "mira"), defaultAvatar("mira"));
  assert.deepEqual(draftAvatar(CHEF, "mira"), CHEF);
});

test("only a different part or colour makes another look", () => {
  assert.equal(sameAvatar(CHEF, { ...CHEF }), true);
  assert.equal(sameAvatar(CHEF, { ...CHEF, head: null }), false);
  assert.equal(sameAvatar(CHEF, { ...CHEF, color: "#e5536b" }), false);
  assert.equal(sameAvatar(CHEF, null), false);
});

test("each template dresses its Bot for its trade, in the Bot's hue", () => {
  const looks = BOT_TEMPLATES.map(templateAvatar);
  assert.ok(looks.every((look) => look.color === null));
  assert.ok(
    looks.every((look) => look.head || look.face || look.neck),
    "every one wears something",
  );
  assert.equal(new Set(looks.map((look) => JSON.stringify(look))).size, looks.length);
});
