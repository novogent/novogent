import assert from "node:assert/strict";
import { test } from "node:test";

import type { Bot } from "@novogent/api/schemas/bots";
import type { Group } from "@novogent/api/schemas/groups";
import { plainLook } from "@novogent/avatar";

import { askStanding } from "../company/put-off.ts";
import { GroupNews, UNREAD_CHOICES } from "../notifications/desktop.ts";
import { rosterRows } from "../roster.ts";
import { groupWaits } from "./asks.ts";

const ada: Bot = {
  id: "ada",
  profileName: "ada",
  name: "Ada",
  description: "",
  hue: null,
  template: null,
  section: null,
  model: null,
  isDefault: false,
  avatar: plainLook(),
  image: null,
};
const { rows } = rosterRows({
  bots: [
    {
      bot: ada,
      live: { running: false, activity: null, asks: [], ended: null },
      elsewhere: [],
      last: null,
      sectionId: null,
      reachable: true,
      can: { message: true, share: true, assign: true, manage: true },
    },
  ],
  primaryId: null,
  rested: {},
  seen: {},
  doneUntil: {},
  viewing: null,
  now: 10,
});
const group = (...asks: string[]): Group => ({
  id: "g-1",
  name: "Launch",
  members: [{ botId: "ada", handle: "ada", name: "Ada" }],
  createdAt: 1,
  at: 5,
  seq: 1,
  working: true,
  waiting: asks.length > 0,
  recent: [],
  ...(asks.length > 0
    ? { approvals: asks.map((id) => ({ id, botId: "ada", command: "ls" })) }
    : {}),
});

test("what a Bot waits for in a group is a card of its own under its group, and none when nothing waits", () => {
  const [card] = groupWaits([group("a1")], rows);
  assert.deepEqual(card, {
    bot: ada,
    need: { kind: "approval", detail: "ls" },
    ask: {
      kind: "approval",
      id: "a1",
      choices: ["once", "deny"],
      target: "command",
      command: "ls",
    },
    group: { id: "g-1", name: "Launch", at: 5 },
  });
  assert.equal(card && askStanding(card).key, "ask:g-1:a1");
  assert.deepEqual(groupWaits([group()], rows), []);
});

test("the desktop app says once that a Bot waits in a group, never what waited before it looked", () => {
  const news = new GroupNews();
  const hear = (...asks: string[]) =>
    news
      .hear(
        [group(...asks)],
        { ...UNREAD_CHOICES, hideContent: false },
        () => "Ada",
        (key) => key,
      )
      .map((note) => ["groupId" in note && note.groupId, note.eventId]);
  assert.deepEqual(hear("a1"), []);
  assert.deepEqual(hear("a1", "a2"), [["g-1", "ask:g-1:a2"]]);
  assert.deepEqual(hear("a2"), []);
});
