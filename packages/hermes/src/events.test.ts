import assert from "node:assert/strict";
import { test } from "node:test";

import { normalizeEvent, shortArgs } from "./events";

test("an ended lesson's step names the lesson, and another action's input stays out", () => {
  const lesson = "lesson-0123456789abcdef";
  const args = (action: string) => shortArgs("run_novogent_action", { action, input: { lesson } });
  assert.deepEqual(args("lessons.finish"), { action: "lessons.finish", lesson });
  assert.deepEqual(args("lessons.keep"), { action: "lessons.keep" });
});

// The control snapshot as Hermes 0.23.6's gateway publishes it after `/loop` (tui_gateway's
// `_snapshot_control`); a self-paced loop stores an interval of 0 and paces itself by `current_delay`.
const update = (loop: Record<string, unknown>) =>
  normalizeEvent({
    type: "session.control.update",
    session_id: "s1",
    payload: {
      control: {
        goal: null,
        heartbeat: null,
        revision: "r1",
        loop: {
          prompt: "Watch the build",
          status: "active",
          interval_seconds: 3600,
          current_delay: 3600,
          times: 3,
          until: "",
          max_ticks: 100,
          ticks_fired: 1,
          created_at: 1_800_000_000,
          last_fired_at: 1_800_000_000,
          next_due_at: 1_800_003_600,
          awaiting_response: false,
          deferred_by_goal: false,
          ...loop,
        },
      },
    },
  });

test("a turn stopped before it began carries no words of Hermes's own", () => {
  const ended = (text: string) =>
    normalizeEvent({
      type: "message.complete",
      session_id: "s1",
      payload: { status: "interrupted", text },
    });
  const none = ended("Stopped before this turn started. Your message was not processed.");
  assert.ok(none?.type === "turn.complete");
  assert.deepEqual([none.text, none.status], ["", "interrupted"]);
  const half = ended("Half a reply");
  assert.equal(half?.type === "turn.complete" && half.text, "Half a reply");
});

test("a loop on an interval reads back its cadence, runs and next run", () => {
  const event = update({ mode: "interval" });
  assert.deepEqual(event?.type === "control" && event.loop, {
    prompt: "Watch the build",
    status: "active",
    intervalSeconds: 3600,
    runs: 1,
    times: 3,
    until: "",
    nextRunAt: 1_800_003_600,
    heldByGoal: false,
  });
});

test("a self-paced loop has no interval, whatever delay it waits now", () => {
  const event = update({ mode: "self_paced", interval_seconds: 0, current_delay: 240 });
  assert.equal(event?.type === "control" && event.loop?.intervalSeconds, null);
});

// The pending list as Hermes 0.23.6 publishes it (`PendingAdmission`): a teammate's message
// waiting behind the running turn is an automation's, not something the person sent.
test("the queue holds the person's messages, not a teammate's or Hermes's own", () => {
  const event = normalizeEvent({
    type: "session.info",
    session_id: "s1",
    payload: {
      pending: [
        { admission_id: "a1", status: "started", text: "go on" },
        { admission_id: "a2", status: "queued", text: "and the logo" },
        {
          admission_id: "a3",
          status: "queued",
          text: "Message from Iris (@iris): done",
          automation: true,
        },
        { admission_id: "a4", status: "queued", text: "note", display_kind: "hidden" },
      ],
    },
  });
  assert.ok(event?.type === "session.info");
  assert.deepEqual(event.pending?.queued, [{ id: "a2", text: "and the logo" }]);
  assert.deepEqual(event.pending?.started, ["a1"]);
});

// The switch notice as Hermes's `try_activate_fallback` words it, on a status of its own kind.
const switched = (text: string) =>
  normalizeEvent({
    type: "status.update",
    session_id: "s1",
    payload: { kind: "fallback", text },
  });

test("a switch to a backup model names both models and a cause Novogent knows", () => {
  assert.deepEqual(
    switched(
      "! Model fallback: claude-opus-5 via anthropic could not respond (rate limit: HTTP 429 (try later)); using openai/gpt-6 via openrouter. Primary retry eligible in ~60 s; recovery is not guaranteed.",
    ),
    {
      type: "fallback",
      sessionId: "s1",
      usual: "claude-opus-5",
      model: "openai/gpt-6",
      reason: "limit",
    },
  );
  const slow = switched(
    "! Model fallback: claude-opus-5 via anthropic could not respond (request timeout); using gpt-6 via openai.",
  );
  assert.ok(slow?.type === "fallback");
  assert.equal(slow.reason, undefined);
});

test("a switch notice in other words says nothing", () => {
  assert.equal(switched("Trying something else now."), null);
});

test("the way back to the Bot's own model is not announced, and other status lines are", () => {
  const said = (text: string) =>
    normalizeEvent({
      type: "status.update",
      session_id: "s1",
      payload: { kind: "lifecycle", text },
    });
  assert.equal(
    said(
      "! Primary model restored: claude-opus-5 via anthropic; fallback gpt-6 via openai is no longer active.",
    ),
    null,
  );
  assert.equal(said("Retrying in 5 s")?.type, "status");
});
