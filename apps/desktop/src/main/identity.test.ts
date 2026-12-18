import assert from "node:assert/strict";
import { test } from "node:test";

import { defaultHome } from "@novogent/installer";

import { appName, localHome, quickChatShortcut } from "./identity.ts";

test("a development run is an app of its own beside the installed one", () => {
  assert.equal(localHome(true, {}), defaultHome({}));
  assert.equal(localHome(false, {}), `${defaultHome({})}-dev`);
  assert.notEqual(appName(false), appName(true));
  assert.notEqual(quickChatShortcut(false), quickChatShortcut(true));
});

test("NOVOGENT_HOME names the installation for either run", () => {
  assert.equal(localHome(false, { NOVOGENT_HOME: "/srv/company" }), "/srv/company");
});
