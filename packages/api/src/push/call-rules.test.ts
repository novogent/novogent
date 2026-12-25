import assert from "node:assert/strict";
import { test } from "node:test";

import type { NoteFact } from "../schemas/notifications";
import { callFor, RING_GAP_MS, ringRefusal, type CallReason, type RingFacts } from "./call-rules";

/** Bots may call for every reason, nothing stands in the way. */
const facts = (reason: CallReason, change: Partial<RingFacts> = {}): RingFacts => ({
  reason,
  choices: {
    on: true,
    asked: true,
    waiting: true,
    waitMinutes: 5,
    stopped: true,
    own: true,
    ownInQuietHours: false,
  },
  level: "all",
  botMay: true,
  botAsked: true,
  botOwn: true,
  quiet: false,
  viewing: false,
  onCall: false,
  ringing: false,
  repeated: false,
  sinceRingMs: null,
  ownRingsToday: 0,
  ...change,
});
const REASONS = ["asked", "waiting", "stopped", "own"] as const;

test("each reason rings only with its own switch and the master switch on", () => {
  for (const reason of REASONS) {
    const { choices } = facts(reason);
    assert.equal(ringRefusal(facts(reason)), null, reason);
    assert.equal(
      ringRefusal(facts(reason, { choices: { ...choices, [reason]: false } })),
      "reasonOff",
    );
    assert.equal(ringRefusal(facts(reason, { choices: { ...choices, on: false } })), "off");
    assert.equal(ringRefusal(facts(reason, { botMay: false })), "botOff");
    assert.equal(ringRefusal(facts(reason, { level: "off" })), "botOff");
    assert.equal(ringRefusal(facts(reason, { level: "needs" })), null);
  }
});

test("no reason rings over a call, another ring or a matter told before, and only an asked-for call over the chat on screen", () => {
  for (const reason of REASONS) {
    const viewed = ringRefusal(facts(reason, { viewing: true }));
    assert.equal(viewed, reason === "asked" ? null : "viewing");
    assert.equal(ringRefusal(facts(reason, { onCall: true })), "onCall");
    assert.equal(ringRefusal(facts(reason, { ringing: true })), "ringing");
    assert.equal(ringRefusal(facts(reason, { repeated: true })), "repeated");
  }
});

test("a Bot whose claim was denied rings for every reason but that the person asked", () => {
  for (const reason of REASONS)
    assert.equal(
      ringRefusal(facts(reason, { botAsked: false })),
      reason === "asked" ? "notAsked" : null,
    );
});

test("ten minutes lie between rings, except for a call the person asked for", () => {
  for (const reason of REASONS) {
    const early = ringRefusal(facts(reason, { sinceRingMs: RING_GAP_MS - 1 }));
    assert.equal(early, reason === "asked" ? null : "gap", reason);
    assert.equal(ringRefusal(facts(reason, { sinceRingMs: RING_GAP_MS })), null);
  }
});

test("quiet hours hold every call back, but one on a Bot's own judgment where the person allows it", () => {
  for (const reason of REASONS) {
    const { choices } = facts(reason);
    const allowed = { quiet: true, choices: { ...choices, ownInQuietHours: true } };
    assert.equal(ringRefusal(facts(reason, { quiet: true })), "quiet");
    assert.equal(ringRefusal(facts(reason, allowed)), reason === "own" ? null : "quiet");
  }
});

test("a Bot's own judgment needs the Bot chosen, and rings twice a day", () => {
  assert.equal(ringRefusal(facts("own", { botOwn: false })), "notChosen");
  assert.equal(ringRefusal(facts("own", { ownRingsToday: 1 })), null);
  assert.equal(ringRefusal(facts("own", { ownRingsToday: 2 })), "daily");
  assert.equal(ringRefusal(facts("asked", { botOwn: false, ownRingsToday: 2 })), null);
});

test("an ordinary reply and a budget without one Bot are nothing to call about", () => {
  const bot = { botId: "b", botName: "Ada" };
  const budget = (change: object) =>
    ({
      kind: "budget",
      ...bot,
      team: "",
      teamName: "",
      event: "stopped",
      spentCents: 1,
      limitCents: 1,
      plan: null,
      ...change,
    }) as NoteFact;
  assert.equal(callFor({ kind: "reply", ...bot, text: "Done" }), null);
  assert.equal(callFor(budget({ botId: "" })), null);
  assert.equal(callFor(budget({ event: "warned" })), null);
  assert.equal(callFor(budget({}))?.reason, "stopped");
});

test("a decision rings when it is asked, and its reminder never does", () => {
  const decision: NoteFact = {
    kind: "decision",
    botId: "b",
    botName: "Ada",
    decisionId: "d1",
    title: "Renew?",
    recommendation: null,
    actions: [],
  };
  assert.equal(callFor(decision)?.reason, "waiting");
  assert.equal(callFor({ ...decision, reminder: { silence: null } }), null);
});
