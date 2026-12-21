import assert from "node:assert/strict";
import { test } from "node:test";

import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState } from "@novogent/api/schemas/setup";
import { plainLook } from "@novogent/avatar";

import {
  canShow,
  firstMissing,
  inUse,
  isFresh,
  isShaped,
  NO_WELCOME_MEMORY,
  parseWelcomeMemory,
  serializeWelcomeMemory,
  shouldWelcome,
  withLooked,
  withSkipped,
  type WelcomeMemory,
} from "./flow.ts";

// States shaped like `setup.state` on a new installation and on the development Hermes.

const main = (over: Partial<Bot> = {}): Bot => ({
  id: "default",
  profileName: "default",
  name: "default",
  description: "",
  hue: null,
  template: null,
  section: null,
  model: null,
  isDefault: true,
  avatar: plainLook(),
  image: null,
  ...over,
});

/** A Hermes just installed: the main Bot alone, nobody has talked to it, no model yet. */
const fresh = (over: Partial<SetupState> = {}): SetupState => ({
  canSetUp: true,
  model: "missing",
  main: main(),
  bots: [{ id: "default", chats: 0 }],
  chats: 0,
  ...over,
});

/** The development Hermes: a model, ada and bora, and their chats. */
const inUseState = (over: Partial<SetupState> = {}): SetupState =>
  fresh({
    model: "ready",
    bots: [
      { id: "default", chats: 0 },
      { id: "ada", chats: 2 },
      { id: "bora", chats: 1 },
    ],
    chats: 3,
    ...over,
  });

const remember = (...skipped: WelcomeMemory["skipped"]): WelcomeMemory => ({
  seen: true,
  looked: true,
  skipped,
});

test("a new device picks its language and look first, unless the welcome has nothing to show", () => {
  assert.equal(firstMissing(fresh(), NO_WELCOME_MEMORY), "look");
  assert.equal(firstMissing(inUseState(), NO_WELCOME_MEMORY), "look", "then the Bots arrive");
  assert.equal(firstMissing(fresh({ canSetUp: false }), NO_WELCOME_MEMORY), "look");
  assert.equal(firstMissing(inUseState({ canSetUp: false }), NO_WELCOME_MEMORY), "home");
  assert.equal(firstMissing(fresh(), withLooked(NO_WELCOME_MEMORY)), "connect");
  assert.equal(canShow("look", inUseState()), true);
});

test("a new installation's owner connects a model, then meets the main Bot", () => {
  assert.equal(firstMissing(fresh(), remember()), "connect");
  assert.equal(firstMissing(fresh({ model: "ready" }), remember()), "done");
  assert.equal(
    firstMissing(fresh({ model: "unknown" }), remember()),
    "done",
    "a model Hermes could not check does not hold the owner at the connect step",
  );
});

test("an installation already in use greets its Bots instead of making one", () => {
  assert.equal(firstMissing(inUseState(), remember()), "arrived");
  assert.equal(
    firstMissing(fresh({ model: "ready", chats: 4 }), remember()),
    "arrived",
    "the main Bot alone, but someone has talked to it",
  );
  assert.equal(
    firstMissing(fresh({ model: "ready", main: main({ name: "Juniper", hue: 190 }) }), remember()),
    "arrived",
    "a main Bot another app already named is kept",
  );
  assert.equal(firstMissing(inUseState({ model: "missing" }), remember()), "connect");
});

test("a skipped step is not offered again on the same device", () => {
  assert.equal(firstMissing(fresh(), remember("connect")), "done");
  assert.equal(firstMissing(fresh({ canSetUp: false }), remember("waiting")), "home");
});

test("a member never gets setup steps, only the note while the owner is not done", () => {
  const member = { canSetUp: false };
  assert.equal(firstMissing(fresh(member), remember()), "waiting");
  assert.equal(firstMissing(fresh({ ...member, model: "ready" }), remember()), "waiting");
  assert.equal(firstMissing(fresh(member), remember("waiting")), "home");
  assert.equal(firstMissing(inUseState(member), remember()), "home");
  assert.equal(canShow("connect", fresh(member)), false);
  assert.equal(canShow("done", fresh(member)), false, "the main Bot is the owner's to shape");
  assert.equal(canShow("waiting", fresh(member)), true);
  assert.equal(canShow("waiting", inUseState(member)), false);
});

test("the home sends a person to the welcome only while a setup step is open", () => {
  assert.equal(shouldWelcome(fresh(), NO_WELCOME_MEMORY), true);
  assert.equal(shouldWelcome(inUseState(), NO_WELCOME_MEMORY), false, "never held at the door");
  assert.equal(shouldWelcome(fresh(), remember("connect")), true, "the main Bot still waits");
  assert.equal(shouldWelcome(fresh({ canSetUp: false }), NO_WELCOME_MEMORY), true);
  assert.equal(shouldWelcome(inUseState({ model: "unknown" }), NO_WELCOME_MEMORY), false);
});

test("a step that no longer fits gives way: a connected model, a main Bot someone uses", () => {
  assert.equal(canShow("connect", fresh()), true);
  assert.equal(canShow("connect", fresh({ model: "ready" })), false);
  assert.equal(
    firstMissing(fresh({ model: "ready", chats: null }), remember()),
    "arrived",
    "an uncounted Hermes may be in use: its main Bot is not reshaped",
  );
  assert.equal(canShow("done", inUseState()), true);
  assert.equal(canShow("arrived", fresh()), true);
});

test("a shaped Bot is one someone gave a look, a purpose or a name", () => {
  assert.equal(isShaped(main()), false);
  assert.equal(isShaped(main({ id: `b~${"a".repeat(32)}` })), false);
  assert.equal(isShaped(main({ hue: 0 })), true);
  assert.equal(isShaped(main({ template: "researcher" })), true);
  assert.equal(isShaped(main({ description: "Runs the books" })), true);
  assert.equal(isShaped(main({ name: "Atlas" })), true);
  assert.equal(isFresh(fresh()), true);
  assert.equal(inUse(fresh()), false);
  assert.equal(inUse(fresh({ chats: null })), false);
});

test("the device's memory survives a round trip and shrugs off what it cannot read", () => {
  const memory = withSkipped(withSkipped(remember(), "connect"), "connect");
  assert.deepEqual(
    memory,
    { seen: true, looked: true, skipped: ["connect"] },
    "a step is skipped once",
  );
  assert.deepEqual(parseWelcomeMemory(serializeWelcomeMemory(memory)), memory);
  assert.deepEqual(parseWelcomeMemory(null), NO_WELCOME_MEMORY);
  assert.deepEqual(parseWelcomeMemory("{nope"), NO_WELCOME_MEMORY);
  assert.deepEqual(parseWelcomeMemory("[]"), NO_WELCOME_MEMORY);
  assert.deepEqual(
    parseWelcomeMemory(
      JSON.stringify({ seen: 1, looked: "yes", skipped: ["connect", "connect", "bot", 3] }),
    ),
    { seen: false, looked: false, skipped: ["connect"] },
  );
});
