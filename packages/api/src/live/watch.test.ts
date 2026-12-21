import assert from "node:assert/strict";
import { test } from "node:test";
import { plainLook } from "@novogent/avatar";

import type { Ask, ChatEvent } from "../schemas/chat";
import type { Roster } from "../schemas/roster";
import type { Routine, RoutineRun } from "../schemas/routines";
import { BotWatch, type Moment, type WatchSources } from "./watch";

// The watcher fed by stand-ins for the roster, each Bot Chat's live view and the routines, the
// same views the screens read; each test says what Hermes reported and reads what was told.

function rosterOf(bots: { id: string; name: string }[]): Roster {
  return {
    status: "ready",
    canSort: true,
    sections: [],
    bots: bots.map(({ id, name }) => ({
      bot: {
        id,
        profileName: id,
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
      live: { running: false, activity: null, asks: [], ended: null },
      elsewhere: [],
      last: null,
      sectionId: null,
      reachable: true,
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
    check: null,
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
  let rosterListener: ((roster: Roster) => void) | null = null;
  let routines: Routine[] = [];
  let offline: string[] = [];
  const runs = new Map<string, RoutineRun>();
  const turnRoutines = new Map<number, string>();
  const sources: WatchSources = {
    subscribeRoster(listener) {
      rosterListener = listener;
      return () => {
        rosterListener = null;
      };
    },
    liveOf: (botId) => ({
      snapshot: () => initial.snapshot?.[botId] ?? [],
      subscribe(listener) {
        liveListeners.set(botId, listener);
        return () => liveListeners.delete(botId);
      },
    }),
    routines: async () => ({ listing: { routines, offline }, owners: new Map([["bora", "Bora"]]) }),
    latestRun: async (botId, id) => runs.get(`${botId}/${id}`) ?? null,
    onRoutinesChanged: () => () => undefined,
    turnRoutine: async (_botId, userRowId) => turnRoutines.get(userRowId) ?? null,
  };
  const watch = new BotWatch(sources, (moment) => told.push(moment), 60 * 60_000);
  watch.start();
  return {
    told,
    watch,
    roster(bots: { id: string; name: string }[]) {
      rosterListener?.(rosterOf(bots));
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
    setTurnRoutine(userRowId: number, name: string) {
      turnRoutines.set(userRowId, name);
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
  assert.deepEqual(w.told, [
    { kind: "note", fact: { kind: "reply", botId: "ada", botName: "Ada", text: "Done." } },
  ]);
  w.watch.stop();
});

test("a reply a routine's result started is told with that routine, and another reply without", async () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.setRoutines([routine({ id: "r1", delivery: { chat: true, channels: [] } })]);
  await w.watch.lookAtRoutines();
  w.setTurnRoutine(7, "Morning brief");
  w.event("ada", start);
  w.event("ada", end("Brief done.", "complete", 7));
  w.event("ada", start);
  w.event("ada", end("Hello.", "complete", 9));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(w.told, [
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

test("a reply's note opens the chat at the reply's own stored row, before the message it answered", () => {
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
  assert.deepEqual(w.told, [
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
  assert.deepEqual(w.told, []);
  w.watch.stop();
});

test("a stopped or failed turn says nothing", () => {
  const w = setup();
  w.roster([{ id: "ada", name: "Ada" }]);
  w.event("ada", start);
  w.event("ada", end("partial", "interrupted"));
  w.event("ada", start);
  w.event("ada", end("", "error"));
  assert.deepEqual(w.told, []);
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

const landed = (at: number, outcome: "ok" | "failed") => ({ lastRun: { at, outcome } });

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
  assert.deepEqual(w.told, []);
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
  assert.deepEqual(w.told, [
    {
      kind: "note",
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
  assert.deepEqual(w.told, []);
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
  assert.deepEqual(w.told, []);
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
