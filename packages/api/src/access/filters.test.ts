import assert from "node:assert/strict";
import { test } from "node:test";

import type { Ask } from "../schemas/chat";
import { RESTING, type SharedRoster } from "../schemas/roster";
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

test("only an owner is offered a lasting yes or a key to give, and a member is told who it waits for", () => {
  const member = testAccess(["ada"]);
  const owner = testAccess(["ada"], true);
  assert.deepEqual(askFor(owner, step, true), step);
  assert.deepEqual(askFor(owner, key, false), key);
  assert.deepEqual(askFor(member, step, false), { ...step, choices: ["once", "session", "deny"] });
  assert.deepEqual(askFor(member, step, true), { ...step, choices: ["once", "deny"] });
  assert.deepEqual(askFor(member, key, false), { ...key, forOwner: true });
  const question: Ask = { kind: "question", id: "q1", questions: [] };
  assert.deepEqual(askFor(member, question, true), question);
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
  const offered = (owner: boolean) =>
    rosterFor(testAccess(["ada"], owner), roster, null, held).bots[0]?.live.asks;
  assert.deepEqual(offered(true), [step]);
  assert.deepEqual(offered(false), [{ ...step, choices: ["once", "session", "deny"] }]);
});
