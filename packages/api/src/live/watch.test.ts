import assert from "node:assert/strict";
import { test } from "node:test";
import { plainLook } from "@novogent/avatar";

import type { Ask, ChatEvent } from "../schemas/chat";
import type { GroupItem, GroupsEvent } from "../schemas/groups";
import type { SharedRoster } from "../schemas/roster";
import type { Routine, RoutineRun } from "../schemas/routines";
import {
  BotWatch,
  type Moment,
  type ReplyMoment,
  type TurnSource,
  type WatchSources,
} from "./watch";

// The watcher fed by stand-ins for the roster, each Bot Chat's live view and the routines, the
// same views the screens read; each test says what Hermes reported and reads what was told.

interface Member {
  id: string;
  name: string;
  profileName?: string;
  home?: string;
  offline?: boolean;
  asks?: Ask[];
  /** The sessions of people's own conversations. */
  people?: string[];
  /** The other sessions Hermes runs for it now. */
  working?: string[];
}

function rosterOf(bots: Member[]): SharedRoster {
  return {
    status: "ready",
    canSort: true,
    sections: [],
    bots: bots.map(({ id, name, profileName, home, offline, asks, people, working }) => ({
      bot: {
        id,
        profileName: profileName ?? id,
        machine: home
          ? {
              id: home,
              label: null,
              primary: false,
              state: offline ? "offline" : "online",
              lastSeenAt: null,
            }
          : undefined,
        name,
        description: "",
        hue: null,
        template: null,
        section: null,
        model: null,
        isDefault: false,
        avatar: plainLook(),
        image: null,
      },
      live: { running: false, activity: null, asks: asks ?? [], ended: null },
      elsewhere: (working ?? []).map((session) => ({
        kind: "chat" as const,
        title: null,
        groupId: null,
        source: null,
        waiting: false,
        session,
      })),
      last: null,
      people: (people ?? []).map((session) => ({
        session,
        live: { running: false, activity: null, asks: [], ended: null },
        last: null,
        followed: true,
      })),
      sectionId: null,
      reachable: !offline,
    })),
  };
}

function routine(over: Partial<Routine> & { id: string }): Routine {
  return {
    botId: "ada",
    name: "Morning brief",
    instruction: "Summarize the day",
    schedule: { kind: "other", text: "0 8 * * *" },
    scheduleText: "0 8 * * *",
    timezone: null,
    status: "on",
    running: false,
    nextRunAt: null,
    lastRun: null,
    failing: null,
    delivery: { chat: false, channels: [] },
    result: "card",
    reportsTo: null,
    report: null,
    check: null,
    watch: null,
    onlyAfterChanges: false,
    ifMissed: "run",
    remembers: false,
    startsFrom: null,
    createdAt: null,
    review: null,
    model: null,
    thinking: "auto",
    ...over,
  };
}

function setup(initial: { snapshot?: Record<string, ChatEvent[]> } = {}) {
  const told: Moment[] = [];
  const liveListeners = new Map<string, (event: ChatEvent) => void>();
  let rosterListener: ((roster: SharedRoster) => void) | null = null;
  let groupsListener: ((groups: GroupsEvent) => void) | null = null;
  const topics = new Set<string>();
  let routines: Routine[] = [];
  let offline: string[] = [];
  const runs = new Map<string, RoutineRun>();
  /** The routines whose failure an open repair stands for. */
  const repaired = new Set<string>();
  const turnSources = new Map<string, TurnSource>();
  const sources: WatchSources = {
    subscribeRoster(listener) {
      rosterListener = listener;
      return () => {
        rosterListener = null;
      };
    },
    followChat(bot, session, signal, listener) {
      // A person's own conversation is fed under `bot/session`.
      const botId = session === null ? bot : `${bot}/${session}`;
      assert.equal(liveListeners.has(botId), false);
      liveListeners.set(botId, listener);
      for (const event of initial.snapshot?.[botId] ?? []) listener(event);
      return new Promise<void>((resolve) => {
        signal.addEventListener(
          "abort",
          () => {
            liveListeners.delete(botId);
            resolve();
          },
          { once: true },
        );
      });
    },
    routines: async () => ({ listing: { routines, offline }, owners: new Map([["bora", "Bora"]]) }),
    latestRun: async (botId, id) => runs.get(`${botId}/${id}`) ?? null,
    explained: async ({ botId, id }) => repaired.has(`${botId}/${id}`),
    turnSource: async (botId, _session, userRowId) =>
      turnSources.get(`${botId}/${userRowId}`) ?? null,
    subscribeGroups(listener) {
      groupsListener = listener;
      return () => {
        groupsListener = null;
      };
    },
    isTopic: async (botId, session) => topics.has(`${botId}/${session}`),
  };
  const replies: ReplyMoment[] = [];
  const watch = new BotWatch(
    sources,
    (moment) => told.push(moment),
    60 * 60_000,
    (moment) => replies.push(moment),
  );
  watch.start();
  return {
    told,
    replies,
    watch,
    liveListeners,
    topics,
    repaired,
    roster(bots: Member[]) {
      rosterListener?.(rosterOf(bots));
    },
    /** One group of Ada and Bora with what it said last and the steps of Ada that wait there. */
    groups(recent: GroupItem[], asks: string[] = [], status: "ready" | "unreachable" = "ready") {
      const seat = (id: string, name: string) => ({ botId: id, handle: id, name });
      const group = {
        id: "g-1",
        name: "Launch",
        members: [seat("ada", "Ada"), seat("bora", "Bora")],
        createdAt: 1,
        at: 1,
        seq: recent.at(-1)?.seq ?? 0,
        working: false,
        waiting: asks.length > 0,
        approvals: asks.map((id) => ({ id, botId: "ada", command: "ls" })),
        recent,
      };
      groupsListener?.({ status, groups: [group] });
    },
    event(botId: string, event: ChatEvent) {
      const listener = liveListeners.get(botId);
      assert.ok(listener, `${botId} is followed`);
      listener(event);
    },
    setRoutines(next: Routine[], unavailable: string[] = []) {
      routines = next;
      offline = unavailable;
    },
    setRun(botId: string, id: string, run: RoutineRun) {
      runs.set(`${botId}/${id}`, run);
    },
    setTurnRoutine(botId: string, userRowId: number, name: string) {
      turnSources.set(`${botId}/${userRowId}`, { via: "routine", routine: name });
    },
    setTurnTeammate(botId: string, userRowId: number) {
      turnSources.set(`${botId}/${userRowId}`, { via: "teammate" });
    },
  };
}

const end = (
  text: string,
  status: "complete" | "error" | "interrupted" = "complete",
  userRowId?: number,
): ChatEvent => ({
  type: "turn.end",
  status,
  text,
  ...(userRowId === undefined ? {} : { userRowId }),
});
const start: ChatEvent = { type: "turn.start", at: 1 };
const approval: Ask = {
  kind: "approval",
  id: "ask-1",
  choices: ["once", "deny"],
  target: "command",
  command: "ls",
};

test("a reply that finishes is told under the Bot's name with what it wrote", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", { type: "text", text: "Done." });
  w.event("ada", end("Done."));
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      eventId: "turn:ada:1",
      fact: { kind: "reply", botId: "ada", botName: "Ada", text: "Done." },
    },
  ]);
  w.watch.stop();
});

test("a running reply is followed to its end, and is lost while its Bot cannot be reached", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", {
    type: "plan",
    revision: 1,
    items: [{ id: "a", text: "Read", status: "in_progress" }],
  });
  w.roster([{ id: "ada", name: "Ada", home: "studio", offline: true }]);
  w.roster([{ id: "ada", name: "Ada", home: "studio" }]);
  w.event("ada", { type: "sync", running: false });
  assert.deepEqual(
    w.replies.map(({ reply, lost }) => [reply?.step ?? null, reply !== null, lost ?? false]),
    [
      [null, true, false],
      ["Read", true, false],
      ["Read", true, true],
      [null, false, false],
    ],
  );
  w.watch.stop();
});

test("a reply in a person's own conversation is told with it, apart from the Bot Chat's", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada", people: ["s-deniz"] }]);
  w.event("ada", start);
  w.event("ada/s-deniz", start);
  w.event("ada/s-deniz", end("Only for Deniz."));
  w.event("ada", end("Done."));
  assert.deepEqual(
    w.told.map((moment) => moment.kind === "note" && moment.fact),
    [
      { kind: "reply", botId: "ada", botName: "Ada", text: "Only for Deniz.", session: "s-deniz" },
      { kind: "reply", botId: "ada", botName: "Ada", text: "Done." },
    ],
  );
  w.watch.stop();
});

test("a reply a routine's result started is told with that routine, and another reply without", async () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.setRoutines([routine({ id: "r1", delivery: { chat: true, channels: [] } })]);
  await w.watch.lookAtRoutines();
  w.setTurnRoutine("ada", 7, "Morning brief");
  w.event("ada", start);
  w.event("ada", end("Brief done.", "complete", 7));
  w.event("ada", start);
  w.event("ada", end("Hello.", "complete", 9));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      fact: {
        kind: "reply",
        botId: "ada",
        botName: "Ada",
        text: "Brief done.",
        routineId: "r1",
        rowId: 7,
      },
    },
    {
      kind: "note",
      fact: { kind: "reply", botId: "ada", botName: "Ada", text: "Hello.", rowId: 9 },
    },
  ]);
  w.watch.stop();
});

test("a reply to another Bot is not told, and the next reply to a person is", async () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.setTurnTeammate("ada", 7);
  w.event("ada", start);
  w.event("ada", end("Sent you the figures, Bora.", "complete", 7));
  w.event("ada", start);
  w.event("ada", end("Hello.", "complete", 9));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      fact: { kind: "reply", botId: "ada", botName: "Ada", text: "Hello.", rowId: 9 },
    },
  ]);
  w.watch.stop();
});

test("a reply's note opens the chat at the reply's own stored row, before the message it answered", async () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", {
    type: "turn.end",
    status: "complete",
    text: "Done.",
    userRowId: 11,
    assistantRowId: 14,
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      fact: { kind: "reply", botId: "ada", botName: "Ada", text: "Done.", rowId: 14 },
    },
  ]);
  w.watch.stop();
});

test("a Bot idle all along, or an ending never seen running, is never told", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", { type: "info", model: "fake" });
  w.event("ada", end("old reply"));
  assert.equal(w.told.length, 0);
  w.watch.stop();
});

test("a turn that failed by itself is told with why, and one a person stopped is not", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", end("partial", "interrupted"));
  assert.equal(w.told.length, 0);
  w.event("ada", start);
  w.event("ada", { type: "turn.end", status: "error", text: "", error: "Out of credit" });
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      eventId: "turn:ada:1",
      fact: { kind: "replyFailed", botId: "ada", botName: "Ada", reason: "Out of credit" },
    },
  ]);
  w.watch.stop();
});

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test("a topic is followed while it is at work, and its reply and question are told with it", async () => {
  const w = setup();
  w.topics.add("ada/t-1");
  w.roster([{ id: "ada", name: "Ada", working: ["t-1", "t-nobodys"] }]);
  await settled();
  assert.deepEqual([...w.liveListeners.keys()], ["ada", "ada/t-1"], "only a recorded topic");
  w.event("ada/t-1", start);
  w.event("ada/t-1", { type: "ask.open", ask: approval });
  w.event("ada/t-1", { type: "ask.close", id: "ask-1", outcome: "answered" });
  w.event("ada/t-1", end("In the topic."));
  assert.deepEqual(
    w.told.map((moment) => ("fact" in moment ? moment.fact : moment.kind)),
    [
      { kind: "ask", botId: "ada", botName: "Ada", topic: "t-1", ask: approval },
      "answered",
      { kind: "reply", botId: "ada", botName: "Ada", topic: "t-1", text: "In the topic." },
    ],
  );
  w.roster([{ id: "ada", name: "Ada" }]);
  assert.deepEqual([...w.liveListeners.keys()], ["ada"], "a topic at rest is let go");
  w.watch.stop();
});

test("a Bot's reply in a group is told once, and what was there at the first look never", () => {
  const w = setup();
  const said = (seq: number): GroupItem => ({
    kind: "reply",
    id: `m${seq}`,
    seq,
    at: seq,
    botId: "ada",
    text: `Answer ${seq}`,
    discussion: null,
    steps: [],
  });
  w.groups([said(1)]);
  w.groups([said(1), said(2)]);
  w.groups([said(1), said(2)]);
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      eventId: '["g-1","m2"]',
      fact: {
        kind: "groupReply",
        botId: "ada",
        botName: "Ada",
        group: "Launch",
        room: { id: "g-1", botIds: ["ada", "bora"], createdAt: 1 },
        text: "Answer 2",
      },
    },
  ]);
  w.watch.stop();
});

test("a step that waits in a group is told once, also one that waited at the start, until it is answered", () => {
  const w = setup();
  w.groups([], ["a1"]);
  w.groups([], ["a1", "a2"]);
  // Hermes out of reach answers nothing.
  w.groups([], [], "unreachable");
  w.groups([], ["a2"]);
  w.groups([]);
  assert.deepEqual(
    w.told.map((moment) => ("key" in moment ? `${moment.kind} ${moment.key}` : moment.kind)),
    ["ask g-1\na1", "ask g-1\na2", "answered g-1\na1", "answered g-1\na2"],
  );
  const [first] = w.told;
  assert.ok(first?.kind === "ask");
  assert.deepEqual(first.fact, {
    kind: "groupAsk",
    botId: "ada",
    botName: "Ada",
    group: "Launch",
    room: { id: "g-1", botIds: ["ada", "bora"], createdAt: 1 },
    ask: { ...approval, id: "a1" },
  });
  w.watch.stop();
});

test("a reply already being written when the watch began is told when it ends", () => {
  const w = setup({ snapshot: { ada: [start, { type: "text", text: "Half" }] } });
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", end("Half done"));
  assert.equal(w.told.length, 1);
  w.watch.stop();
});

test("a Bot Chat summarized mid-turn is still the same chat: one reply, told once", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", { type: "status", kind: "summarizing", text: "" });
  w.event("ada", { type: "status", kind: "summarized", text: "" });
  w.event("ada", { type: "refresh" });
  w.event("ada", end("After the summary"));
  assert.equal(w.told.length, 1);
  w.watch.stop();
});

test("a question is told once, and that it was answered", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", { type: "ask.open", ask: approval });
  w.event("ada", { type: "ask.open", ask: approval });
  w.event("ada", { type: "ask.close", id: "ask-1", outcome: "answered" });
  w.event("ada", { type: "ask.close", id: "ask-1", outcome: "answered" });
  assert.deepEqual(
    w.told.map((moment) => moment.kind),
    ["ask", "answered"],
  );
  const [ask] = w.told;
  assert.ok(ask?.kind === "ask");
  assert.equal(ask.fact.botName, "Ada");
  w.watch.stop();
});

test("a stopped turn takes its questions with it, and a Bot that goes away its open ones", () => {
  const w = setup({ snapshot: { bora: [{ type: "ask.open", ask: { ...approval, id: "b1" } }] } });
  w.roster([
    { id: "ada", name: "Ada" },
    { id: "bora", name: "Bora" },
  ]);
  w.event("ada", start);
  w.event("ada", { type: "ask.open", ask: approval });
  w.event("ada", end("", "interrupted"));
  w.roster([{ id: "ada", name: "Ada" }]);
  assert.deepEqual(
    w.told.map(
      (moment) => `${moment.kind} ${"key" in moment ? moment.key.replace("\n", "/") : ""}`,
    ),
    ["ask bora/b1", "ask ada/ask-1", "answered ada/ask-1", "answered bora/b1"],
  );
  w.watch.stop();
});

test("a renamed Bot is told by its new name", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.roster([{ id: "ada", name: "Ada Lovelace" }]);
  w.event("ada", start);
  w.event("ada", end("Hi"));
  const [note] = w.told;
  assert.ok(note?.kind === "note");
  assert.equal(note.fact.botName, "Ada Lovelace");
  w.watch.stop();
});

const local = { id: `b~${"1".repeat(32)}`, profileName: "default", name: "Ada" };
const remote = {
  ...local,
  id: `b~${"2".repeat(32)}`,
  home: "00000000-0000-4000-8000-000000000002",
};

test("a reconnect drops the retired listener and does not replay a namesake’s turn or ask", () => {
  const w = setup();
  w.roster([local, remote]);
  const stale = w.liveListeners.get(remote.id);
  assert.ok(stale);
  w.event(remote.id, start);
  w.event(remote.id, end("Same reply"));
  w.event(remote.id, { type: "ask.open", ask: approval });
  w.roster([local, { ...remote, offline: true }]);
  assert.deepEqual([...w.liveListeners.keys()], [local.id]);
  w.event(local.id, start);
  w.event(local.id, end("Same reply"));
  w.roster([local, { ...remote, asks: [approval] }]);
  stale({ type: "turn.start", at: 2 });
  stale(end("Retired"));
  w.event(remote.id, { type: "ask.open", ask: approval });
  w.event(remote.id, start);
  w.event(remote.id, end("Same reply"));
  w.event(remote.id, { type: "turn.start", at: 3 });
  w.event(remote.id, end("Same reply"));
  w.roster([local, { ...remote, offline: true }]);
  w.roster([local, remote]);
  assert.deepEqual(
    w.told.map((moment) => (moment.kind === "note" ? moment.eventId : [moment.kind, moment.key])),
    [
      `turn:${remote.id}:1`,
      ["ask", `${remote.id}\nask-1`],
      `turn:${local.id}:1`,
      `turn:${remote.id}:3`,
      ["answered", `${remote.id}\nask-1`],
    ],
  );
  w.watch.stop();
  assert.equal(w.liveListeners.size, 0);
});

test("identical row numbers use each Bot’s own routine history, even after an offline listing", async () => {
  const w = setup();
  w.roster([local, remote]);
  const job = (botId: string) =>
    routine({ botId, id: "shared", delivery: { chat: true, channels: [] } });
  w.setRoutines([job(local.id), job(remote.id)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([job(local.id)], [remote.id]);
  await w.watch.lookAtRoutines();
  w.setTurnRoutine(remote.id, 7, "Morning brief");
  for (const { id } of [remote, local]) {
    w.event(id, start);
    w.event(id, end("Same reply", "complete", 7));
  }
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(
    w.told.map(
      (moment) =>
        moment.kind === "note" &&
        moment.fact.kind === "reply" && [
          moment.fact.botId,
          moment.fact.rowId,
          moment.fact.routineId,
        ],
    ),
    [
      [remote.id, 7, "shared"],
      [local.id, 7, undefined],
    ],
  );
  w.watch.stop();
});

const landed = (at: number, outcome: "ok" | "failed") => ({ lastRun: { at, outcome } });

test("a run unavailable between the listing and the result is told once after reconnect", async () => {
  const w = setup();
  const job = (at: number) => routine({ id: "shared", botId: remote.id, ...landed(at, "ok") });
  w.setRoutines([job(1)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([job(2)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([], [remote.id]);
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 0);
  w.setRun(remote.id, "shared", {
    id: "run-2",
    startedAt: 1,
    endedAt: 2,
    outcome: "ok",
    output: "Result",
    reason: null,
    decisions: [],
  });
  w.setRoutines([job(2)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([job(1)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([job(2)]);
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 1);
  const [note] = w.told;
  assert.ok(note?.kind === "note" && note.fact.kind === "routine");
  assert.equal(note.eventId, JSON.stringify(["run", remote.id, "shared", "run-2"]));
  assert.equal(note.fact.botId, remote.id);
  w.watch.stop();
});

test("a missing home neither replays a run on reconnect nor hides a namesake's new run", async () => {
  const w = setup();
  const item = (botId: string, at: number) => routine({ botId, id: "shared", ...landed(at, "ok") });
  for (const id of ["ada", "bora"]) {
    w.setRun(id, "shared", {
      id: "same",
      startedAt: 1,
      endedAt: 2,
      outcome: "ok",
      output: id,
      reason: null,
      decisions: [],
    });
  }
  w.setRoutines([item("ada", 1)], ["bora"]);
  await w.watch.lookAtRoutines();
  w.setRoutines([item("ada", 2), item("bora", 1)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([item("bora", 2)], ["ada"]);
  await w.watch.lookAtRoutines();
  w.setRoutines([item("ada", 2), item("bora", 2)]);
  await w.watch.lookAtRoutines();
  assert.deepEqual(
    w.told.map(
      (moment) => moment.kind === "note" && moment.fact.kind === "routine" && moment.fact.text,
    ),
    ["ada", "bora"],
  );
  const second = w.told[1];
  assert.ok(second?.kind === "note" && second.fact.kind === "routine");
  assert.equal(second.fact.botName, "Bora");
  w.watch.stop();
});

test("routines: runs before the first look are old news; a new one with words is told by name", async () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.setRoutines([routine({ id: "r1", ...landed(1_000, "ok") })]);
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 0);
  w.setRoutines([routine({ id: "r1", ...landed(2_000, "ok") })]);
  w.setRun("ada", "r1", {
    id: "run-2",
    startedAt: 1_900,
    endedAt: 2_000,
    outcome: "ok",
    output: "Three meetings today.",
    reason: null,
    decisions: [],
  });
  await w.watch.lookAtRoutines();
  await w.watch.lookAtRoutines();
  assert.deepEqual<unknown>(w.told, [
    {
      kind: "note",
      eventId: '["run","ada","r1","run-2"]',
      fact: {
        kind: "routine",
        botId: "ada",
        botName: "Ada",
        routineId: "r1",
        routine: "Morning brief",
        text: "Three meetings today.",
      },
    },
  ]);
  w.setRoutines([routine({ id: "r1", ...landed(3_000, "ok") })]);
  w.setRun("ada", "r1", {
    id: "run-3",
    startedAt: 2_900,
    endedAt: 3_000,
    outcome: "cut",
    output: "Half of the calendar.",
    reason: null,
    decisions: [],
  });
  await w.watch.lookAtRoutines();
  const last = w.told.at(-1);
  assert.ok(last?.kind === "note" && last.fact.kind === "routine");
  assert.deepEqual([last.fact.cut, last.fact.text], [true, "Half of the calendar."]);
  w.watch.stop();
});

test("routines: a quiet run, and a result sent to the Bot Chat or a messaging app, say nothing here", async () => {
  const w = setup();
  w.setRoutines([
    routine({ id: "quiet" }),
    routine({ id: "chat", delivery: { chat: true, channels: [] } }),
    routine({ id: "telegram", delivery: { chat: false, channels: ["telegram"] } }),
  ]);
  await w.watch.lookAtRoutines();
  w.setRoutines([
    routine({ id: "quiet", ...landed(5, "ok") }),
    routine({ id: "chat", delivery: { chat: true, channels: [] }, ...landed(5, "ok") }),
    routine({
      id: "telegram",
      delivery: { chat: false, channels: ["telegram"] },
      ...landed(5, "ok"),
    }),
  ]);
  for (const id of ["quiet", "chat", "telegram"]) {
    w.setRun("ada", id, {
      id: `run-${id}`,
      startedAt: 4,
      endedAt: 5,
      outcome: id === "quiet" ? "quiet" : "ok",
      output: id === "quiet" ? null : "News",
      reason: null,
      decisions: [],
    });
  }
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 0);
  w.watch.stop();
});

test("routines: a failing routine is told once per run of failures", async () => {
  const w = setup();
  const failing = (at: number, times: number) =>
    routine({
      id: "r1",
      ...landed(at, "failed"),
      failing: { kind: "run", at, times, reason: "The model is out of credit" },
    });
  w.setRoutines([routine({ id: "r1", ...landed(1, "ok") })]);
  await w.watch.lookAtRoutines();
  w.setRoutines([failing(2, 1)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([failing(3, 2)]);
  await w.watch.lookAtRoutines();
  w.setRoutines([routine({ id: "r1", ...landed(4, "ok") })]);
  w.setRun("ada", "r1", {
    id: "x",
    startedAt: 4,
    endedAt: 4,
    outcome: "quiet",
    output: null,
    reason: null,
    decisions: [],
  });
  await w.watch.lookAtRoutines();
  w.setRoutines([failing(5, 1)]);
  await w.watch.lookAtRoutines();
  const fails = w.told.filter(
    (moment) => moment.kind === "note" && moment.fact.kind === "routineFailed",
  );
  assert.equal(fails.length, 2);
  const [first] = fails;
  assert.ok(first?.kind === "note" && first.fact.kind === "routineFailed");
  assert.equal(first.fact.reason, "The model is out of credit");
  assert.equal(first.eventId, '["failure","ada","r1",2]');
  w.watch.stop();
});

test("routines: a failure that a repair stands for is not told, and a run that could not look is once", async () => {
  const w = setup();
  w.setRoutines([routine({ id: "r1", ...landed(1, "ok") })]);
  await w.watch.lookAtRoutines();
  w.repaired.add("ada/r1");
  w.setRoutines([
    routine({
      id: "r1",
      ...landed(2, "failed"),
      failing: { kind: "run", at: 2, times: 1, reason: "Signed out" },
    }),
  ]);
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 0);

  w.repaired.clear();
  for (const at of [3, 4]) {
    w.setRoutines([routine({ id: "r1", ...landed(at, "ok") })]);
    w.setRun("ada", "r1", {
      id: `run-${at}`,
      startedAt: at,
      endedAt: at,
      outcome: "unchecked",
      source: "gmail",
      output: null,
      reason: null,
      decisions: [],
    });
    await w.watch.lookAtRoutines();
  }
  assert.equal(w.told.length, 1);
  const [note] = w.told;
  assert.ok(note?.kind === "note" && note.fact.kind === "routineFailed");
  assert.equal(note.fact.unchecked, "gmail");
  w.watch.stop();
});

test("routines: one failing already at the first look is not told until it fails again after a success", async () => {
  const w = setup();
  w.setRoutines([
    routine({
      id: "r1",
      ...landed(1, "failed"),
      failing: { kind: "run", at: 1, times: 3, reason: "x" },
    }),
  ]);
  await w.watch.lookAtRoutines();
  w.setRoutines([
    routine({
      id: "r1",
      ...landed(2, "failed"),
      failing: { kind: "run", at: 2, times: 4, reason: "x" },
    }),
  ]);
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 0);
  w.watch.stop();
});

test("routines: a routine made after the first look has news in its first run", async () => {
  const w = setup();
  w.setRoutines([]);
  await w.watch.lookAtRoutines();
  w.setRoutines([routine({ id: "new", ...landed(9, "ok") })]);
  w.setRun("ada", "new", {
    id: "r",
    startedAt: 8,
    endedAt: 9,
    outcome: "ok",
    output: "Hi",
    reason: null,
    decisions: [],
  });
  await w.watch.lookAtRoutines();
  assert.equal(w.told.length, 1);
  w.watch.stop();
});
