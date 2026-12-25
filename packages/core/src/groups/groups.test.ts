import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent } from "@novogent/api/schemas/chat";
import type { GroupItem, GroupStatus } from "@novogent/api/schemas/groups";
import { plainLook } from "@novogent/avatar";

import { groupRosterRow, LOOSE_PLACE, rosterBlocks, type RosterRow } from "../roster.ts";
import { checkGroupFiles } from "./files.ts";
import {
  groupsByActivity,
  groupUnread,
  lastLine,
  nextSpeakers,
  pausedRound,
  roomLine,
  visibleText,
} from "./lines.ts";
import { initialRoomState, roomReducer, roomTimeline, type RoomAction } from "./room.ts";

const members = [
  { id: "ada", name: "Ada", handle: "ada" },
  { id: "nova", name: "Nova", handle: "nova" },
];
let seq = 0;
const said = (text: string, at = 1_000): GroupItem => ({
  kind: "said",
  id: `u${++seq}`,
  seq,
  at,
  from: { kind: "person", id: null, name: "" },
  text,
});
const reply = (botId: string, text: string, at?: number): GroupItem => {
  seq += 1;
  return {
    kind: "reply",
    id: `r${seq}`,
    seq,
    at: at ?? 2_000 + seq,
    botId,
    text,
    discussion: "d1",
    steps: [],
  };
};
const note = (kind: Extract<GroupItem, { kind: "note" }>["note"], extra = {}): GroupItem => ({
  kind: "note",
  id: `n${++seq}`,
  seq,
  at: 3_000 + seq,
  note: kind,
  ...extra,
});

test("a message of files alone shows them, and a file too many says so", () => {
  const files = [
    { id: `att_${"0".repeat(32)}`, kind: "file", name: "plan.txt", size: 4, mime: "text/plain" },
  ] as const;
  const item: GroupItem = {
    kind: "said",
    id: "f1",
    seq: ++seq,
    at: 1_000,
    from: { kind: "person", id: null, name: "" },
    text: "",
    files: [...files],
  };
  assert.equal(lastLine([item], members)?.text, "plan.txt");
  const shown = roomTimeline({ ...initialRoomState, items: [item] }, members);
  assert.deepEqual(
    shown.flatMap((entry) => (entry.kind === "person" ? [entry.files] : [])),
    [{ messageId: "f1", list: [...files] }],
  );
  const big = (name: string) => ({ name, size: 14_000_000 });
  assert.deepEqual(
    checkGroupFiles([big("a"), big("b"), { name: "c", size: 0 }], []).refused.map((each) => [
      each.file.name,
      each.problem,
    ]),
    [
      ["c", "empty"],
      ["b", "tooMuch"],
    ],
  );
});

test("a group's last line names who said it, with mentions by name, and skips a pass", () => {
  const log = [said("@nova plan the trip"), reply("nova", "**Sure**, @ada has it")];
  assert.deepEqual(lastLine(log, members), {
    from: { kind: "bot", botId: "nova" },
    text: "Sure, @Ada has it",
  });
  assert.deepEqual(lastLine(log.slice(0, 1), members), {
    from: { kind: "person", id: null, name: "" },
    text: "@Nova plan the trip",
  });
  assert.deepEqual(lastLine([reply("ada", "Done."), reply("nova", "(pass)")], members), {
    from: { kind: "bot", botId: "ada" },
    text: "Done.",
  });
  assert.equal(lastLine([], members), null);
});

test("a reply on its way to being a pass says nothing yet", () => {
  assert.equal(visibleText("(pa"), "");
  assert.equal(visibleText(" (Pass). "), "");
  assert.equal(visibleText("(passing thought) yes"), "(passing thought) yes");
});

test("groups are ordered by their newest activity", () => {
  const groups = groupsByActivity([
    { name: "Launch", at: 3 },
    { name: "Trip", at: 9 },
    { name: "Quiet", at: 1 },
  ]);
  assert.deepEqual(
    groups.map((group) => group.name),
    ["Trip", "Launch", "Quiet"],
  );
});

test("who answers next: the members named, else the lead, else everyone", () => {
  const lead = { purpose: "", notes: "", answers: "lead" as const, lead: "nova" };
  assert.deepEqual(nextSpeakers("@Ada go", members, null), { everyone: false, ids: ["ada"] });
  assert.deepEqual(nextSpeakers("Hello", members, lead), { everyone: false, ids: ["nova"] });
  assert.deepEqual(nextSpeakers("@everyone hi", members, lead), {
    everyone: true,
    ids: ["ada", "nova"],
  });
});

const status = (over: Partial<GroupStatus> = {}): GroupStatus => ({
  working: false,
  activity: [],
  approvals: [],
  retries: [],
  blocked: false,
  problem: null,
  maxContinues: 5,
  settings: { purpose: "", notes: "", answers: "everyone", lead: null },
  ...over,
});

test("the header line names whoever it is about, in the order that matters", () => {
  const base = { live: [], stopping: false, addressing: [], memberCount: 2 };
  assert.deepEqual(roomLine({ ...base, status: status() }), { kind: "count", count: 2 });
  assert.deepEqual(roomLine({ ...base, status: status(), addressing: ["nova"] }), {
    kind: "to",
    botIds: ["nova"],
  });
  const running = status({ working: true, activity: [{ botId: "ada", state: "running" }] });
  assert.deepEqual(roomLine({ ...base, status: running }), { kind: "thinking", botId: "ada" });
  assert.deepEqual(
    roomLine({ ...base, status: running, live: [{ botId: "ada", writing: true }] }),
    { kind: "replying", botId: "ada" },
  );
  const asking = status({ working: true, approvals: [{ id: "a1", botId: "nova" }] });
  assert.deepEqual(roomLine({ ...base, status: asking }), { kind: "needsOk", botId: "nova" });
  assert.deepEqual(roomLine({ ...base, status: running, stopping: true }), { kind: "stopping" });
});

test("a paused round can go on until a Stop, a new message or every Continue is used", () => {
  const round = [
    said("Plan it"),
    reply("ada", "One"),
    reply("nova", "Two"),
    note("paused", { discussion: "d1" }),
  ];
  assert.deepEqual(pausedRound(round, 5), {
    id: round[3]?.id,
    discussion: "d1",
    count: 2,
    canContinue: true,
  });
  assert.equal(pausedRound([...round, note("stopped")], 5), null);
  assert.equal(pausedRound([...round, said("Never mind")], 5), null);
  assert.equal(pausedRound(round, 0)?.canContinue, false);
  const among = { ...said("@Ayla look"), unasked: true } as GroupItem;
  assert.notEqual(pausedRound([...round, among], 5), null, "it asked no Bot to go on");
});

const event = (botId: string, e: ChatEvent, at: number): RoomAction => ({
  type: "event",
  event: { type: "member", botId, event: e },
  at,
});

test("each member's steps show live and stay with its message once it lands, in the same place", () => {
  const steps: RoomAction[] = [
    event("ada", { type: "turn.start", at: 100 }, 100),
    event(
      "ada",
      { type: "step.start", id: "call_1", tool: "web_search", at: 110, args: { query: "trams" } },
      110,
    ),
    event("nova", { type: "turn.start", at: 120 }, 120),
    event("nova", { type: "text", text: "(pa" }, 125),
    event("ada", { type: "step.end", id: "call_1", ok: true }, 130),
    event("ada", { type: "text", text: "The 12 goes there." }, 140),
  ];
  const live = steps.reduce(roomReducer, { ...initialRoomState, loaded: true });
  const shown = roomTimeline(live, members);
  const sections = shown.filter((entry) => entry.kind === "section");
  // Nova is on its way to a pass: its section only shows that it is thinking.
  assert.deepEqual(
    sections.map((entry) => (entry.kind === "section" ? entry.botId : "")),
    ["ada", "nova"],
  );
  const novaTurn = sections[1]?.kind === "section" ? sections[1].turns[0] : undefined;
  assert.deepEqual(
    novaTurn?.groups.map((group) => group.kind),
    ["work"],
  );
  const adaTurn = sections[0]?.kind === "section" ? sections[0].turns[0] : undefined;
  assert.equal(adaTurn?.live, true);
  assert.equal(adaTurn?.groups[0]?.kind, "work");

  const finish: RoomAction[] = [
    event("ada", { type: "turn.end", status: "complete", text: "The 12 goes there." }, 150),
    event("nova", { type: "turn.end", status: "complete", text: "(pass)" }, 151),
    {
      type: "event",
      event: { type: "items", items: [reply("ada", "The 12 goes there.", 155)] },
      at: 155,
    },
  ];
  const landed = finish.reduce(roomReducer, live);
  const after = roomTimeline(landed, members).filter((entry) => entry.kind === "section");
  assert.equal(after.length, 1);
  const kept = after[0]?.kind === "section" ? after[0].turns : [];
  assert.equal(kept.length, 1);
  assert.equal(kept[0]?.live, false);
  const work = kept[0]?.groups[0];
  assert.equal(work?.kind === "work" ? work.steps[0]?.id : null, "call_1");
  // Nothing of Nova's pass stays.
  assert.equal(landed.live.nova?.settled ?? null, null);
});

test("a speaker's replies in a row share one section; the next speaker opens its own", () => {
  const state = roomReducer(
    { ...initialRoomState, loaded: true },
    {
      type: "event",
      event: {
        type: "items",
        items: [
          said("Thoughts?"),
          reply("ada", "One"),
          reply("ada", "Two"),
          reply("nova", "Three"),
        ],
      },
      at: 1,
    },
  );
  const sections = roomTimeline(state, members).filter((entry) => entry.kind === "section");
  assert.deepEqual(
    sections.map((entry) => (entry.kind === "section" ? [entry.botId, entry.turns.length] : [])),
    [
      ["ada", 2],
      ["nova", 1],
    ],
  );
});

test("a sent message shows until the group's log holds it", () => {
  let state = roomReducer(initialRoomState, { type: "sent", id: "m1", text: "Hi @Ada", at: 5 });
  state = roomReducer(state, { type: "accepted", id: "m1", itemId: "u900" });
  assert.equal(state.pending.length, 1);
  state = roomReducer(state, {
    type: "event",
    event: {
      type: "items",
      items: [
        {
          kind: "said",
          id: "u900",
          seq: 900,
          at: 6,
          from: { kind: "person", id: null, name: "" },
          text: "Hi @ada",
        },
      ],
    },
    at: 6,
  });
  assert.equal(state.pending.length, 0);
});

const botRow = (id: string, at: number | null, sectionId: string | null = null): RosterRow => ({
  id,
  bot: {
    id,
    profileName: id,
    name: id,
    description: "",
    hue: null,
    template: null,
    section: null,
    model: null,
    isDefault: false,
    avatar: plainLook(),
    image: null,
  },
  face: "idle",
  subtitle: { kind: "empty" },
  now: { chat: null, work: [] },
  at,
  stopped: false,
  busy: false,
  unread: false,
  sectionId,
  can: { message: true, share: true, assign: true, manage: true },
});

test("group rows join the Bots on no section by their newest activity, before the sections", () => {
  const group = (id: string, at: number) =>
    groupRosterRow(
      {
        id,
        name: id,
        members: [],
        createdAt: 0,
        at,
        seq: 1,
        working: false,
        waiting: false,
        recent: [],
      },
      false,
    );
  const blocks = rosterBlocks({
    rows: [botRow("ada", 50), botRow("bora", 10), botRow("cem", 40, "s1")],
    groups: [group("g-old", 5), group("g-new", 30)],
    sections: [{ id: "s1", name: "Clients" }],
    looseAt: 0,
    folded: new Set(),
    selectedId: null,
  });
  assert.deepEqual(
    blocks.map((block) => [
      block.id,
      block.lines.map((line) => (line.kind === "empty" ? "" : line.row.id)),
    ]),
    [
      [LOOSE_PLACE, ["ada", "g-new", "bora", "g-old"]],
      ["s1", ["cem"]],
    ],
  );
});

test("after a reconnect, a member whose turn ended out of sight no longer reads as working", () => {
  const away: RoomAction[] = [
    event("ada", { type: "turn.start", at: 100 }, 100),
    event("ada", { type: "text", text: "Half of" }, 110),
    event("nova", { type: "turn.start", at: 120 }, 120),
    event("nova", { type: "text", text: "(pa" }, 125),
  ];
  const before = away.reduce(roomReducer, { ...initialRoomState, loaded: true });
  // Ada's reply landed with the history read as the stream opened; Nova passed meanwhile; then
  // the snapshot says that no member's turn runs.
  const back: RoomAction[] = [
    { type: "event", event: { type: "items", items: [reply("ada", "Half of it.", 150)] }, at: 160 },
    { type: "event", event: { type: "sync", running: [] }, at: 161 },
  ];
  const synced = back.reduce(roomReducer, before);
  assert.equal(synced.live.ada?.turn ?? null, null);
  assert.equal(synced.live.ada?.settled ?? null, null, "the landed reply stands for the turn");
  assert.equal(synced.live.nova?.turn ?? null, null);
  assert.equal(synced.live.nova?.settled ?? null, null, "nothing of a pass stays");
  const sections = roomTimeline(synced, members).filter((entry) => entry.kind === "section");
  assert.equal(sections.length, 1, "only Ada's landed reply shows");

  // A member still at work keeps its turn; the snapshot rebuilds it.
  const still = roomReducer(before, {
    type: "event",
    event: { type: "sync", running: ["ada", "nova"] },
    at: 161,
  });
  assert.ok(still.live.ada?.turn);
});

test("a reply stays unread when people talk to each other after it, and not when the reader read on", () => {
  const answer = reply("ada", "Done.");
  const among = { ...said("@Ece see?"), seq: answer.seq, unasked: true as const };
  const group = { seq: answer.seq, recent: [answer, among] };
  assert.equal(groupUnread(group, answer.seq - 1), true);
  assert.equal(groupUnread(group, answer.seq), false);
});

test("a lead's hand-off note stands in for its routing turn, which never shows as a reply", () => {
  const routing: RoomAction[] = [
    event("ada", { type: "turn.start", at: 100 }, 100),
    event("ada", { type: "text", text: '{"assign": ["nova"]}' }, 110),
    event("ada", { type: "turn.end", status: "complete", text: '{"assign": ["nova"]}' }, 120),
  ];
  const ended = routing.reduce(roomReducer, { ...initialRoomState, loaded: true });
  assert.notEqual(ended.live.ada?.settled ?? null, null, "the routing turn spoke");
  const handed = roomReducer(ended, {
    type: "event",
    event: { type: "items", items: [note("assigned", { botId: "ada", botIds: ["nova"] })] },
    at: 130,
  });
  assert.equal(handed.live.ada?.settled ?? null, null);
  assert.deepEqual(
    roomTimeline(handed, members).filter((entry) => entry.kind === "section"),
    [],
    "no section shows the lead's routing answer",
  );
});
