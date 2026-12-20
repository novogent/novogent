import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotAvatar } from "@novogent/api/schemas/bots";
import { defaultAvatar, plainLook } from "@novogent/avatar";

import { draftAvatar, sameAvatar } from "./avatar.ts";

const CAT: BotAvatar = { ...plainLook("cat"), skin: "2101" };

test("a draft without a look shows the one its Bot's id picks", () => {
  assert.deepEqual(draftAvatar(null, "mira"), defaultAvatar("mira"));
  assert.deepEqual(draftAvatar(CAT, "mira"), CAT);
});

test("anything else in it makes another look", () => {
  assert.equal(sameAvatar(CAT, { ...CAT }), true);
  assert.equal(sameAvatar(CAT, { ...CAT, skin: null }), false);
  assert.equal(sameAvatar(CAT, { ...CAT, moments: { done: "wink" } }), false);
  assert.equal(sameAvatar(CAT, null), false);
});
