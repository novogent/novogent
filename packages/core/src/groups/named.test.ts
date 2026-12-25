import assert from "node:assert/strict";
import { test } from "node:test";

import type { GroupItem, GroupStatus } from "@novogent/api/schemas/groups";

import { nextSpeakers } from "./lines.ts";
import { outgoingText } from "./mentions.ts";
import { peopleNamed, personOptions, unclearPerson } from "./named.ts";
import { memberTurns } from "./turns.ts";

const members = [
  { id: "ada", name: "Ada", handle: "ada" },
  { id: "bora", name: "Bora", handle: "bora" },
];
const people = [
  { id: "p1", name: "Ayla" },
  { id: "p2", name: "Ada Kaya" },
  { id: "p3", name: "Deniz" },
  { id: "p4", name: "Deniz" },
];
const named = (text: string) => peopleNamed(text, people, members).map(({ id }) => id);

test("a message naming only people asks no Bot, and one naming a Bot too asks it", () => {
  assert.deepEqual(named("@Ayla look"), ["p1"]);
  assert.deepEqual(nextSpeakers("@Ayla look", members, null, people), { everyone: false, ids: [] });
  assert.deepEqual(nextSpeakers("@Ayla @Bora look", members, null, people).ids, ["bora"]);
  // A person whose name starts like a Bot's is not that Bot.
  assert.deepEqual(named("@Ada Kaya look"), ["p2"]);
  assert.deepEqual(nextSpeakers("@Ada Kaya look", members, null, people).ids, []);
  assert.equal(outgoingText("@Ada Kaya and @Bora", members, people), "@Ada Kaya and @bora");
  assert.deepEqual(named("> @Ayla said so"), [], "a quoted name tells nobody");
});

test("a name that starts with a dotted capital I is found", () => {
  const irem = [{ id: "p5", name: "İrem" }];
  assert.deepEqual(
    peopleNamed("@İrem bakar mısın?", irem, members).map(({ id }) => id),
    ["p5"],
  );
  const bots = [{ id: "ipek", name: "İpek", handle: "ipek-1" }];
  assert.equal(outgoingText("@İpek bak", bots), "@ipek-1 bak");
});

test("a name two people have names neither, and the picker tells them apart", () => {
  assert.deepEqual(named("@Deniz look"), []);
  assert.equal(unclearPerson("@Deniz look", people, members), true);
  assert.equal(unclearPerson("@Deniz-2 look", people, members), false);
  assert.deepEqual(named("@Deniz-2 look"), ["p4"]);
  assert.deepEqual(
    personOptions("den", people, members).map(({ word }) => word),
    ["Deniz-1", "Deniz-2"],
  );
});

test("who works and who waits in a round, without the quiet one", () => {
  const items: GroupItem[] = [
    {
      kind: "said",
      id: "u1",
      seq: 1,
      at: 1,
      from: { kind: "person", id: null, name: "" },
      text: "Hello",
    },
  ];
  const status: GroupStatus = {
    working: true,
    activity: [{ botId: "ada", state: "running" }],
    approvals: [],
    retries: [],
    blocked: false,
    problem: null,
    maxContinues: 5,
    settings: { purpose: "", notes: "", answers: "everyone", lead: null },
  };
  const shown = (over: Partial<GroupStatus>) =>
    memberTurns(items, { ...status, ...over }, members).map((turn) => [turn.botId, turn.state]);
  assert.deepEqual(shown({}), [
    ["ada", "working"],
    ["bora", "waiting"],
  ]);
  assert.deepEqual(
    shown({
      holds: [
        { botId: "ada", hold: "stop", by: "Deniz" },
        { botId: "bora", hold: "quiet", by: "Deniz" },
      ],
    }),
    [["ada", "stopping"]],
  );
  assert.deepEqual(shown({ working: false }), []);
});
