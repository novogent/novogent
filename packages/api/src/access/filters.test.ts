import assert from "node:assert/strict";
import { test } from "node:test";

import { NO_RIGHTS } from "@novogent/auth/bot-access";

import type { Ask } from "../schemas/chat";
import { RESTING, type SharedRoster } from "../schemas/roster";
import { Access } from "./access";
import { testAccess } from "./access.fixtures";
import { askFor, rosterFor } from "./filters";

const step: Ask = {
  kind: "approval",
  id: "a1",
  choices: ["once", "session", "always", "deny"],
  target: "command",
  command: "ls",
};
const key: Ask = { kind: "secret", id: "s1", name: "API_KEY", prompt: "The key" };

const talks = () =>
  new Access(null, null, new Map([["ada", { ...NO_RIGHTS, message: true, share: true }]]));

test("whoever manages the Bot is offered a lasting yes and a key to give, and anyone else is told who it waits for", () => {
  const member = talks();
  const manager = testAccess(["ada"]);
  assert.deepEqual(askFor(manager, "ada", step, true), step);
  assert.deepEqual(askFor(manager, "ada", key, false), key);
  assert.deepEqual(askFor(member, "ada", step, false), {
    ...step,
    choices: ["once", "session", "deny"],
  });
  assert.deepEqual(askFor(member, "ada", step, true), { ...step, choices: ["once", "deny"] });
  assert.deepEqual(askFor(member, "ada", key, false), { ...key, forManager: true });
  const question: Ask = { kind: "question", id: "q1", questions: [] };
  assert.deepEqual(askFor(member, "ada", question, true), question);
});

test("the roster's asks offer a member no lasting yes", () => {
  const live = { ...RESTING, asks: [step] };
  const roster = {
    status: "ready",
    sections: [],
    canSort: false,
    bots: [
      {
        bot: { id: "ada" },
        live: RESTING,
        last: null,
        sectionId: null,
        reachable: true,
        people: [{ session: "own", live, last: null }],
        elsewhere: [],
      },
    ],
  } as unknown as SharedRoster;
  const held = {
    alone: false,
    by: new Map([["ada", { main: "own", topics: new Map(), shared: new Set<string>() }]]),
    rooms: new Set<string>(),
  };
  const offered = (access: Access) => rosterFor(access, roster, null, held).bots[0]?.live.asks;
  assert.deepEqual(offered(testAccess(["ada"])), [step]);
  assert.deepEqual(offered(talks()), [{ ...step, choices: ["once", "session", "deny"] }]);
});

test("when a Bot goes on by itself shows to whoever may write to it alone", () => {
  const row = {
    bot: { id: "ada" },
    live: RESTING,
    last: null,
    sectionId: null,
    reachable: true,
    people: [],
    elsewhere: [],
  };
  const roster = { status: "ready", sections: [], canSort: false, bots: [row] };
  const held = { alone: true, by: new Map(), rooms: new Set<string>() };
  const shown = (access: Access) =>
    rosterFor(access, roster as unknown as SharedRoster, null, held, new Map([["ada", 5]])).bots[0];
  assert.equal(shown(talks())?.carriesOnAt, 5);
  const shares = new Access(null, null, new Map([["ada", { ...NO_RIGHTS, share: true }]]));
  assert.equal(shown(shares)?.carriesOnAt, undefined);
});

test("a chat at work opens for whoever holds it as a topic, and names nothing to anyone else", () => {
  const chat = { kind: "chat", title: "Launch", groupId: null, waiting: true };
  const roster = {
    status: "ready",
    sections: [],
    canSort: false,
    bots: [
      {
        bot: { id: "ada" },
        live: RESTING,
        last: null,
        sectionId: null,
        reachable: true,
        people: [],
        elsewhere: [
          { ...chat, source: "local", session: "mine" },
          { ...chat, source: "local", session: "theirs" },
          { ...chat, source: "telegram", session: "mine" },
        ],
      },
    ],
  } as unknown as SharedRoster;
  const held = {
    alone: false,
    by: new Map([
      ["ada", { main: "own", topics: new Map([["mine", {}]]), shared: new Set<string>() }],
    ]) as never,
    rooms: new Set<string>(),
  };
  assert.deepEqual(rosterFor(talks(), roster, null, held).bots[0]?.elsewhere, [
    { ...chat, source: "local", topic: "mine" },
    { ...chat, source: "local", title: null },
    { ...chat, source: "telegram" },
  ]);
});
